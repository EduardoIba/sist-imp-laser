-- Keep the immutable database IDs in legacy workspace snapshots, even when old
-- buyer_data JSON predates explicit IDs. This makes edit/round-trip idempotent.
create or replace function public.load_buyer_workspace() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Perfil sem permissao para Compras' using errcode='42501';
 end if;
 return (select jsonb_build_object('revision',w.revision,'data',w.settings || jsonb_build_object(
  'imports',coalesce((select jsonb_agg(b.buyer_data || jsonb_build_object('id',b.id,'sequence',b.batch_sequence) order by b.batch_sequence desc)
   from public.purchase_batches b where b.status='confirmed' and b.company_id is null),'[]'),
  'requests',coalesce((select jsonb_agg(r.buyer_data || jsonb_build_object('id',r.id,'importId',r.batch_id,
   'allocatedQty',r.allocated_quantity,'pendingQty',r.pending_quantity)
   order by b.batch_sequence desc,r.customer_position,r.item_position)
   from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
   where r.status<>'archived' and b.status='confirmed' and r.company_id is null),'[]')
 )) from public.buyer_workspace w);
end $$;
