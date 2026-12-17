-- Consulta administrativa também utilizável antes da migração.
with origins as (
 select e.id,e.status,case when r.company_id <> b.company_id or c.company_id <> coalesce(r.company_id,b.company_id)
 then null else coalesce(r.company_id,b.company_id) end as company
 from public.purchase_entries e join public.purchase_requests r on r.id=e.purchase_request_id
 left join public.purchase_batches b on b.id=r.batch_id
 left join public.customers c on c.id=r.customer_id
)
select status,count(distinct id) filter(where company is not null) as recovered,
count(distinct id) filter(where company is null) as unresolved from origins group by status;
