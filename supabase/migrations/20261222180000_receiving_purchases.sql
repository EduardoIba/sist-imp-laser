-- The item can be linked before its physical quantity is known.
alter table public.receiving_inspections add column local_links jsonb not null default '{}'
 check(jsonb_typeof(local_links)='object');
alter table public.allocations alter column product_id drop not null,
 add column local_link boolean not null default false,
 add constraint allocation_identity check(local_link=(product_id is null));

-- Reject explicit conflicts even for a forged manual selection.
create function public.compatible_purchase(source_text text, requested text, supplier_code text default null)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 a text:=upper(regexp_replace(source_text,'\m[Cc]/',' ','g'));
 b text:=upper(regexp_replace(requested,'\m[Cc]/',' ','g'));
 families constant text:='\m(CARTUCHO|ROLO|TONER|SOLUCAO|CILINDRO|PELICULA|FUSOR|TINTA)\M';
 source_family text;
 requested_family text;
 attribute text;
 colors text[]:=array['BLACK|PRETO|BK|K','CYAN|CIANO|CY|C','MAGENTA|MG|M','YELLOW|AMARELO|YL|Y'];
 model text;
begin
 if nullif(btrim(a),'') is null or nullif(btrim(b),'') is null then return false; end if;
 a:=translate(a,'ÁÃÇÍÉ','AACIE');
 b:=translate(b,'ÁÃÇÍÉ','AACIE');
 a:=regexp_replace(regexp_replace(a,'\mCART\M','CARTUCHO','g'),'\mROLLER\M','ROLO','g');
 b:=regexp_replace(regexp_replace(b,'\mCART\M','CARTUCHO','g'),'\mROLLER\M','ROLO','g');
 source_family:=substring(a from families);
 requested_family:=substring(b from families);
 if requested_family is not null and source_family is not null and source_family<>requested_family then return false; end if;
 foreach attribute in array array['XL','XXL','PRO','PLUS','MAX'] loop
  if (a ~ ('\m'||attribute||'\M'))<>(b ~ ('\m'||attribute||'\M')) then return false; end if;
 end loop;
 a:=replace(regexp_replace(a,'([0-9]) +(ML|KG|G|L)\M','\1\2','g'),',','.');
 b:=replace(regexp_replace(b,'([0-9]) +(ML|KG|G|L)\M','\1\2','g'),',','.');
 foreach attribute in array colors loop
  if b ~ ('\m('||attribute||')\M') and a !~ ('\m('||attribute||')\M') then return false; end if;
 end loop;
 if (a ~ '\mCORANTE\M' and b ~ '\mPIGMENT(ADA|O)?\M') or (b ~ '\mCORANTE\M' and a ~ '\mPIGMENT(ADA|O)?\M')
 or (a ~ '\mORIGINAL\M' and b ~ '\mCOMPAT[IÍ]VEL\M') or (b ~ '\mORIGINAL\M' and a ~ '\mCOMPAT[IÍ]VEL\M') then return false; end if;
 -- A numeric SKU can supply a missing reference, never override a different model.
 if regexp_replace(a,'\m[0-9]+([.][0-9]+)?(ML|KG|G|L)\M','','g') !~ '[0-9]' then
  a:=a||' '||upper(coalesce(supplier_code,''));
 end if;
 for model in select m[1] from regexp_matches(b,'\m([A-Z]*[0-9]+([.,][0-9]+)?[A-Z0-9]*)\M','g') m loop
  if model ~ '(ML|KG|G|L)$' then
   if a !~ ('(^|[^A-Z0-9.])'||replace(model,'.','[.]')||'\M') then return false; end if;
  elsif a !~ ('\m'||case when model ~ '^[0-9]{3,}$' then '[A-Z]*' else '' end||replace(model,'.','[.,]')||'\M') then return false;
  end if;
 end loop;
 return true;
end $$;
revoke all on function public.compatible_purchase(text,text,text) from public,anon,authenticated;

-- Bound both the supplier's receipts and the original customer's demand.
create view public.receivable_purchases with (security_invoker=true) as
select r.id,r.company_id,r.customer_id,r.product_id,r.batch_id,e.supplier_id,
 least(r.pending_quantity,e.bought-coalesce(d.delivered,0)) pending_quantity
