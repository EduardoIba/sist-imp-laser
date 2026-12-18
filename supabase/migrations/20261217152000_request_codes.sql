-- One immutable number per original submission or standalone legacy item.
set local lock_timeout='3s';
lock table public.purchase_requests in share row exclusive mode;
create table public.request_codes(
 is_submission boolean not null,
 origin_id uuid not null,
 number bigint generated always as identity unique,
 primary key(is_submission,origin_id)
);
alter table public.request_codes enable row level security;
revoke all on public.request_codes from public,anon,authenticated;
revoke all on sequence public.request_codes_number_seq from public,anon,authenticated;

do $$
begin
 if exists(select from public.purchase_requests where seller_submission_id is not null
  group by seller_submission_id having count(distinct company_id)>1 or count(company_id)<>count(*))
 then raise exception 'Envio com empresa ausente ou conflitante'; end if;
end $$;

insert into public.request_codes(is_submission,origin_id)
 select distinct seller_submission_id is not null,coalesce(seller_submission_id,id)
 from public.purchase_requests;

-- save_seller_submission inserts a row before assigning its submission in the same transaction.
create function public.assign_request_code() returns trigger
language plpgsql security definer set search_path='' as $$
declare source uuid;
begin
 select seller_submission_id into source from public.purchase_requests where id=new.id;
 if not found then return null; end if;
 if source is not null and exists(select from public.purchase_requests
  where seller_submission_id=source and company_id is distinct from new.company_id)
 then raise exception 'Empresa divergente no envio'; end if;
 if not exists(select from public.request_codes where is_submission=(source is not null)
   and origin_id=coalesce(source,new.id)) then
  insert into public.request_codes(is_submission,origin_id)
   values(source is not null,coalesce(source,new.id)) on conflict do nothing;
 end if;
 return null;
end $$;
revoke all on function public.assign_request_code() from public,anon,authenticated;
create constraint trigger assign_request_code after insert or update of seller_submission_id
 on public.purchase_requests deferrable initially deferred
 for each row execute function public.assign_request_code();

create or replace function public.list_company_purchases(target_company uuid,before_time timestamptz default null,before_id uuid default null)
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
 'status',e.status,'operation',e.operation_type,'request',r.id,
 'request_code','SOL-'||lpad(code.number::text,greatest(6,length(code.number::text)),'0'),'batch',b.batch_sequence::text,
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
 left join public.request_codes code on code.is_submission=(r.seller_submission_id is not null)
  and code.origin_id=coalesce(r.seller_submission_id,r.id)
 left join public.purchase_batches b on b.id=r.batch_id
 left join public.customers c on c.id=r.customer_id
 left join public.user_profiles u on u.id=e.created_by
 left join public.suppliers s on s.id=e.supplier_id
 left join public.products p on p.id=e.product_id
 where public.purchase_origin(r.company_id,b.company_id,c.company_id)=target_company
 and (before_time is null or (coalesce(e.purchased_at,e.created_at),e.id)<(before_time,before_id))
 order by coalesce(e.purchased_at,e.created_at) desc,e.id desc limit 100;
end $$;
