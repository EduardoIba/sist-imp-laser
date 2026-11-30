create function public.has_company_access(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.user_profiles p
  where p.id=auth.uid() and p.is_active and (
   p.role='administrador' or exists(
    select 1 from public.company_memberships m
    join public.companies c on c.id=m.company_id
    where m.user_id=p.id and m.company_id=target and c.is_active
   )
  )
 )
$$;

create function public.list_accessible_companies()
returns table(company_id uuid,legal_name text,cnpj text,is_active boolean,is_default boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_profile_role() is null then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 return query
 select c.id,c.legal_name,c.cnpj,c.is_active,
  coalesce(m.is_default,false) or (public.current_profile_role()='administrador' and not exists(
   select 1 from public.company_memberships x where x.user_id=auth.uid() and x.is_default
  ))
 from public.companies c
 left join public.company_memberships m on m.company_id=c.id and m.user_id=auth.uid()
 where public.current_profile_role()='administrador' or (c.is_active and m.user_id=auth.uid())
 order by coalesce(m.is_default,false) desc,c.legal_name,c.id;
end $$;

create function public.manage_company(target uuid,legal_name text,document text,active boolean default true)
returns uuid language plpgsql security definer set search_path='' as $$
declare company_key uuid;
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 if nullif(btrim(legal_name),'') is null or not public.is_valid_cnpj(document) then
  raise exception 'Informe razão social e CNPJ com 14 dígitos';
 end if;
 if target is null then
  insert into public.companies(legal_name,cnpj,created_by)
  values(btrim(legal_name),document,auth.uid()) returning id into company_key;
 else
  update public.companies set legal_name=btrim($2),cnpj=$3,is_active=$4,updated_at=now()
  where id=target returning id into company_key;
  if company_key is null then raise exception 'Empresa não encontrada'; end if;
 end if;
 return company_key;
end $$;

create function public.set_company_membership(target_user uuid,target_company uuid,allowed boolean,make_default boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 if not exists(select 1 from public.user_profiles where id=target_user and is_active) then
  raise exception 'Usuário ativo não encontrado';
 end if;
 if not exists(select 1 from public.companies where id=target_company and is_active) then
  raise exception 'Empresa ativa não encontrada';
 end if;
 select to_jsonb(m) into previous from public.company_memberships m
 where m.user_id=target_user and m.company_id=target_company;
 if allowed then
  if make_default then
   update public.company_memberships set is_default=false
   where user_id=target_user and is_default and company_id<>target_company;
  end if;
  insert into public.company_memberships(user_id,company_id,is_default,granted_by)
  values(target_user,target_company,make_default,auth.uid())
  on conflict(user_id,company_id) do update set is_default=excluded.is_default,granted_by=auth.uid(),granted_at=now();
 else
  delete from public.company_memberships where user_id=target_user and company_id=target_company;
 end if;
 insert into public.audit_logs(user_id,entity_type,entity_id,action,previous_data,new_data,reason)
 values(auth.uid(),'company_memberships',target_user,case when allowed then 'UPSERT' else 'DELETE' end,
  previous,case when allowed then jsonb_build_object('company_id',target_company,'is_default',make_default) end,
  'Acesso à empresa atualizado por administrador');
end $$;

create function public.list_company_memberships()
returns table(user_id uuid,full_name text,role text,company_id uuid,is_default boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 return query
 select p.id,p.full_name,p.role,m.company_id,m.is_default
 from public.user_profiles p
 left join public.company_memberships m on m.user_id=p.id
 order by p.full_name,p.id,m.company_id;
end $$;

revoke all on function public.has_company_access(uuid),public.list_accessible_companies(),
 public.manage_company(uuid,text,text,boolean),public.set_company_membership(uuid,uuid,boolean,boolean)
 from public,anon;
grant execute on function public.has_company_access(uuid),public.list_accessible_companies(),
 public.manage_company(uuid,text,text,boolean),public.set_company_membership(uuid,uuid,boolean,boolean)
 to authenticated;
revoke all on function public.list_company_memberships() from public,anon;
grant execute on function public.list_company_memberships() to authenticated;

create trigger audit_company after insert or update or delete on public.companies
 for each row execute function public.record_audit();

alter table public.customers add column company_id uuid references public.companies;
alter table public.customers drop constraint if exists customers_document_key;
create unique index customers_company_document_unique
 on public.customers(company_id,document) where company_id is not null and document is not null;

drop policy if exists read_allowed on public.customers;
create policy customers_read_company on public.customers for select to authenticated
 using(exists(select 1 from public.purchase_requests r where r.customer_id=id and public.has_company_access(r.company_id))
  or (company_id is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.purchase_entries;
create policy purchase_entries_read_company on public.purchase_entries for select to authenticated
 using(exists(select 1 from public.purchase_requests r where r.id=purchase_request_id and public.has_company_access(r.company_id))
  or exists(select 1 from public.purchase_requests r where r.id=purchase_request_id and r.company_id is null and public.current_profile_role()='administrador'));

create policy companies_read_member on public.companies for select to authenticated
 using(public.has_company_access(id));
create policy memberships_read_self_or_admin on public.company_memberships for select to authenticated
 using(user_id=auth.uid() or public.current_profile_role()='administrador');

drop policy if exists read_allowed on public.purchase_batches;
create policy purchase_batches_read_company on public.purchase_batches for select to authenticated
 using(public.has_company_access(company_id) or (company_id is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.purchase_requests;
create policy purchase_requests_read_company on public.purchase_requests for select to authenticated
 using(public.has_company_access(company_id) or (company_id is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.invoices;
create policy invoices_read_company on public.invoices for select to authenticated
 using(public.has_company_access(company_id) or (company_id is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.invoice_items;
create policy invoice_items_read_company on public.invoice_items for select to authenticated
 using(exists(select 1 from public.invoices i where i.id=invoice_id and public.has_company_access(i.company_id))
  or exists(select 1 from public.invoices i where i.id=invoice_id and i.company_id is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.receiving_inspections;
create policy inspections_read_company on public.receiving_inspections for select to authenticated
 using(exists(select 1 from public.invoices i where i.id=invoice_id and public.has_company_access(i.company_id))
  or exists(select 1 from public.invoices i where i.id=invoice_id and i.company_id is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.inspection_items;
create policy inspection_items_read_company on public.inspection_items for select to authenticated
 using(public.has_company_access((select i.company_id from public.invoices i where i.id=invoice_id))
  or ((select i.company_id from public.invoices i where i.id=invoice_id) is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.allocations;
create policy allocations_read_company on public.allocations for select to authenticated
 using(exists(select 1 from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id
  where ii.id=invoice_item_id and public.has_company_access(i.company_id))
  or exists(select 1 from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id
   where ii.id=invoice_item_id and i.company_id is null and public.current_profile_role()='administrador'));

drop policy if exists read_allowed on public.occurrences;
create policy occurrences_read_company on public.occurrences for select to authenticated
 using(exists(select 1 from public.invoices i where i.id=invoice_id and public.has_company_access(i.company_id))
  or exists(select 1 from public.invoices i where i.id=invoice_id and i.company_id is null and public.current_profile_role()='administrador'));

drop function public.receiving_pending_requests();
create function public.receiving_pending_requests(target_company uuid)
returns table (request_id uuid,supplier_id uuid,supplier_name text,customer_name text,product_id uuid,
 product_name text,batch_sequence bigint,customer_position integer,item_position integer,pending_quantity numeric,
 confirmed_at timestamptz,created_at timestamptz,requested_quantity numeric,allocated_quantity numeric,
 salesperson_name text,company_id uuid)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador') then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 if not public.has_company_access(target_company) then
  raise exception 'Empresa sem permissão' using errcode='42501';
 end if;
 return query
 select r.id,r.supplier_id,coalesce(s.trade_name,s.legal_name),c.name,r.product_id,
  coalesce(p.name,r.original_product_description),b.batch_sequence,r.customer_position,r.item_position,
  r.pending_quantity,b.confirmed_at,r.created_at,r.requested_quantity,r.allocated_quantity,sp.name,r.company_id
 from public.purchase_requests r
 join public.purchase_batches b on b.id=r.batch_id
 join public.customers c on c.id=r.customer_id
 left join public.suppliers s on s.id=r.supplier_id
 left join public.products p on p.id=r.product_id
 left join public.salespeople sp on sp.id=r.salesperson_id
 where r.company_id=target_company and r.status='open' and b.status='confirmed' and r.pending_quantity>0
 order by b.batch_sequence,r.created_at,r.id;
end $$;
revoke all on function public.receiving_pending_requests(uuid) from public,anon;
grant execute on function public.receiving_pending_requests(uuid) to authenticated;

notify pgrst, 'reload schema';
