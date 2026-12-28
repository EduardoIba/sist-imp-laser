-- One immutable operational allocation per delivery. Never edit the original distribution.
create table public.late_receipts (
 id uuid primary key,
 company_id uuid not null references public.companies,
 supplier_id uuid not null references public.suppliers,
 occurrence_id uuid not null references public.occurrences,
 request_id uuid not null references public.purchase_requests,
 customer_id uuid not null references public.customers,
 quantity numeric(16,4) not null check(quantity>0),
 observation text not null,
 order_reference text,
 created_by uuid not null references public.user_profiles,
 created_at timestamptz not null default clock_timestamp()
);
create index late_request on public.late_receipts(request_id,supplier_id);
create index late_occurrence on public.late_receipts(occurrence_id);
alter table public.late_receipts enable row level security;
revoke all on public.late_receipts from public,anon,authenticated;

create or replace view public.receivable_purchases with (security_invoker=true) as
select r.id,r.company_id,r.customer_id,r.product_id,r.batch_id,e.supplier_id,
 least(r.pending_quantity,e.bought-coalesce(d.delivered,0)) pending_quantity
from public.purchase_requests r
join public.purchase_batches b on b.id=r.batch_id and b.status='confirmed' and b.company_id=r.company_id
join (select purchase_request_id,supplier_id,product_id,sum(quantity) bought from public.purchase_entries
 where status='active' group by purchase_request_id,supplier_id,product_id) e on e.purchase_request_id=r.id and e.product_id is not distinct from r.product_id
left join (select purchase_request_id,supplier_id,sum(quantity) delivered from (
 select a.purchase_request_id,n.supplier_id,a.allocated_quantity quantity
 from public.allocations a join public.invoice_items x on x.id=a.invoice_item_id
 join public.invoices n on n.id=x.invoice_id
 union all select request_id,supplier_id,quantity from public.late_receipts
 ) movements group by purchase_request_id,supplier_id) d
 on d.purchase_request_id=r.id and d.supplier_id=e.supplier_id
where r.status='open' and r.pending_quantity>0 and e.bought>coalesce(d.delivered,0);

-- Replay only approved demand left after all actual allocations on the invoice.
-- Closed occurrences still consume their original share in this replay.
create function public.shortage_shares(scope_id uuid, only_note uuid)
returns table(issue uuid, demand uuid, available numeric)
language plpgsql stable security invoker set search_path='' as $$
declare
 rec record;
 consumed jsonb := '{}';
 last_issue uuid;
 remaining numeric;
 portion numeric;
begin
 for rec in
  select o.id,o.status,o.expected_quantity-o.received_quantity missing,r.id rid,
   h.id::text||r.id::text bucket,
   b.pending_quantity-coalesce((select sum(a.allocated_quantity) from public.allocations a
      where a.inspection_id=h.id and a.purchase_request_id=r.id),0) historical,
   (select sum(l.quantity) from public.late_receipts l where l.occurrence_id=o.id and l.request_id=r.id) posted,
   v.pending_quantity current_balance
  from public.invoices n
  join public.receiving_inspections h on h.invoice_id=n.id and h.status='completed'
  join public.occurrences o on o.inspection_id=h.id and o.invoice_id=n.id and o.occurrence_type='shortage'
  join public.invoice_items i on i.id=o.invoice_item_id and i.invoice_id=n.id
  join public.inspection_items x on x.inspection_id=h.id and x.invoice_item_id=i.id
  cross join lateral jsonb_to_recordset(h.confirmed_plan->'balances') as b(
   request_id uuid,supplier_id uuid,company_id uuid,product_id uuid,pending_quantity numeric,batch_sequence bigint,created_at timestamptz)
  join public.purchase_requests r on r.id=b.request_id and r.company_id=n.company_id
  join public.customers c on c.id=r.customer_id and c.company_id=n.company_id
  left join public.receivable_purchases v on v.id=r.id and v.supplier_id=n.supplier_id
  where n.company_id=scope_id and n.status='received' and (only_note is null or n.id=only_note)
   and b.company_id=n.company_id and b.supplier_id=n.supplier_id and b.pending_quantity>0
   and o.expected_quantity=i.invoiced_quantity and o.received_quantity=x.received_quantity
   and x.received_quantity<i.invoiced_quantity
   and r.product_id is not distinct from b.product_id
   and (x.product_id=b.product_id or (x.product_id is null and b.product_id is null
       and (h.local_links->i.id::text) ? r.id::text))
   and not (x.matching_status='substitution' and x.substitution_decision='pending')
   and not exists(select from public.occurrences z where z.inspection_id=h.id
     and z.invoice_item_id=i.id and z.occurrence_type='packaging')
  order by h.id,i.item_number,o.id,b.batch_sequence,b.created_at,r.id
 loop
  if last_issue is distinct from rec.id then
   remaining:=rec.missing;
   last_issue:=rec.id;
  end if;
  portion:=least(remaining,rec.historical-coalesce((consumed->>rec.bucket)::numeric,0));
  if portion<=0 then continue; end if;
  remaining:=remaining-portion;
  consumed:=consumed||jsonb_build_object(rec.bucket,coalesce((consumed->>rec.bucket)::numeric,0)+portion);
  issue:=rec.id;
  demand:=rec.rid;
  available:=least(portion-coalesce(rec.posted,0),coalesce(rec.current_balance,0));
  if rec.status='open' and available>0 then return next; end if;
 end loop;
end $$;
revoke all on function public.shortage_shares(uuid,uuid) from public,anon,authenticated;

