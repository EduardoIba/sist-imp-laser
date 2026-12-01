-- Reconstruct absent legacy JSON fields from normalized columns before returning
-- a snapshot; IDs, customers, suppliers and quantities must survive a round trip.
create or replace function public.load_buyer_workspace() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Perfil sem permissao para Compras' using errcode='42501';
 end if;
 return (select jsonb_build_object('revision',w.revision,'data',w.settings || jsonb_build_object(
  'imports',coalesce((select jsonb_agg(b.buyer_data || jsonb_build_object('id',b.id,'sequence',b.batch_sequence) order by b.batch_sequence desc)
   from public.purchase_batches b where b.status='confirmed' and b.company_id is null),'[]'),
  'requests',coalesce((select jsonb_agg(r.buyer_data || jsonb_build_object(
   'id',r.id,'importId',r.batch_id,
   'client',coalesce(nullif(r.buyer_data->>'client',''),c.name),
   'seller',coalesce(nullif(r.buyer_data->>'seller',''),sp.name,''),
   'supplier',coalesce(nullif(r.buyer_data->>'supplier',''),s.legal_name,''),
   'sku',coalesce(nullif(r.buyer_data->>'sku',''),p.internal_code,r.original_product_description),
   'quantity',case when nullif(r.buyer_data->>'quantity','') is null then to_jsonb(r.requested_quantity) else r.buyer_data->'quantity' end,
   'purchasedQty',case when nullif(r.buyer_data->>'purchasedQty','') is null then to_jsonb(r.allocated_quantity) else r.buyer_data->'purchasedQty' end,
   'allocatedQty',r.allocated_quantity,'pendingQty',r.pending_quantity)
   order by b.batch_sequence desc,r.customer_position,r.item_position)
   from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
   left join public.customers c on c.id=r.customer_id
   left join public.salespeople sp on sp.id=r.salesperson_id
   left join public.suppliers s on s.id=r.supplier_id
   left join public.products p on p.id=r.product_id
   where r.status<>'archived' and b.status='confirmed' and r.company_id is null),'[]')
 )) from public.buyer_workspace w);
end $$;
