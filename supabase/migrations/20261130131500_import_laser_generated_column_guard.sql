-- BEFORE UPDATE triggers observe generated columns before PostgreSQL recomputes them.
-- Exclude pending_quantity from the immutable-row comparison during lot classification.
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
  if old.status='open' and old.batch_id is null and old.supplier_id is null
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
