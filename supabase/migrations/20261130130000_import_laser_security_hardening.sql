-- Close the NULL-role authorization gap and make company lot classification
-- depend on an explicit, company/supplier-consistent state transition.
create or replace function public.load_buyer_workspace() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Perfil sem permissao para Compras' using errcode='42501';
 end if;
 return (select jsonb_build_object('revision',w.revision,'data',w.settings || jsonb_build_object(
  'imports',coalesce((select jsonb_agg(b.buyer_data || jsonb_build_object('sequence',b.batch_sequence) order by b.batch_sequence desc)
   from public.purchase_batches b where b.status='confirmed' and b.company_id is null),'[]'),
  'requests',coalesce((select jsonb_agg(r.buyer_data || jsonb_build_object('allocatedQty',r.allocated_quantity,'pendingQty',r.pending_quantity)
   order by b.batch_sequence desc,r.customer_position,r.item_position)
   from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
   where r.status<>'archived' and b.status='confirmed' and r.company_id is null),'[]')
 )) from public.buyer_workspace w);
end $$;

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
  if (to_jsonb(new)-'allocated_quantity'-'updated_at') is not distinct from (to_jsonb(old)-'allocated_quantity'-'updated_at') then return new; end if;
  if action_name='seller_update' and old.created_by=auth.uid() and old.status='open' then
   if old.batch_id is null then lot_status:='open'; else select status into lot_status from public.purchase_batches where id=old.batch_id; end if;
   if lot_status='open' then return new; end if;
  end if;
  if old.status='open' and old.batch_id is null and old.supplier_id is null
   and new.batch_id is not null and new.supplier_id is not null
   and new.company_id is not distinct from old.company_id
   and coalesce(public.current_profile_role(),'') in ('comprador','administrador')
   and (to_jsonb(new)-'batch_id'-'supplier_id'-'customer_position'-'item_position'-'updated_at')
    is not distinct from (to_jsonb(old)-'batch_id'-'supplier_id'-'customer_position'-'item_position'-'updated_at')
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
