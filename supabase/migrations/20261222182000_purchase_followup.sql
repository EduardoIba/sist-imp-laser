-- One event per decision, never another customer request.
create table public.purchase_followups(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.purchase_requests,
 reason text, batch_id uuid references public.purchase_batches,
 quantity numeric(16,4), price numeric(18,6),
 created_by uuid not null references public.user_profiles, created_at timestamptz not null default now(),
 check((batch_id is null and nullif(btrim(reason),'') is not null and quantity is null and price is null)
  or (batch_id is not null and quantity is not null and quantity>0 and quantity=trunc(quantity) and price is not null and price>0)),
 unique(request_id,batch_id)
);
alter table public.purchase_followups enable row level security;
revoke all on public.purchase_followups from public,anon,authenticated;
create index followup_request on public.purchase_followups(request_id,created_at desc);
alter table public.purchase_entries add column reservation_id uuid references public.purchase_followups;
create index entry_reservation on public.purchase_entries(reservation_id) where reservation_id is not null;

create view public.reservation_balances with (security_invoker=true) as
 select f.*,b.status batch_status,b.batch_sequence,b.supplier_id,coalesce(s.trade_name,s.legal_name) supplier_name,
 coalesce((select sum(e.quantity) from public.purchase_entries e
 where e.reservation_id=f.id and e.status='active'),0) purchased_quantity
 from public.purchase_followups f join public.purchase_batches b on b.id=f.batch_id
 join public.suppliers s on s.id=b.supplier_id;
revoke all on public.reservation_balances from public,anon,authenticated;

