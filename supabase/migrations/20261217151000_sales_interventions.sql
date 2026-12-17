create or replace function public.guard_closed_lot_request()
returns trigger language plpgsql security definer set search_path='' as $$
declare lot_status text; action_name text;
begin
 action_name:=coalesce(current_setting('app.lot_request_action',true),'');
 if tg_op='DELETE' then
  if old.company_id is not null then raise exception 'Solicitacao de empresa preservada por auditoria; cancele pelo fluxo'; end if;
  return old;
 end if;
 if old.company_id is not null then
  if (to_jsonb(new)-'allocated_quantity'-'pending_quantity'-'updated_at')
   is not distinct from (to_jsonb(old)-'allocated_quantity'-'pending_quantity'-'updated_at') then return new; end if;
  if action_name in ('seller_update','request_cancel') then
   if new.created_by is distinct from old.created_by or new.salesperson_id is distinct from old.salesperson_id
    or new.company_id is distinct from old.company_id
    or (old.seller_submission_id is not null and new.seller_submission_id is distinct from old.seller_submission_id)
    or old.allocated_quantity>0 or exists(select from public.purchase_entries where purchase_request_id=old.id)
    or (old.seller_submission_id is not null and old.batch_id is not null and public.current_profile_role()<>'comprador')
   then raise exception 'Produto bloqueado para alteração ou cancelamento'; end if;
  end if;
  if action_name='seller_update' and (old.created_by=auth.uid() or public.current_profile_role()='administrador') and old.status='open' then
   if old.batch_id is null then lot_status:='open'; else select status into lot_status from public.purchase_batches where id=old.batch_id and company_id=old.company_id for share; end if;
   if lot_status='open' then return new; end if;
  end if;
  if action_name='classify' and old.status='open' and (
    (old.batch_id is null and old.supplier_id is null)
    or exists(select 1 from public.purchase_batches b where b.id=old.batch_id and b.status='open'))
   and new.batch_id is not null and new.supplier_id is not null
   and new.company_id is not distinct from old.company_id
   and coalesce(public.current_profile_role(),'') in ('comprador','administrador')
   and (to_jsonb(new)-'batch_id'-'supplier_id'-'customer_position'-'item_position'-'updated_at'-'pending_quantity')
    is not distinct from (to_jsonb(old)-'batch_id'-'supplier_id'-'customer_position'-'item_position'-'updated_at'-'pending_quantity')
   and exists(select 1 from public.purchase_batches b where b.id=new.batch_id and b.company_id=new.company_id
    and b.supplier_id=new.supplier_id and b.status='open') then return new;
  end if;
  if action_name='request_cancel' and old.status='open' and new.status='cancelled'
   and (public.current_profile_role() in ('comprador','administrador') or old.created_by=auth.uid()) then
   if old.batch_id is null then lot_status:='open'; else select status into lot_status from public.purchase_batches where id=old.batch_id and company_id=old.company_id for share; end if;
   if lot_status='open' then return new; end if;
  end if;
  raise exception 'Solicitacao de empresa exige operacao autorizada';
 end if;
 return new;
end $$;