from public.purchase_requests r
join public.purchase_batches b on b.id=r.batch_id and b.status='confirmed' and b.company_id=r.company_id
join (select purchase_request_id,supplier_id,product_id,sum(quantity) bought from public.purchase_entries
 where status='active' group by purchase_request_id,supplier_id,product_id) e on e.purchase_request_id=r.id and e.product_id is not distinct from r.product_id
left join (select a.purchase_request_id,n.supplier_id,sum(a.allocated_quantity) delivered
 from public.allocations a join public.invoice_items x on x.id=a.invoice_item_id
 join public.invoices n on n.id=x.invoice_id group by a.purchase_request_id,n.supplier_id) d
 on d.purchase_request_id=r.id and d.supplier_id=e.supplier_id
where r.status='open' and r.pending_quantity>0 and e.bought>coalesce(d.delivered,0);
revoke all on public.receivable_purchases from public,anon,authenticated;

-- A Conferente can see this name through an authorized allocation only.
create function public.allocation_customer(target uuid)
returns text language sql stable security definer set search_path='' as $$
 select c.name from public.allocations a join public.customers c on c.id=a.customer_id
 join public.invoice_items x on x.id=a.invoice_item_id join public.invoices n on n.id=x.invoice_id
 where a.id=target and c.company_id is not distinct from n.company_id
 and ((n.company_id is null and public.current_profile_role() in ('conferente','administrador'))
 or (public.has_company_access(n.company_id) and public.current_profile_role() in ('comprador','conferente','administrador')))
$$;
revoke all on function public.allocation_customer(uuid) from public,anon;
grant execute on function public.allocation_customer(uuid) to authenticated;

create or replace view public.distribution_items with (security_invoker=true) as
 select i.invoice_id,a.inspection_id,a.purchase_request_id,a.customer_id,
 public.allocation_customer(a.id) as customer_name,a.product_id,coalesce(p.name,i.description) as product_name,
 a.allocated_quantity,i.id as item_id
 from public.allocations a join public.invoice_items i on i.id=a.invoice_item_id
 left join public.products p on p.id=a.product_id;

create or replace function public.receiving_pending_requests(target_company uuid)
returns table (request_id uuid,supplier_id uuid,supplier_name text,customer_name text,product_id uuid,product_name text,
 batch_sequence bigint,customer_position integer,item_position integer,pending_quantity numeric,confirmed_at timestamptz,
 created_at timestamptz,requested_quantity numeric,allocated_quantity numeric,salesperson_name text,company_id uuid)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','comprador','administrador') or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para esta empresa' using errcode='42501';
 end if;
 return query select r.id,v.supplier_id,coalesce(s.trade_name,s.legal_name),c.name,r.product_id,
  coalesce(p.name,r.original_product_description),b.batch_sequence,r.customer_position,r.item_position,
  v.pending_quantity,b.confirmed_at,r.created_at,r.requested_quantity,r.allocated_quantity,sp.name,r.company_id
 from public.purchase_requests r join public.receivable_purchases v on v.id=r.id join public.purchase_batches b on b.id=r.batch_id
 join public.customers c on c.id=r.customer_id left join public.suppliers s on s.id=v.supplier_id
 left join public.products p on p.id=r.product_id left join public.salespeople sp on sp.id=r.salesperson_id
 where r.company_id=target_company and r.status='open' and b.status='confirmed' and r.pending_quantity>0
 order by b.batch_sequence,r.created_at,r.id;
end $$;


