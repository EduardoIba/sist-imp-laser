create or replace function public.seller_request_details(target_company uuid)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('vendedor','comprador','administrador')
  or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissão para esta empresa' using errcode='42501';
 end if;
 return query select (to_jsonb(r)-'ordinality')||jsonb_build_object(
  'submission_id',p.seller_submission_id,'quoted_unit_price',p.quoted_unit_price,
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
 left join public.user_profiles profile on profile.id=person.user_id
 left join public.purchase_batches b on b.id=p.batch_id
 order by r.ordinality;
end $$;

create function public.save_supplier_commercial_name(target uuid, commercial_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 cleaned text:=nullif(btrim(commercial_name),'');
 saved uuid;
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Somente Master pode administrar fornecedores' using errcode='42501';
 end if;
 if cleaned is null or length(cleaned)>120 then raise exception 'Informe um nome comercial válido'; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(cleaned), 981445));
 if exists(select 1 from public.suppliers s where s.id is distinct from target
  and (lower(btrim(s.legal_name))=lower(cleaned) or lower(btrim(s.trade_name))=lower(cleaned))) then
  raise exception 'Já existe um fornecedor com esse nome';
 end if;
 if target is null then
  insert into public.suppliers(legal_name,trade_name) values(cleaned,cleaned) returning id into saved;
 else
  update public.suppliers set trade_name=cleaned,updated_at=now() where id=target returning id into saved;
  if saved is null then raise exception 'Fornecedor não encontrado'; end if;
 end if;
 return saved;
end $$;
revoke all on function public.save_supplier_commercial_name(uuid,text) from public,anon,authenticated;
grant execute on function public.save_supplier_commercial_name(uuid,text) to authenticated;

create function public.record_company_purchase(target uuid, purchased_quantity numeric, paid_unit_price numeric, operation_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 item public.purchase_requests;
 purchased numeric;
 saved uuid;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Somente Compras pode registrar compras' using errcode='42501';
 end if;
 select * into item from public.purchase_requests where id=target for update;
 if not found or not public.has_company_access(item.company_id) then
  raise exception 'Solicitação não disponível para esta empresa' using errcode='42501';
 end if;
 if operation_id is null or purchased_quantity is null or paid_unit_price is null
  or purchased_quantity::text in ('NaN','Infinity','-Infinity')
  or paid_unit_price::text in ('NaN','Infinity','-Infinity')
  or purchased_quantity<=0 or purchased_quantity<>round(purchased_quantity,4)
  or paid_unit_price<0 or paid_unit_price<>round(paid_unit_price,6) or paid_unit_price>=1000000000000 then
  raise exception 'Informe quantidade e valor unitário efetivo válidos';
 end if;
 select id into saved from public.purchase_entries where purchase_request_id=target and operation_group_id=operation_id;
 if found then return saved; end if;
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
 returning id into saved;
 return saved;
end $$;
revoke all on function public.record_company_purchase(uuid,numeric,numeric,uuid) from public,anon,authenticated;
grant execute on function public.record_company_purchase(uuid,numeric,numeric,uuid) to authenticated;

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
  if action_name='seller_update' and old.created_by=auth.uid() and old.status='open' then
   if old.batch_id is null then lot_status:='open'; else select status into lot_status from public.purchase_batches where id=old.batch_id; end if;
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
   if old.batch_id is null then lot_status:='open'; else select status into lot_status from public.purchase_batches where id=old.batch_id; end if;
   if lot_status='open' then return new; end if;
  end if;
  raise exception 'Solicitacao de empresa exige operacao autorizada';
 end if;
 return new;
end $$;

create or replace function public.classify_seller_request(target uuid,target_supplier uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare request_row public.purchase_requests; batch_key uuid; item_rank integer;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Somente Compras pode classificar solicitacoes' using errcode='42501';
 end if;
 select * into strict request_row from public.purchase_requests where id=target and company_id is not null and status='open' for update;
 if not public.has_company_access(request_row.company_id) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if request_row.batch_id is not null then
  perform 1 from public.purchase_batches where id=request_row.batch_id and status='open' for update;
  if not found then raise exception 'Só é possível trocar o fornecedor de itens em lote aberto'; end if;
  if request_row.supplier_id=target_supplier then return request_row.batch_id; end if;
  if exists(select 1 from public.supplier_budget_items where matched_request_id=target)
   or exists(select 1 from public.purchase_entries where purchase_request_id=target)
   or request_row.allocated_quantity>0 then
   raise exception 'Item já possui orçamento vinculado, compra ou distribuição';
  end if;
 end if;
 if not exists(select 1 from public.suppliers where id=target_supplier and is_active) then raise exception 'Fornecedor invalido'; end if;
 perform pg_advisory_xact_lock(hashtextextended(request_row.company_id::text||':'||target_supplier::text,674901));
 select id into batch_key from public.purchase_batches where company_id=request_row.company_id and supplier_id=target_supplier and status='open' for update;
 if batch_key is null then
  insert into public.purchase_batches(company_id,supplier_id,original_message,status,created_by)
  values(request_row.company_id,target_supplier,'Solicitacoes classificadas por Compras','open',auth.uid()) returning id into batch_key;
 end if;
 select coalesce(max(item_position),0)+1 into item_rank from public.purchase_requests where batch_id=batch_key;
 perform set_config('app.lot_request_action','classify',true);
 update public.purchase_requests set supplier_id=target_supplier,batch_id=batch_key,customer_position=1,item_position=item_rank,updated_at=now() where id=target;
 return batch_key;
end $$;
