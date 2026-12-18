create function public.purchase_origin(request_company uuid, batch_company uuid, customer_company uuid)
returns uuid language sql immutable set search_path='' as $$
 select case when request_company <> batch_company or customer_company <> coalesce(request_company,batch_company)
 then null else coalesce(request_company,batch_company) end
$$;
revoke all on function public.purchase_origin(uuid,uuid,uuid) from public, anon, authenticated;

-- Resolve before filtering. RLS on a joined table could otherwise hide a conflicting parent.
create function public.can_read_purchase(request_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.current_profile_role() in ('comprador','administrador') and exists(
 select 1 from public.purchase_requests r
 left join public.purchase_batches b on b.id=r.batch_id
 left join public.customers c on c.id=r.customer_id
 where r.id=request_id and public.purchase_origin(r.company_id,b.company_id,c.company_id) is not null
 and public.has_company_access(public.purchase_origin(r.company_id,b.company_id,c.company_id)))
$$;
revoke all on function public.can_read_purchase(uuid) from public,anon;
grant execute on function public.can_read_purchase(uuid) to authenticated;
drop policy if exists purchase_entries_read_company on public.purchase_entries;
create policy purchase_entries_read_company on public.purchase_entries for select to authenticated
 using(public.can_read_purchase(purchase_request_id));

create function public.list_company_purchases(target_company uuid,before_time timestamptz default null,before_id uuid default null)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if target_company is null or coalesce(public.current_profile_role(),'') not in ('comprador','administrador')
 or public.has_company_access(target_company) is not true then
 raise exception 'Acesso negado' using errcode='42501';
 end if;
 if (before_time is null) <> (before_id is null) then raise exception 'Cursor incompleto'; end if;
 return query select jsonb_build_object(
 'id',e.id,'time',coalesce(e.purchased_at,e.created_at),'product',r.original_product_description,
 'quantity',e.quantity::text,'price',e.unit_price::text,'total',e.total_amount::text,
 'status',e.status,'operation',e.operation_type,'request',r.id,'batch',b.batch_sequence::text,
 'batch_id',r.batch_id,'customer',c.name,'supplier',coalesce(s.trade_name,s.legal_name),
 'author',u.full_name,'reference',p.internal_code,
 'quoted_reference',case when p.internal_code is null then (
   select min(nullif(btrim(i.supplier_code),''))
   from public.supplier_budget_items i join public.supplier_budgets d on d.id=i.budget_id
   where i.matched_request_id=r.id and i.decision in ('accepted','corrected')
    and d.company_id=target_company and d.batch_id=r.batch_id and d.supplier_id=e.supplier_id
   having count(distinct nullif(btrim(i.supplier_code),''))=1
 ) end,'date',e.purchase_date,'purchased',e.purchased_at)
 from public.purchase_entries e join public.purchase_requests r on r.id=e.purchase_request_id
 left join public.purchase_batches b on b.id=r.batch_id
 left join public.customers c on c.id=r.customer_id
 left join public.user_profiles u on u.id=e.created_by
 left join public.suppliers s on s.id=e.supplier_id
 left join public.products p on p.id=e.product_id
 where public.purchase_origin(r.company_id,b.company_id,c.company_id)=target_company
 and (before_time is null or (coalesce(e.purchased_at,e.created_at),e.id)<(before_time,before_id))
 order by coalesce(e.purchased_at,e.created_at) desc,e.id desc limit 100;
end $$;
revoke all on function public.list_company_purchases(uuid,timestamptz,uuid) from public,anon;
grant execute on function public.list_company_purchases(uuid,timestamptz,uuid) to authenticated;