create function public.purchase_followup(target uuid, reason_text text, vendor uuid default null,
 amount numeric default null, reference_price numeric default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare r public.purchase_requests; destination uuid; saved uuid; available numeric;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Somente Compras pode registrar pendências' using errcode='42501';
 end if;
 select * into r from public.purchase_requests where id=target and status='open' for update;
 if not found or r.company_id is null or public.has_company_access(r.company_id) is not true
  or not exists(select from public.purchase_batches where id=r.batch_id and company_id=r.company_id and status='confirmed')
  then raise exception 'Solicitação indisponível' using errcode='42501'; end if;
 available:=r.requested_quantity-(select coalesce(sum(quantity),0) from public.purchase_entries where purchase_request_id=target and status='active')
  -(select coalesce(sum(quantity-purchased_quantity),0) from public.reservation_balances where request_id=target);
 if available<=0 then raise exception 'Sem saldo livre'; end if;
 if vendor is null then
  if nullif(btrim(reason_text),'') is null then raise exception 'Informe o motivo'; end if;
 else
  if vendor=r.supplier_id or not exists(select from public.suppliers where id=vendor and is_active) then raise exception 'Fornecedor inválido'; end if;
  if amount is null or amount<=0 or amount>available or amount<>trunc(amount) then raise exception 'Quantidade inválida ou acima do saldo'; end if;
  if reference_price is null or reference_price<=0 or reference_price>=1000000000000 or scale(reference_price)>6 then raise exception 'Preço inválido'; end if;
  perform pg_advisory_xact_lock(hashtextextended(r.company_id::text||':'||vendor::text,674901));
  select id into destination from public.purchase_batches where company_id=r.company_id and supplier_id=vendor and status='open' for update;
  if destination is null then
   insert into public.purchase_batches(company_id,supplier_id,original_message,status,created_by)
    values(r.company_id,vendor,'Reserva de saldo de compra','open',auth.uid()) returning id into destination;
  end if;
  if exists(select from public.purchase_followups where request_id=target and batch_id=destination)
   then raise exception 'Já existe uma reserva neste lote'; end if;
 end if;
 insert into public.purchase_followups(request_id,reason,batch_id,quantity,price,created_by)
 values(target,btrim(reason_text),destination,amount,reference_price,auth.uid()) returning id into saved;
 return saved;
end $$;
revoke all on function public.purchase_followup(uuid,text,uuid,numeric,numeric) from public,anon;
grant execute on function public.purchase_followup(uuid,text,uuid,numeric,numeric) to authenticated;

create or replace function public.record_reserved_purchase(target uuid, purchased_quantity numeric, paid_unit_price numeric, operation_id uuid, reservation uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 item public.purchase_requests;
 purchased numeric;
 saved public.purchase_entries;
 dest public.reservation_balances;
 reserved numeric;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Somente Compras pode registrar compras' using errcode='42501';
 end if;
 select * into item from public.purchase_requests where id=target for update;
 if not found or item.company_id is null or public.has_company_access(item.company_id) is not true then
  raise exception 'Solicitação não disponível para esta empresa' using errcode='42501';
 end if;
 if operation_id is null then raise exception 'Informe a operação'; end if;
 if purchased_quantity is null or purchased_quantity::text in ('NaN','Infinity','-Infinity')
  or purchased_quantity<=0 or purchased_quantity<>trunc(purchased_quantity) then
  raise exception 'Informe uma quantidade inteira maior que zero';
 end if;
 if paid_unit_price is null or paid_unit_price::text in ('NaN','Infinity','-Infinity')
  or paid_unit_price<=0 or scale(paid_unit_price)>6 or paid_unit_price>=1000000000000 then
  raise exception 'Informe valor unitário positivo com até seis casas decimais';
 end if;
 select * into saved from public.purchase_entries where purchase_request_id=target and operation_group_id=operation_id;
 if found then
  if saved.reservation_id is distinct from reservation or saved.created_by is distinct from auth.uid() or saved.quantity<>purchased_quantity
   or saved.unit_price<>paid_unit_price or saved.operation_type<>'purchase' then
   raise exception 'Identificador de operação já utilizado com dados diferentes';
  end if;
  return saved.id;
 end if;
 if item.status<>'open' or not exists(select 1 from public.purchase_batches
  where id=item.batch_id and status='confirmed' and company_id=item.company_id and supplier_id=item.supplier_id) then
  raise exception 'Registre a compra depois de fechar o lote';
 end if;
 select coalesce(sum(quantity),0) into purchased from public.purchase_entries
 where purchase_request_id=target and status='active';
 select coalesce(sum(v.quantity-v.purchased_quantity),0) into reserved from public.reservation_balances v where request_id=target;
 if reservation is not null then
  select * into dest from public.reservation_balances where request_id=target and id=reservation;
  if not found or dest.batch_status<>'confirmed' then raise exception 'É necessário fechar o lote da reserva'; end if;
  if purchased_quantity+dest.purchased_quantity>dest.quantity then raise exception 'Quantidade supera o saldo reservado'; end if;
  item.supplier_id:=dest.supplier_id;
 elsif purchased+purchased_quantity+reserved>item.requested_quantity then raise exception 'Quantidade supera o saldo livre a comprar';
 end if;
 if purchased+purchased_quantity>item.requested_quantity then raise exception 'Quantidade supera o saldo a comprar'; end if;
 insert into public.purchase_entries(purchase_request_id,supplier_id,product_id,quantity,unit_price,
  operation_group_id,purchase_date,purchased_at,created_by,reservation_id)
 values(target,item.supplier_id,item.product_id,purchased_quantity,paid_unit_price,
  operation_id,(now() at time zone 'America/Sao_Paulo')::date,now(),auth.uid(),reservation)
 returning * into saved;
 return saved.id;
end $$;

revoke all on function public.record_reserved_purchase(uuid,numeric,numeric,uuid,uuid) from public,anon;
grant execute on function public.record_reserved_purchase(uuid,numeric,numeric,uuid,uuid) to authenticated;
create or replace function public.record_company_purchase(target uuid, purchased_quantity numeric, paid_unit_price numeric, operation_id uuid)
returns uuid language sql security definer set search_path='' as $$
 select public.record_reserved_purchase(target,purchased_quantity,paid_unit_price,operation_id,null)
$$;

create or replace function public.seller_request_details(target_company uuid)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('vendedor','comprador','administrador')
  or public.has_company_access(target_company) is not true or not exists(select 1 from public.companies c where c.id=target_company and c.is_active) then
  raise exception 'Perfil sem permissão para esta empresa' using errcode='42501';
 end if;
 return query select (to_jsonb(r)-'ordinality')||jsonb_build_object(
  'request_code','SOL-'||lpad(code.number::text,greatest(6,length(code.number::text)),'0'),
  'unavailable',case when public.current_profile_role() in ('comprador','administrador') then
   (select reason from public.purchase_followups f where f.request_id=p.id and f.batch_id is null order by f.created_at desc limit 1) end,
  'reservations',case when public.current_profile_role() in ('comprador','administrador') then
   (select jsonb_agg(to_jsonb(v) order by v.created_at) from public.reservation_balances v where v.request_id=p.id) end,
  'sales_locked',p.allocated_quantity>0 or exists(select from public.purchase_entries e where e.purchase_request_id=p.id),
  'author_name',creator.full_name,'submission_id',p.seller_submission_id,'quoted_unit_price',p.quoted_unit_price,
  'suggested_supplier_id',p.suggested_supplier_id,
  'suggested_supplier_name',coalesce(s.trade_name,s.legal_name),
  'salesperson_name',coalesce(profile.full_name,person.name),'batch_sequence',b.batch_sequence,
  'purchased_quantity',case when public.current_profile_role() in ('comprador','administrador')
   then coalesce((select sum(e.quantity) from public.purchase_entries e
    where e.purchase_request_id=p.id and e.status='active'),0) end)
 from public.seller_request_list(target_company) with ordinality r
 join public.purchase_requests p on p.id=r.id
 left join public.request_codes code on code.is_submission=(p.seller_submission_id is not null)
  and code.origin_id=coalesce(p.seller_submission_id,p.id)
 left join public.suppliers s on s.id=p.suggested_supplier_id
 left join public.salespeople person on person.id=p.salesperson_id
 left join public.user_profiles creator on creator.id=p.created_by
 left join public.user_profiles profile on profile.id=person.user_id
 left join public.purchase_batches b on b.id=p.batch_id
 order by r.ordinality;
end $$;


create or replace function public.list_company_purchases(target_company uuid,before_time timestamptz default null,before_id uuid default null)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if target_company is null or coalesce(public.current_profile_role(),'') not in ('comprador','administrador')
 or public.has_company_access(target_company) is not true then
 raise exception 'Acesso negado' using errcode='42501';
 end if;
 if (before_time is null) <> (before_id is null) then raise exception 'Cursor incompleto'; end if;
 return query select jsonb_build_object(
 'id',e.id,'time',coalesce(e.purchased_at,e.created_at),'product',r.original_product_description,
 'quantity',e.quantity::text,'price',e.unit_price::text,'total',e.total_amount::text,
 'status',e.status,'operation',e.operation_type,'request',r.id,
 'request_code','SOL-'||lpad(code.number::text,greatest(6,length(code.number::text)),'0'),'batch',b.batch_sequence::text,
 'batch_id',b.id,'customer',c.name,'supplier',coalesce(s.trade_name,s.legal_name),
 'author',u.full_name,'reference',p.internal_code,
 'quoted_reference',case when p.internal_code is null then (
   select min(nullif(btrim(i.supplier_code),''))
   from public.supplier_budget_items i join public.supplier_budgets d on d.id=i.budget_id
   where i.matched_request_id=r.id and i.decision in ('accepted','corrected')
    and d.company_id=target_company and d.batch_id=r.batch_id and d.supplier_id=e.supplier_id
   having count(distinct nullif(btrim(i.supplier_code),''))=1
 ) end,'date',e.purchase_date,'purchased',e.purchased_at)
 from public.purchase_entries e join public.purchase_requests r on r.id=e.purchase_request_id
 left join public.request_codes code on code.is_submission=(r.seller_submission_id is not null)
  and code.origin_id=coalesce(r.seller_submission_id,r.id)
 left join public.purchase_followups f on f.id=e.reservation_id
 left join public.purchase_batches b on b.id=coalesce(f.batch_id,r.batch_id)
 left join public.customers c on c.id=r.customer_id
 left join public.user_profiles u on u.id=e.created_by
 left join public.suppliers s on s.id=e.supplier_id
 left join public.products p on p.id=e.product_id
 where public.purchase_origin(r.company_id,b.company_id,c.company_id)=target_company
 and (before_time is null or (coalesce(e.purchased_at,e.created_at),e.id)<(before_time,before_id))
 order by coalesce(e.purchased_at,e.created_at) desc,e.id desc limit 100;
end $$;
