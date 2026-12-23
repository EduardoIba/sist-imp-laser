-- One immutable receipt per submission. Entry IDs map to lines in input order.
create table public.lot_purchase_operations (
 id uuid primary key, actor uuid not null references public.user_profiles,
 company_id uuid not null references public.companies, batch_id uuid not null references public.purchase_batches,
 bulk boolean not null, lines jsonb not null, entries uuid[] not null,
 created_at timestamptz not null default now()
);
alter table public.lot_purchase_operations enable row level security;
revoke all on public.lot_purchase_operations from public, anon, authenticated;

create function public.record_lot_purchases(target_company uuid, source_batch uuid, operation_id uuid, lines jsonb, bulk boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 receipt public.lot_purchase_operations;
 r public.purchase_requests;
 src public.purchase_batches;
 x record;
 n integer:=0;
 balance numeric;
 destination uuid;
 reservation uuid;
 batches jsonb:='{}';
 saved uuid[]:='{}';
begin
 if auth.uid() is null or coalesce(public.current_profile_role(),'') not in ('comprador','administrador')
  or public.has_company_access(target_company) is not true
  or not exists(select from public.companies where id=target_company and is_active)
 then raise exception 'Acesso negado à compra' using errcode='42501'; end if;
 if operation_id is null or bulk is null or jsonb_typeof(lines) is distinct from 'array'
 then raise exception 'Operação inválida'; end if;
 perform pg_advisory_xact_lock(hashtextextended(operation_id::text,101));
 select * into receipt from public.lot_purchase_operations where id=operation_id;
 if found then
  if receipt.actor=auth.uid() and receipt.company_id=target_company and receipt.batch_id=source_batch
    and receipt.bulk=bulk and receipt.lines=lines then return operation_id; end if;
  raise exception 'Operação já utilizada';
 end if;
 select * into src from public.purchase_batches where id=source_batch and company_id=target_company and status='confirmed';
 if not found then raise exception 'Lote fechado não localizado'; end if;
 if jsonb_array_length(lines)=0 or (not bulk and jsonb_array_length(lines)<>1)
  or exists(select from jsonb_to_recordset(lines) l(request_id uuid,reservation_id uuid)
    group by request_id,reservation_id having count(*)>1)
 then raise exception 'Seleção vazia, repetida ou incompatível'; end if;
 -- Same lock as purchases, follow-ups and cancellations, ordered across overlapping groups.
 perform 1 from public.purchase_requests where company_id=target_company and id in
  (select request_id from jsonb_to_recordset(lines) l(request_id uuid)) order by id for update;
 for x in select * from jsonb_to_recordset(lines) l(request_id uuid,reservation_id uuid,supplier_id uuid,
   expected_balance numeric,quantity text,price text,reviewed boolean)
 loop
  n:=n+1;
  select * into r from public.purchase_requests where id=x.request_id and company_id=target_company and status='open';
  if not found then raise exception 'Linha %: solicitação indisponível',n; end if;
  if not exists(select from public.suppliers where id=x.supplier_id and is_active for share)
   then raise exception 'Linha %: fornecedor inativo ou inválido',n; end if;
  if coalesce(x.quantity,'') !~ '^[0-9]{1,12}$' or coalesce(x.price,'') !~ '^[0-9]{1,12}([.][0-9]{1,6})?$'
   then raise exception 'Linha %: quantidade ou preço inválido',n; end if;
  if x.quantity::numeric<=0 or x.price::numeric<=0 then raise exception 'Linha %: informe quantidade e preço positivos',n; end if;
  reservation:=x.reservation_id;
  if reservation is null then
   if r.batch_id is distinct from source_batch or r.supplier_id is distinct from src.supplier_id
    then raise exception 'Linha %: lote incompatível',n; end if;
   if (bulk or x.reviewed is not true) and exists(select from public.purchase_followups where request_id=r.id and batch_id is null)
    then raise exception 'Linha %: revise a indisponibilidade individualmente',n; end if;
   balance:=r.requested_quantity-(select coalesce(sum(quantity),0) from public.purchase_entries where purchase_request_id=r.id and status='active')
    -(select coalesce(sum(quantity-purchased_quantity),0) from public.reservation_balances where request_id=r.id);
  else
   select quantity-purchased_quantity into balance from public.reservation_balances
    where id=reservation and request_id=r.id and batch_id=source_batch and supplier_id=x.supplier_id;
   if not found then raise exception 'Linha %: reserva incompatível',n; end if;
  end if;
  if balance is distinct from x.expected_balance or x.quantity::numeric>balance
   then raise exception 'Linha %: saldo alterado ou insuficiente. Atualize o lote.',n; end if;
  if reservation is null and x.supplier_id<>src.supplier_id then
   destination:=(batches->>x.supplier_id::text)::uuid;
   if destination is null then
    insert into public.purchase_batches(company_id,supplier_id,status,original_message,created_by,confirmed_at,confirmed_by,closed_at,closed_by)
    values(target_company,x.supplier_id,'confirmed','Compra direta com troca de fornecedor',auth.uid(),now(),auth.uid(),now(),auth.uid())
    returning id into destination;
    batches:=batches||jsonb_build_object(x.supplier_id::text,destination);
   end if;
   insert into public.purchase_followups(request_id,batch_id,quantity,price,created_by)
   values(r.id,destination,x.quantity::numeric,x.price::numeric,auth.uid()) returning id into reservation;
  end if;
  saved:=array_append(saved,public.record_reserved_purchase(r.id,x.quantity::numeric,x.price::numeric,gen_random_uuid(),reservation));
 end loop;
 insert into public.lot_purchase_operations(id,actor,company_id,batch_id,bulk,lines,entries)
 values(operation_id,auth.uid(),target_company,source_batch,bulk,lines,saved);
 return operation_id;
exception when data_exception then raise exception 'Dados comerciais inválidos. Revise a seleção.';
end $$;
revoke all on function public.record_lot_purchases(uuid,uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function public.record_lot_purchases(uuid,uuid,uuid,jsonb,boolean) to authenticated;
