create function public.classify_seller_requests(targets uuid[], target_supplier uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 requested_count integer:=coalesce(cardinality(targets),0);
 eligible_count integer;
 batch_key uuid;
 batch_ids uuid[]:='{}';
 request_row record;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Somente Compras pode classificar solicitacoes' using errcode='42501';
 end if;
 if requested_count=0 or requested_count>500 or target_supplier is null then
  raise exception 'Selecione de 1 a 500 itens e um fornecedor ativo';
 end if;
 if (select count(distinct target_id) from unnest(targets) as input(target_id))<>requested_count then
  raise exception 'A selecao contem itens duplicados';
 end if;
 if not exists(select 1 from public.suppliers where id=target_supplier and is_active) then
  raise exception 'Fornecedor invalido';
 end if;

 select count(*) into eligible_count from public.purchase_requests r
 where r.id=any(targets) and r.company_id is not null and r.status='open'
  and (r.batch_id is null or exists(
   select 1 from public.purchase_batches b where b.id=r.batch_id and b.status='open'))
  and public.has_company_access(r.company_id)
  and not exists(select 1 from public.supplier_budget_items i where i.matched_request_id=r.id)
  and not exists(select 1 from public.purchase_entries e where e.purchase_request_id=r.id)
  and r.allocated_quantity=0;
 if eligible_count<>requested_count then
  raise exception 'Um ou mais itens estao indisponiveis, sem permissao, com lote fechado, orcamento, compra ou distribuicao';
 end if;

 -- Stable lock order avoids deadlocks when two buyers classify overlapping selections.
 for request_row in
  select r.id from public.purchase_requests r
  where r.id=any(targets)
  order by r.company_id,r.created_at,r.customer_position,r.item_position,r.id
 loop
  batch_key:=public.classify_seller_request(request_row.id,target_supplier);
  if batch_key is not null and array_position(batch_ids,batch_key) is null then
   batch_ids:=array_append(batch_ids,batch_key);
  end if;
 end loop;
 return jsonb_build_object(
  'classified_count',requested_count,
  'supplier_id',target_supplier,
  'batch_ids',to_jsonb(batch_ids)
 );
end $$;

revoke all on function public.classify_seller_requests(uuid[],uuid) from public,anon;
grant execute on function public.classify_seller_requests(uuid[],uuid) to authenticated;
