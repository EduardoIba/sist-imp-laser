create or replace function public.list_seller_suppliers(target_company uuid)
returns table(id uuid,legal_name text,trade_name text)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('vendedor','administrador')
  or public.has_company_access(target_company) is not true or not exists(select 1 from public.companies c where c.id=target_company and c.is_active) then
  raise exception 'Perfil sem permissão para esta empresa' using errcode='42501';
 end if;
 return query select s.id,s.legal_name,s.trade_name from public.suppliers s
 where s.is_active order by s.legal_name,s.id;
end $$;
create or replace function public.save_seller_submission(target_company uuid,submission uuid,customer_name text,items jsonb,removed uuid[] default '{}')
returns uuid language plpgsql security definer set search_path='' as $$
declare
 group_key uuid:=coalesce(submission,gen_random_uuid());
 customer_key uuid;
 item jsonb;
 item_key uuid;
 vendor_key uuid;
 quoted numeric;
 requested numeric;
 existing public.purchase_requests;
 removed_key uuid;
begin
 if coalesce(public.current_profile_role(),'') not in ('vendedor','administrador') or public.has_company_access(target_company) is not true or not exists(select 1 from public.companies c where c.id=target_company and c.is_active) then
  raise exception 'Perfil sem permissão para esta empresa' using errcode='42501';
 end if;
 if jsonb_typeof(items) is distinct from 'array' then raise exception 'Informe os produtos'; end if;
 if jsonb_array_length(items) not between 1 and 100 then raise exception 'Informe de 1 a 100 produtos'; end if;
 if exists(select 1 from jsonb_array_elements(items) e where nullif(e->>'id','') is not null
  group by e->>'id' having count(*)>1) then raise exception 'Item repetido'; end if;
 perform pg_advisory_xact_lock(hashtextextended(group_key::text,687413));
 if submission is not null then
  select r.customer_id into customer_key from public.purchase_requests r
   where r.seller_submission_id=submission and r.company_id=target_company and r.created_by=auth.uid()
   order by r.created_at,r.id limit 1;
  if not found then raise exception 'Solicitação não encontrada' using errcode='42501'; end if;
 elsif nullif(btrim(customer_name),'') is null then raise exception 'Informe o cliente';
 end if;

 foreach removed_key in array coalesce(removed,'{}') loop
  perform 1 from public.purchase_requests r where r.id=removed_key and r.seller_submission_id=group_key
   and r.company_id=target_company and r.created_by=auth.uid() and r.batch_id is null
   and r.status='open' for update;
  if not found then raise exception 'Item indisponível para remoção'; end if;
  perform public.cancel_seller_request(removed_key);
 end loop;

 for item in select value from jsonb_array_elements(items) loop
  item_key:=nullif(item->>'id','')::uuid;
  vendor_key:=nullif(item->>'suggestedSupplierId','')::uuid;
  quoted:=(item->>'unitPrice')::numeric;
  requested:=(item->>'quantity')::numeric;
  if quoted is null or quoted::text in ('NaN','Infinity','-Infinity') or quoted<0 or quoted<>round(quoted,2)
   or quoted>=10000000000000000 then raise exception 'Informe um valor unitário válido'; end if;
  if requested is null or requested::text in ('NaN','Infinity','-Infinity') or requested<=0
   or requested<>round(requested,4) or requested>=1000000000000
   or nullif(btrim(item->>'description'),'') is null then raise exception 'Informe produto e quantidade válidos'; end if;
  if item_key is not null then
   select * into existing from public.purchase_requests r where r.id=item_key and r.seller_submission_id=group_key
    and r.company_id=target_company and r.created_by=auth.uid() and r.batch_id is null and r.status='open' for update;
   if not found then raise exception 'Item indisponível para edição'; end if;
  end if;
  if vendor_key is not null and (item_key is null or vendor_key is distinct from existing.suggested_supplier_id)
   and not exists(select 1 from public.suppliers where id=vendor_key and is_active) then
   raise exception 'Fornecedor sugerido indisponível';
  end if;
  if item_key is null then
   item_key:=public.create_or_update_seller_request(target_company,jsonb_build_object(
    'customerId',customer_key,'customerName',customer_name,'description',btrim(item->>'description'),'quantity',requested));
   select r.customer_id into customer_key from public.purchase_requests r where r.id=item_key;
  end if;
  perform set_config('app.lot_request_action','seller_update',true);
  update public.purchase_requests set seller_submission_id=group_key,
   original_product_description=btrim(item->>'description'),requested_quantity=requested,
   quoted_unit_price=quoted,suggested_supplier_id=vendor_key,updated_at=now()
  where id=item_key;
 end loop;
 return group_key;
end $$;
create or replace function public.seller_request_details(target_company uuid)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('vendedor','comprador','administrador')
  or public.has_company_access(target_company) is not true or not exists(select 1 from public.companies c where c.id=target_company and c.is_active) then
  raise exception 'Perfil sem permissão para esta empresa' using errcode='42501';
 end if;
 return query select (to_jsonb(r)-'ordinality')||jsonb_build_object(
  'author_name',creator.full_name,'submission_id',p.seller_submission_id,'quoted_unit_price',p.quoted_unit_price,
  'suggested_supplier_id',p.suggested_supplier_id,
  'suggested_supplier_name',coalesce(s.trade_name,s.legal_name),
  'salesperson_name',coalesce(profile.full_name,person.name),'batch_sequence',b.batch_sequence,
  'purchased_quantity',case when public.current_profile_role() in ('comprador','administrador')
   then coalesce((select sum(e.quantity) from public.purchase_entries e
    where e.purchase_request_id=p.id and e.status='active'),0) end)
 from public.seller_request_list(target_company) with ordinality r
 join public.purchase_requests p on p.id=r.id
 left join public.suppliers s on s.id=p.suggested_supplier_id
 left join public.salespeople person on person.id=p.salesperson_id
 left join public.user_profiles creator on creator.id=p.created_by
 left join public.user_profiles profile on profile.id=person.user_id
 left join public.purchase_batches b on b.id=p.batch_id
 order by r.ordinality;
end $$;
