create or replace function public.record_company_purchase(target uuid, purchased_quantity numeric, paid_unit_price numeric, operation_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 item public.purchase_requests;
 purchased numeric;
 saved public.purchase_entries;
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
  if saved.created_by is distinct from auth.uid() or saved.quantity<>purchased_quantity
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
 if purchased+purchased_quantity>item.requested_quantity then raise exception 'Quantidade supera o saldo a comprar'; end if;
 insert into public.purchase_entries(purchase_request_id,supplier_id,product_id,quantity,unit_price,
  operation_group_id,purchase_date,purchased_at,created_by)
 values(target,item.supplier_id,item.product_id,purchased_quantity,paid_unit_price,
  operation_id,(now() at time zone 'America/Sao_Paulo')::date,now(),auth.uid())
 returning * into saved;
 return saved.id;
end $$;
revoke all on function public.record_company_purchase(uuid,numeric,numeric,uuid) from public,anon,authenticated;
grant execute on function public.record_company_purchase(uuid,numeric,numeric,uuid) to authenticated;
