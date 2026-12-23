-- Each occurrence remains independently resolvable. Never infer a customer from a product name.
create function public.purchase_occurrences(target_company uuid)
returns table(id uuid,company_id uuid,created_at timestamptz,invoice_number text,
 supplier_name text,product_name text,product_code text,quantity numeric,description text,
 status text,resolution_notes text,destinations jsonb)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador')
  or public.has_company_access(target_company) is not true
  or not exists(select from public.companies where companies.id=target_company and is_active)
 then raise exception 'Empresa indisponível' using errcode='42501'; end if;

 return query select o.id,n.company_id,o.created_at,n.invoice_number::text,
 coalesce(s.trade_name,s.legal_name,n.issuer_cnpj)::text,i.description,i.supplier_product_code,
 case when o.occurrence_type in ('shortage','excess') then abs(o.expected_quantity-o.received_quantity)
 else coalesce(o.received_quantity,x.received_quantity,o.expected_quantity) end,
 case when o.occurrence_type='unknown_product' and o.description='Produto desconhecido'
  then 'Produto sem vínculo interno' else o.description end,
 o.status,o.resolution_notes,
 coalesce((select jsonb_agg(jsonb_build_object('customer',c.name,'batch',b.batch_sequence,
  'code','SOL-'||lpad(k.number::text,greatest(6,length(k.number::text)),'0')) order by b.batch_sequence,r.created_at,r.id)
  from public.purchase_requests r
  left join public.customers c on c.id=r.customer_id and c.company_id=n.company_id
  left join public.purchase_batches b on b.id=r.batch_id and b.company_id=n.company_id
  left join public.request_codes k on k.is_submission=(r.seller_submission_id is not null)
    and k.origin_id=coalesce(r.seller_submission_id,r.id)
  where r.company_id=n.company_id and (r.id=o.purchase_request_id or
    (o.purchase_request_id is null and exists(select from public.allocations a
      where a.invoice_item_id=i.id and a.purchase_request_id=r.id)))), '[]'::jsonb)
 from public.occurrences o join public.invoices n on n.id=o.invoice_id
 left join public.suppliers s on s.id=n.supplier_id
 left join public.invoice_items i on i.id=o.invoice_item_id and i.invoice_id=n.id
 left join public.inspection_items x on x.invoice_item_id=i.id and x.inspection_id=o.inspection_id
 where n.company_id=target_company order by o.created_at desc,o.id;
end $$;
revoke all on function public.purchase_occurrences(uuid) from public,anon;
grant execute on function public.purchase_occurrences(uuid) to authenticated;