-- The company is mandatory even when the operator can access multiple companies.
create function public.cancel_seller_request(target uuid,target_company uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 actor text:=coalesce(public.current_profile_role(),'');
 group_id uuid;
 item public.purchase_requests;
begin
 if actor not in ('administrador','vendedor','comprador') or public.has_company_access(target_company) is not true
  or not exists(select from public.companies where id=target_company and is_active)
 then raise exception 'Empresa indisponível' using errcode='42501'; end if;
 select seller_submission_id into group_id from public.purchase_requests
 where id=target and company_id=target_company and (actor<>'vendedor' or created_by=auth.uid());
 if not found then raise exception 'Produto indisponível' using errcode='42501'; end if;
 if group_id is not null then perform pg_advisory_xact_lock(hashtextextended(group_id::text,687413)); end if;
 select * into item from public.purchase_requests
 where id=target and company_id=target_company and seller_submission_id is not distinct from group_id
 and (actor<>'vendedor' or created_by=auth.uid()) for update;
 if not found or item.status<>'open' then raise exception 'Produto indisponível'; end if;
 perform set_config('app.lot_request_action','request_cancel',true);
 update public.purchase_requests set status='cancelled',updated_at=now() where id=item.id;
end $$;

create function public.cancel_seller_submission(target_company uuid, submission uuid)
returns void language plpgsql security definer set search_path='' as $$
declare product uuid; found_active boolean:=false;
begin
 if public.current_profile_role() is distinct from 'administrador' or submission is null
  or not exists(select from public.companies where id=target_company and is_active)
  or public.has_company_access(target_company) is not true
 then raise exception 'Acesso negado' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(submission::text,687413));
 perform 1 from public.purchase_requests where seller_submission_id=submission and company_id=target_company
  order by id for update;
 if not found then raise exception 'Solicitação indisponível' using errcode='42501'; end if;
 if exists(select from public.purchase_requests r where r.seller_submission_id=submission and r.company_id=target_company
  and r.status<>'cancelled' and (r.status<>'open' or r.batch_id is not null or r.allocated_quantity>0
  or exists(select from public.purchase_entries where purchase_request_id=r.id)))
 then raise exception 'Solicitação com produto bloqueado'; end if;
 for product in select id from public.purchase_requests where company_id=target_company
  and seller_submission_id=submission and status='open' order by id loop
  found_active:=true;
  perform public.cancel_seller_request(product,target_company);
 end loop;
 if not found_active then raise exception 'Solicitação sem produtos ativos'; end if;
end $$;
revoke all on function public.cancel_seller_submission(uuid,uuid),public.cancel_seller_request(uuid,uuid) from public,anon;
grant execute on function public.cancel_seller_submission(uuid,uuid),public.cancel_seller_request(uuid,uuid) to authenticated;