create function public.receiving_movements(target_company uuid)
returns table(kind text,event_id uuid,invoice_id uuid,request_id uuid,quantity numeric,
 occurred_at timestamptz,customer_name text,product_name text,batch_sequence bigint,customer_id uuid,product_id uuid,unit text,observation text,order_reference text)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador')
  or public.has_company_access(target_company) is not true
  or not exists(select from public.companies where id=target_company and is_active)
 then raise exception 'Empresa indisponível' using errcode='42501'; end if;
 return query
 with events as (
  select 'original'::text origin,a.id,a.invoice_item_id item,a.purchase_request_id rid,a.allocated_quantity qty,
   a.created_at at_time,a.customer_id cid,null::text obs,null::text ref
  from public.allocations a join public.receiving_inspections h on h.id=a.inspection_id and h.status='completed'
  join public.invoices n on n.id=h.invoice_id and n.company_id=target_company
  union all
  select 'late',l.id,o.invoice_item_id,l.request_id,l.quantity,l.created_at,l.customer_id,l.observation,l.order_reference
  from public.late_receipts l join public.occurrences o on o.id=l.occurrence_id where l.company_id=target_company
  union all
  select 'shortage',o.id,o.invoice_item_id,s.demand,s.available,o.created_at,null,null,null
  from public.shortage_shares(target_company,null) s join public.occurrences o on o.id=s.issue
 )
 select e.origin,e.id,n.id,r.id,e.qty,e.at_time,c.name,
  coalesce(p.name,r.original_product_description,i.description),b.batch_sequence,c.id,r.product_id,i.unit,e.obs,e.ref
 from events e join public.invoice_items i on i.id=e.item
 join public.invoices n on n.id=i.invoice_id and n.company_id=target_company and n.status='received'
 join public.purchase_requests r on r.id=e.rid and r.company_id=n.company_id
 join public.customers c on c.id=r.customer_id and c.company_id=n.company_id
 join public.purchase_batches b on b.id=r.batch_id and b.company_id=n.company_id
 left join public.products p on p.id=r.product_id
 where e.cid is null or e.cid=c.id
 order by e.at_time desc,e.id,e.rid;
end $$;

create function public.record_late_receipt(target_company uuid, issue_id uuid, demand_id uuid,
 amount numeric, expected_balance numeric, observation text, order_reference text, operation_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 origin uuid;
 vendor uuid;
 missing numeric;
 balance numeric;
 fiscal_unit text;
 -- Explicit trim set also works in databases using the C locale.
 whitespace constant text := U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\200B\2028\2029\202F\205F\3000\FEFF';
begin
 perform pg_advisory_xact_lock(674901);
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador')
  or public.has_company_access(target_company) is not true
  or not exists(select from public.companies where id=target_company and is_active)
 then raise exception 'Empresa indisponível' using errcode='42501'; end if;
 observation:=btrim(observation,whitespace);
 if amount is null or amount<=0 or amount<>round(amount,4) or amount>='Infinity'::numeric
   or operation_id is null or nullif(observation,'') is null
 then raise exception 'Informe uma quantidade válida e uma observação.'; end if;
 if exists(select from public.late_receipts where id=operation_id) then
  raise exception 'Operação já registrada. Atualize as pendências.';
 end if;
 select n.id,n.supplier_id,o.expected_quantity-o.received_quantity ,i.unit into origin,vendor,missing,fiscal_unit
 from public.occurrences o join public.invoices n on n.id=o.invoice_id
 join public.invoice_items i on i.id=o.invoice_item_id and i.invoice_id=n.id
 where o.id=issue_id and n.company_id=target_company and o.status='open' and o.occurrence_type='shortage'
 for update of o;
 if not found then raise exception 'Falta indisponível ou já resolvida.'; end if;
 if upper(trim(fiscal_unit)) in ('UN','UND','UNID','UNIDADE') and amount<>trunc(amount) then
  raise exception 'Informe uma quantidade inteira para esta unidade fiscal.';
 end if;
 perform 1 from public.purchase_requests where id=demand_id and company_id=target_company for update;
 select available into balance from public.shortage_shares(target_company,origin)
 where issue=issue_id and demand=demand_id;
 if balance is null or balance is distinct from expected_balance or amount>balance then
  raise exception 'Saldo insuficiente ou alterado. Atualize as pendências.';
 end if;
 insert into public.late_receipts(id,company_id,supplier_id,occurrence_id,request_id,customer_id,
  quantity,observation,order_reference,created_by)
 select operation_id,target_company,vendor,issue_id,demand_id,r.customer_id,amount,
  observation,nullif(btrim(order_reference),''),auth.uid() from public.purchase_requests r where r.id=demand_id;
 update public.purchase_requests set allocated_quantity=allocated_quantity+amount,updated_at=now()
 where id=demand_id and company_id=target_company and pending_quantity>=amount;
 if not found then raise exception 'Saldo insuficiente.'; end if;
 select missing-sum(l.quantity) into missing from public.late_receipts l where occurrence_id=issue_id;
 if missing<0 then raise exception 'Quantidade superior à falta.'; end if;
 if missing=0 then
  update public.occurrences set status='resolved',resolved_by=auth.uid(),resolved_at=clock_timestamp(),
   resolution_notes='Recebimento posterior integral. '||observation where id=issue_id;
 end if;
 insert into public.audit_logs(user_id,entity_type,entity_id,action,new_data,reason)
 values(auth.uid(),'late_receipts',operation_id,'insert',jsonb_build_object('company_id',target_company,
  'occurrence_id',issue_id,'request_id',demand_id,'quantity',amount),observation);
 return operation_id;
end $$;

revoke all on function public.receiving_movements(uuid),
 public.record_late_receipt(uuid,uuid,uuid,numeric,numeric,text,text,uuid) from public,anon;
grant execute on function public.receiving_movements(uuid),
 public.record_late_receipt(uuid,uuid,uuid,numeric,numeric,text,text,uuid) to authenticated;
