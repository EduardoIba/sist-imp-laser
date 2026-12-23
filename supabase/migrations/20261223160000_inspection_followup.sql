-- Each occurrence remains independently resolvable. Never infer a customer from a product name.
create function public.purchase_occurrences(target_company uuid)
returns table(id uuid,company_id uuid,created_at timestamptz,invoice_number text,
 supplier_name text,product_name text,product_code text,quantity numeric,description text,
 status text,resolution_notes text,destinations jsonb)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador')
  or public.has_company_access(target_company) is not true
  or not exists(select from public.companies where companies.id=target_company and is_active)
 then raise exception 'Empresa indisponível' using errcode='42501'; end if;

 return query select o.id,n.company_id,o.created_at,n.invoice_number::text,
 coalesce(s.trade_name,s.legal_name,n.issuer_cnpj)::text,i.description,i.supplier_product_code,
 case when o.occurrence_type in ('shortage','excess') then abs(o.expected_quantity-o.received_quantity)
 else coalesce(o.received_quantity,x.received_quantity,o.expected_quantity) end,
 case when o.occurrence_type='unknown_product' and o.description='Produto desconhecido'
  then 'Produto sem vínculo interno' else o.description end,
 o.status,o.resolution_notes,
 coalesce((select jsonb_agg(jsonb_build_object('customer',c.name,'batch',b.batch_sequence,
  'code','SOL-'||lpad(k.number::text,greatest(6,length(k.number::text)),'0')) order by b.batch_sequence,r.created_at,r.id)
  from public.purchase_requests r
  left join public.customers c on c.id=r.customer_id and c.company_id=n.company_id
  left join public.purchase_batches b on b.id=r.batch_id and b.company_id=n.company_id
  left join public.request_codes k on k.is_submission=(r.seller_submission_id is not null)
    and k.origin_id=coalesce(r.seller_submission_id,r.id)
  where r.company_id=n.company_id and (r.id=o.purchase_request_id or
    (o.purchase_request_id is null and exists(select from public.allocations a
      where a.invoice_item_id=i.id and a.purchase_request_id=r.id)))), '[]'::jsonb)
 from public.occurrences o join public.invoices n on n.id=o.invoice_id
 left join public.suppliers s on s.id=n.supplier_id
 left join public.invoice_items i on i.id=o.invoice_item_id and i.invoice_id=n.id
 left join public.inspection_items x on x.invoice_item_id=i.id and x.inspection_id=o.inspection_id
 where n.company_id=target_company order by o.created_at desc,o.id;
end $$;
revoke all on function public.purchase_occurrences(uuid) from public,anon;
grant execute on function public.purchase_occurrences(uuid) to authenticated;

-- Append-only release. The original request, reservation and closed batches remain intact.
create table public.reservation_cancellations (
 reservation_id uuid primary key references public.purchase_followups,
 company_id uuid not null references public.companies,
 quantity numeric(16,4) not null check(quantity>0 and quantity=trunc(quantity)),
 reason text not null check(reason ~ '[^[:space:]]'),
 created_by uuid not null references public.user_profiles,
 created_at timestamptz not null default now()
);
alter table public.reservation_cancellations enable row level security;
revoke all on public.reservation_cancellations from public,anon,authenticated;

-- Existing purchase and reservation RPCs read quantity - purchased_quantity under
-- the same request lock. A cancelled reservation can never be spent again.
create or replace view public.reservation_balances with (security_invoker=true) as
 select f.id,f.request_id,f.reason,f.batch_id,
  (case when z.reservation_id is null then f.quantity else paid.n end)::numeric(16,4) as quantity,
  f.price,f.created_by,f.created_at,b.status as batch_status,b.batch_sequence,b.supplier_id,
  coalesce(s.trade_name,s.legal_name) as supplier_name,paid.n as purchased_quantity,
  f.quantity as original_quantity,z.quantity as cancelled_quantity,z.created_at as cancelled_at,
  z.reason as cancellation_reason
 from public.purchase_followups f join public.purchase_batches b on b.id=f.batch_id
 join public.suppliers s on s.id=b.supplier_id
 left join public.reservation_cancellations z on z.reservation_id=f.id
 cross join lateral (select coalesce(sum(e.quantity),0) n from public.purchase_entries e
  where e.reservation_id=f.id and e.status='active') paid;
revoke all on public.reservation_balances from public,anon,authenticated;

create function public.cancel_purchase_reservation(target_company uuid,reservation uuid,
 expected_balance numeric, reason_text text)
returns numeric language plpgsql security definer set search_path='' as $$
declare
 target uuid;
 remaining numeric;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador')
   or public.has_company_access(target_company) is not true
   or not exists(select from public.companies where id=target_company and is_active)
 then raise exception 'Empresa indisponível' using errcode='42501'; end if;
 if reason_text is null or reason_text !~ '[^[:space:]]' then raise exception 'Informe o motivo'; end if;

 select r.id into target from public.purchase_followups f
 join public.purchase_requests r on r.id=f.request_id
 join public.purchase_batches src on src.id=r.batch_id and src.company_id=r.company_id and src.status='confirmed'
 join public.purchase_batches dst on dst.id=f.batch_id and dst.company_id=r.company_id and dst.status in ('open','confirmed')
 where f.id=reservation and r.company_id=target_company and r.status='open' for update of r;
 if not found then raise exception 'Reserva indisponível para esta empresa' using errcode='42501'; end if;

 select quantity-purchased_quantity into remaining from public.reservation_balances
 where id=reservation and request_id=target and cancelled_at is null;
 if remaining is null or remaining<=0 or remaining is distinct from expected_balance then
  raise exception 'Saldo da reserva alterado ou esgotado. Revise as pendências.';
 end if;
 insert into public.reservation_cancellations(reservation_id,company_id,quantity,reason,created_by)
 values(reservation,target_company,remaining,btrim(reason_text),auth.uid());
 insert into public.audit_logs(user_id,entity_type,entity_id,action,new_data,reason)
 values(auth.uid(),'reservation_cancellations',reservation,'INSERT',
  jsonb_build_object('request_id',target,'company_id',target_company,'quantity',remaining),btrim(reason_text));
 return remaining;
end $$;
revoke all on function public.cancel_purchase_reservation(uuid,uuid,numeric,text) from public,anon;
grant execute on function public.cancel_purchase_reservation(uuid,uuid,numeric,text) to authenticated;