create or replace function public.cancel_seller_request(target uuid)
returns void language plpgsql security definer set search_path='' as $$
declare profile_role text := public.current_profile_role();
begin
 if coalesce(profile_role,'') not in ('vendedor','comprador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 if exists(select from public.purchase_requests where id=target and company_id is not null) then
  perform public.cancel_seller_request(target,(select company_id from public.purchase_requests where id=target));
  return;
 end if;
 perform set_config('app.lot_request_action','request_cancel',true);
 update public.purchase_requests r set status='cancelled',updated_at=now()
 where r.id=target and r.status='open'
 and (profile_role in ('comprador','administrador') or r.created_by=auth.uid())
 and (r.company_id is null or public.has_company_access(r.company_id))
 and (r.batch_id is null or exists(select 1 from public.purchase_batches b where b.id=r.batch_id and b.status='open'));
 if not found then raise exception 'Solicitacao indisponivel para cancelamento'; end if;
end $$;

create or replace function public.create_or_update_seller_request(target_company uuid,request_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 role_name text := public.current_profile_role();
 request_key uuid := nullif(request_data->>'id','')::uuid;
 supplier_key uuid := nullif(request_data->>'supplierId','')::uuid;
 customer_key uuid := nullif(request_data->>'customerId','')::uuid;
 salesperson_key uuid;
 batch_key uuid;
 item_rank integer;
 seller_name text;
begin
 if coalesce(role_name,'') not in ('vendedor','administrador') or public.has_company_access(target_company) is not true or not exists(select from public.companies where id=target_company and is_active) then
  raise exception 'Perfil sem permissao para esta empresa' using errcode='42501';
 end if;
 if role_name='vendedor' then
  select id,name into salesperson_key,seller_name from public.salespeople
   where user_id=auth.uid() and is_active;
  if salesperson_key is null then raise exception 'Sua conta ainda nao esta vinculada a um vendedor'; end if;
 else
  salesperson_key := nullif(request_data->>'salespersonId','')::uuid;
  select name into seller_name from public.salespeople where id=salesperson_key and is_active;
 end if;
 if customer_key is null and nullif(btrim(request_data->>'customerName'),'') is not null then
  insert into public.customers(company_id,name) values(target_company,btrim(request_data->>'customerName')) returning id into customer_key;
 end if;
 if customer_key is null or not exists(select 1 from public.customers where id=customer_key and (company_id=target_company or company_id is null)) then
  raise exception 'Informe um cliente valido para a empresa';
 end if;
 if supplier_key is not null and not exists(select 1 from public.suppliers where id=supplier_key and is_active) then
  raise exception 'Fornecedor invalido';
 end if;
 if nullif(btrim(request_data->>'description'),'') is null or coalesce((request_data->>'quantity')::numeric,0)<=0 then
  raise exception 'Informe produto e quantidade valida';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(target_company::text||':'||coalesce(supplier_key::text,'sem-fornecedor'),674901));
 if request_key is not null then
  perform 1 from public.purchase_requests where id=request_key and company_id=target_company
   and seller_submission_id is null and status='open' and (role_name='administrador' or created_by=auth.uid()) for update;
  if not found then raise exception 'Solicitação indisponível' using errcode='42501'; end if;
  if role_name='vendedor' and not exists(select 1 from public.purchase_requests where id=request_key and created_by=auth.uid()) then
   raise exception 'Solicitacao nao encontrada' using errcode='42501';
  end if;
  if role_name='vendedor' and supplier_key is not null and exists(
   select 1 from public.purchase_requests where id=request_key and supplier_id is null) then
   raise exception 'Solicitacao sem fornecedor deve ser classificada por Compras';
  end if;
  if exists(select 1 from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
    where r.id=request_key and (r.company_id<>target_company or b.status<>'open')) then
   raise exception 'Lote fechado: solicitacao imutavel';
  end if;
 end if;
 if supplier_key is not null then
  select id into batch_key from public.purchase_batches
   where company_id=target_company and supplier_id=supplier_key and status='open' for update;
  if batch_key is null then
   insert into public.purchase_batches(company_id,supplier_id,original_message,status,created_by)
   values(target_company,supplier_key,'Solicitacoes de vendedores','open',auth.uid()) returning id into batch_key;
  end if;
 end if;
 select coalesce(max(r.item_position),0)+1 into item_rank from public.purchase_requests r
  where r.company_id=target_company and r.batch_id is not distinct from batch_key and r.id is distinct from request_key;
 if request_key is null then
  insert into public.purchase_requests(company_id,batch_id,supplier_id,customer_id,salesperson_id,product_id,
   original_product_description,requested_quantity,customer_position,item_position,created_by,buyer_data)
  values(target_company,batch_key,supplier_key,customer_key,salesperson_key,
   nullif(request_data->>'productId','')::uuid, btrim(request_data->>'description'),
   (request_data->>'quantity')::numeric,1,item_rank,auth.uid(),coalesce(request_data,'{}')) returning id into request_key;
 else
  perform set_config('app.lot_request_action','seller_update',true);
  update public.purchase_requests set batch_id=batch_key,supplier_id=supplier_key,customer_id=customer_key,

   original_product_description=btrim(request_data->>'description'),requested_quantity=(request_data->>'quantity')::numeric,
   customer_position=1,item_position=item_rank,
   buyer_data=buyer_data || (request_data-'id'-'salespersonId'-'productId'),updated_at=now()
  where id=request_key and company_id=target_company and status='open';
  if not found then raise exception 'Solicitacao indisponivel para edicao'; end if;
 end if;
 return request_key;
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
   where r.seller_submission_id=submission and r.status='open' and r.company_id=target_company and (r.created_by=auth.uid() or public.current_profile_role()='administrador')
   order by r.created_at,r.id limit 1;
  if not found then raise exception 'Solicitação não encontrada' using errcode='42501'; end if;
 elsif nullif(btrim(customer_name),'') is null then raise exception 'Informe o cliente';
 end if;

 foreach removed_key in array coalesce(removed,'{}') loop
  perform 1 from public.purchase_requests r where r.id=removed_key and r.seller_submission_id=group_key
   and r.company_id=target_company and (r.created_by=auth.uid() or public.current_profile_role()='administrador') and r.batch_id is null
   and r.status='open' for update;
  if not found then raise exception 'Item indisponível para remoção'; end if;
  perform public.cancel_seller_request(removed_key,target_company);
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
    and r.company_id=target_company and (r.created_by=auth.uid() or public.current_profile_role()='administrador') and r.batch_id is null and r.status='open' for update;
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
 left join public.suppliers s on s.id=p.suggested_supplier_id
 left join public.salespeople person on person.id=p.salesperson_id
 left join public.user_profiles creator on creator.id=p.created_by
 left join public.user_profiles profile on profile.id=person.user_id
 left join public.purchase_batches b on b.id=p.batch_id
 order by r.ordinality;
end $$;