create or replace function public.save_inspection(note_id uuid, items jsonb, comments text default null, complete boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 target public.receiving_inspections;
 entry jsonb;
 original public.invoice_items;
 product_key uuid;
 match_state text;
 decision text;
 note public.invoices;
 links jsonb;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(674901);
 if jsonb_typeof(items) is distinct from 'array' then raise exception 'Itens invalidos'; end if;
 select * into strict note from public.invoices where id=note_id;
 if public.has_company_access(note.company_id) is not true then raise exception 'Empresa sem permissão' using errcode='42501'; end if;
 insert into public.receiving_inspections(invoice_id,inspector_id,notes)
 values(note_id,auth.uid(),comments) on conflict(invoice_id) do nothing;
 select * into strict target from public.receiving_inspections where invoice_id=note_id for update;
 if target.inspector_id<>auth.uid() and public.current_profile_role()<>'administrador' then
  raise exception 'Conferencia atribuida a outro usuario' using errcode='42501';
 end if;
 if target.status='completed' then
  if complete then return target.id; end if;
  raise exception 'Conferencia ja finalizada';
 end if;
 update public.receiving_inspections set notes=comments,updated_at=now() where id=target.id;
 for entry in select value from jsonb_array_elements(items) loop
  select * into strict original from public.invoice_items where invoice_id=note_id and id=(entry->>'id')::uuid;
  links:=coalesce(entry->'localRequests','[]');
  if jsonb_typeof(links)<>'array' or (links<>'[]' and (
   original.product_id is not null or nullif(entry->>'productId','') is not null or upper(btrim(original.unit))<>'UN'
   or exists(select 1 from jsonb_array_elements_text(links) l(k) where not exists(
    select from public.receivable_purchases v join public.purchase_requests r on r.id=v.id
    where v.id=l.k::uuid and v.company_id=note.company_id and v.supplier_id=note.supplier_id
     and v.product_id is null and public.compatible_purchase(original.description,r.original_product_description,original.supplier_product_code)
   )))) then raise exception 'Vínculo incompatível ou compra sem saldo disponível'; end if;
  update public.receiving_inspections set local_links=case when links='[]' then local_links-original.id::text
    else jsonb_set(local_links,array[original.id::text],links) end where id=target.id;
  if entry->>'received'='' and not complete then
   if exists(select from public.inspection_items i where i.inspection_id=target.id and i.invoice_item_id=original.id)
    then raise exception 'Informe a quantidade já conferida'; end if;
   continue;
  end if;
  if (entry->>'received')::numeric='NaN'::numeric then raise exception 'Quantidade inválida'; end if;
  product_key := nullif(entry->>'productId','')::uuid;
  match_state := case when product_key is null then 'unmatched'
   when product_key=original.product_id then 'matched' else 'substitution' end;
  decision := case when match_state='substitution' then entry->>'substitutionDecision' else null end;
  if match_state='substitution' and (decision is null or decision not in ('accepted','pending')) then
   raise exception 'Escolha uma decisao para a substituicao';
  end if;
  insert into public.inspection_items(inspection_id,invoice_id,invoice_item_id,product_id,invoiced_quantity,
   received_quantity,matching_status,notes,substitution_decision)
  values(target.id,note_id,original.id,product_key,original.invoiced_quantity,(entry->>'received')::numeric,
   match_state,entry->>'notes',decision)
  on conflict(inspection_id,invoice_item_id) do update set product_id=excluded.product_id,
   received_quantity=excluded.received_quantity,matching_status=excluded.matching_status,notes=excluded.notes,
   substitution_decision=excluded.substitution_decision,updated_at=now();
 end loop;
 if complete then perform public.finalize_inspection(target.id); end if;
 return target.id;
end $$;

create or replace function public.finalize_inspection(target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 inspection public.receiving_inspections;
 invoice public.invoices;
 item record;
 demand record;
 available numeric;
 amount numeric;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(674901);
 select * into strict inspection from public.receiving_inspections where id=target for update;
 if inspection.inspector_id<>auth.uid() and public.current_profile_role()<>'administrador' then
  raise exception 'Conferencia atribuida a outro usuario' using errcode='42501';
 end if;
 if inspection.status='completed' then return target; end if;
 select * into strict invoice from public.invoices where id=inspection.invoice_id for update;
 if public.has_company_access(invoice.company_id) is not true then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if invoice.company_id is null and public.current_profile_role()<>'administrador' then raise exception 'Nota sem empresa exige revisao administrativa'; end if;
 if invoice.company_id is not null and invoice.recipient_cnpj is distinct from
  (select c.cnpj from public.companies c where c.id=invoice.company_id and c.is_active) then
  raise exception 'CNPJ destinatario diverge da empresa recebedora';
 end if;
 if invoice.validation_status<>'validated' then raise exception 'NFe aguardando validacao'; end if;
 if not exists(select 1 from public.invoice_items where invoice_id=invoice.id) or exists(
  select 1 from public.invoice_items x where x.invoice_id=invoice.id and not exists(
   select 1 from public.inspection_items y where y.inspection_id=target and y.invoice_item_id=x.id
  )
 ) then raise exception 'Confirme todos os itens da NFe'; end if;
 perform 1 from public.purchase_requests r join public.receivable_purchases v on v.id=r.id
 where r.company_id=invoice.company_id and v.supplier_id=invoice.supplier_id order by r.id for update of r;
 for item in
  select i.*,x.product_id as expected_product_id,x.invoiced_quantity as original_quantity
  from public.inspection_items i join public.invoice_items x on x.id=i.invoice_item_id
  where i.inspection_id=target order by x.item_number
 loop
  insert into public.occurrences(invoice_id,inspection_id,invoice_item_id,occurrence_type,expected_product_id,
   received_product_id,expected_quantity,received_quantity,description,created_by)
  select invoice.id,target,item.invoice_item_id,issue.kind,item.expected_product_id,item.product_id,
   item.original_quantity,item.received_quantity,issue.description,auth.uid()
  from (values
   ('shortage','Falta fisica',item.received_quantity<item.original_quantity),
   ('excess','Excedente fisico',item.received_quantity>item.original_quantity),
   ('unknown_product','Produto desconhecido',item.matching_status='unmatched' and not (inspection.local_links ? item.invoice_item_id::text)),
   ('substitution',case when item.substitution_decision='pending'
    then 'Substituicao aguardando decisao de Compras: '||coalesce(item.notes,'')
    else 'Substituicao aceita pelo conferente: '||coalesce(item.notes,'') end,
    item.matching_status='substitution')
  ) issue(kind,description,applies) where issue.applies;
  if item.matching_status='substitution' and item.substitution_decision='pending' then continue; end if;
  if not (inspection.local_links ? item.invoice_item_id::text) and not exists(
   select 1 from public.products p join public.invoice_items x on x.id=item.invoice_item_id
   where p.id=item.product_id and p.is_active and coalesce(p.package_quantity,1)=1
    and upper(btrim(p.unit))=upper(btrim(x.unit))
  ) then
   if item.product_id is not null then
    insert into public.occurrences(invoice_id,inspection_id,invoice_item_id,occurrence_type,
     received_product_id,description,created_by)
    values(invoice.id,target,item.invoice_item_id,'packaging',item.product_id,
     'Unidade ou embalagem sem equivalencia segura para distribuicao automatica',auth.uid());
   end if;
   continue;
  end if;
  available := item.received_quantity;
  for demand in
   select r.id,r.customer_id,v.pending_quantity from public.purchase_requests r
   join public.receivable_purchases v on v.id=r.id join public.purchase_batches b on b.id=r.batch_id
   where v.company_id=invoice.company_id and v.supplier_id=invoice.supplier_id
    and (r.product_id=item.product_id or (item.product_id is null and r.product_id is null
      and (inspection.local_links->item.invoice_item_id::text) ? r.id::text))
   order by b.batch_sequence,r.created_at,r.id
  loop
   exit when available<=0;
   amount := least(available,demand.pending_quantity);
   insert into public.allocations(inspection_id,inspection_item_id,invoice_item_id,purchase_request_id,
    customer_id,product_id,allocated_quantity,created_by,local_link)
   values(target,item.id,item.invoice_item_id,demand.id,demand.customer_id,item.product_id,amount,auth.uid(),item.product_id is null);
   update public.purchase_requests set allocated_quantity=allocated_quantity+amount,updated_at=now()
   where id=demand.id;
   available := available-amount;
  end loop;
 end loop;
 update public.receiving_inspections set status='completed',completed_at=now(),updated_at=now()
 where id=target;
 update public.invoices set status='received',updated_at=now() where id=invoice.id;
 return target;
end $$;

revoke all on function public.save_inspection(uuid,jsonb,text,boolean),public.finalize_inspection(uuid)
 from public,anon;
grant execute on function public.save_inspection(uuid,jsonb,text,boolean),public.finalize_inspection(uuid)
 to authenticated;
