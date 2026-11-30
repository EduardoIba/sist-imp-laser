insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('supplier-budgets','supplier-budgets',false,10485760,array['application/pdf'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['application/pdf'];

create policy supplier_budget_pdf_upload on storage.objects for insert to authenticated
 with check(bucket_id='supplier-budgets' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$'
  and public.current_profile_role() in ('comprador','administrador')
  and public.has_company_access(split_part(name,'/',1)::uuid));
create policy supplier_budget_pdf_read on storage.objects for select to authenticated
 using(bucket_id='supplier-budgets' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$'
  and public.current_profile_role() in ('comprador','administrador')
  and public.has_company_access(split_part(name,'/',1)::uuid));
create table public.supplier_budgets(
 id uuid primary key default gen_random_uuid(),company_id uuid not null references public.companies,
 supplier_id uuid not null references public.suppliers,batch_id uuid references public.purchase_batches,
 storage_path text not null unique,original_filename text not null,
 uploaded_by uuid not null references public.user_profiles,created_at timestamptz not null default now(),
 check(storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$')
);
create table public.supplier_budget_items(
 id uuid primary key default gen_random_uuid(),budget_id uuid not null references public.supplier_budgets,
 line_number integer not null check(line_number>0),supplier_code text,description text not null,
 quantity numeric(16,4) check(quantity>0),unit_price numeric(18,6) check(unit_price>=0),line_total numeric(18,2) check(line_total>=0),
 matched_request_id uuid references public.purchase_requests,
 corrected_description text,corrected_quantity numeric(16,4) check(corrected_quantity>0),corrected_unit_price numeric(18,6) check(corrected_unit_price>=0),
 decision text not null default 'pending' check(decision in ('pending','accepted','corrected','kept_pending')),
 decision_reason text,decided_by uuid references public.user_profiles,decided_at timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(budget_id,line_number),
 check((decision='pending' and decided_by is null and decided_at is null) or
  (decision<>'pending' and decided_by is not null and decided_at is not null and nullif(btrim(decision_reason),'') is not null))
);

alter table public.supplier_budgets enable row level security;
alter table public.supplier_budget_items enable row level security;
revoke all on public.supplier_budgets,public.supplier_budget_items from public,anon,authenticated;
grant select on public.supplier_budgets,public.supplier_budget_items to authenticated;
create policy supplier_budgets_read_company on public.supplier_budgets for select to authenticated
 using(public.current_profile_role() in ('comprador','administrador') and public.has_company_access(company_id));
create policy supplier_budget_items_read_company on public.supplier_budget_items for select to authenticated
 using(exists(select 1 from public.supplier_budgets b where b.id=budget_id and public.has_company_access(b.company_id)
  and public.current_profile_role() in ('comprador','administrador')));
create trigger audit_supplier_budgets after insert or update or delete on public.supplier_budgets
 for each row execute function public.record_audit();
create trigger audit_supplier_budget_items after insert or update or delete on public.supplier_budget_items
 for each row execute function public.record_audit();

create function public.register_supplier_budget(target_company uuid,target_supplier uuid,target_batch uuid,object_path text,filename text)
returns uuid language plpgsql security definer set search_path='' as $$
declare budget_key uuid;
begin
 if public.current_profile_role() not in ('comprador','administrador') or not public.has_company_access(target_company) then
  raise exception 'Somente Compras pode anexar orcamentos nesta empresa' using errcode='42501';
 end if;
 if object_path !~ ('^'||target_company::text||'/[0-9a-f-]{36}[.]pdf$') then raise exception 'Caminho do PDF invalido'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='supplier-budgets' and o.name=object_path
  and o.metadata->>'mimetype'='application/pdf') then raise exception 'PDF nao foi carregado no armazenamento privado'; end if;
 if not exists(select 1 from public.suppliers where id=target_supplier and is_active) then raise exception 'Fornecedor invalido'; end if;
 if target_batch is not null and not exists(select 1 from public.purchase_batches where id=target_batch and company_id=target_company and supplier_id=target_supplier) then
  raise exception 'Lote nao pertence a empresa e fornecedor selecionados';
 end if;
 insert into public.supplier_budgets(company_id,supplier_id,batch_id,storage_path,original_filename,uploaded_by)
 values(target_company,target_supplier,target_batch,object_path,left(filename,255),auth.uid()) returning id into budget_key;
 return budget_key;
end $$;

create function public.add_supplier_budget_item(target_budget uuid,line_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare budget_row public.supplier_budgets; request_key uuid:=nullif(line_data->>'matchedRequestId','')::uuid; item_key uuid;
begin
 select * into strict budget_row from public.supplier_budgets where id=target_budget for update;
 if public.current_profile_role() not in ('comprador','administrador') or not public.has_company_access(budget_row.company_id) then
  raise exception 'Somente Compras pode revisar orcamentos' using errcode='42501';
 end if;
 if nullif(btrim(line_data->>'description'),'') is null then raise exception 'Informe a descricao da linha'; end if;
 if request_key is not null and not exists(select 1 from public.purchase_requests where id=request_key
  and company_id=budget_row.company_id and supplier_id=budget_row.supplier_id) then raise exception 'Solicitacao nao pertence ao fornecedor/empresa'; end if;
 insert into public.supplier_budget_items(budget_id,line_number,supplier_code,description,quantity,unit_price,line_total,matched_request_id)
 values(target_budget,(line_data->>'lineNumber')::integer,nullif(line_data->>'supplierCode',''),btrim(line_data->>'description'),
  nullif(line_data->>'quantity','')::numeric,nullif(line_data->>'unitPrice','')::numeric,nullif(line_data->>'lineTotal','')::numeric,request_key)
 returning id into item_key;
 return item_key;
end $$;

create function public.decide_supplier_budget_item(target uuid,decision_value text,justification text,corrected_data jsonb default '{}')
returns void language plpgsql security definer set search_path='' as $$
declare company_key uuid;
begin
 if public.current_profile_role() not in ('comprador','administrador') then raise exception 'Somente Compras pode decidir divergencias comerciais' using errcode='42501'; end if;
 if decision_value not in ('accepted','corrected','kept_pending') or nullif(btrim(justification),'') is null then
  raise exception 'Selecione uma decisao e justifique';
 end if;
 select b.company_id into strict company_key from public.supplier_budget_items i join public.supplier_budgets b on b.id=i.budget_id where i.id=target;
 if not public.has_company_access(company_key) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if decision_value='corrected'
  and nullif(btrim(corrected_data->>'description'),'') is null
  and nullif(corrected_data->>'quantity','') is null
  and nullif(corrected_data->>'unitPrice','') is null then
  raise exception 'Informe ao menos um dado corrigido';
 end if;
 update public.supplier_budget_items set decision=decision_value,decision_reason=btrim(justification),decided_by=auth.uid(),decided_at=now(),updated_at=now(),
  corrected_description=case when decision_value='corrected' then nullif(btrim(corrected_data->>'description'),'') end,
  corrected_quantity=case when decision_value='corrected' then nullif(corrected_data->>'quantity','')::numeric end,
  corrected_unit_price=case when decision_value='corrected' then nullif(corrected_data->>'unitPrice','')::numeric end
 where id=target;
end $$;

create function public.list_supplier_budgets(target_company uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_profile_role() not in ('comprador','administrador') or not public.has_company_access(target_company) then
  raise exception 'Empresa sem permissao' using errcode='42501';
 end if;
 return coalesce((select jsonb_agg(to_jsonb(b)||jsonb_build_object('supplier_name',coalesce(s.trade_name,s.legal_name),
  'items',coalesce((select jsonb_agg(to_jsonb(i) order by i.line_number) from public.supplier_budget_items i where i.budget_id=b.id),'[]'))
  order by b.created_at desc)
  from public.supplier_budgets b join public.suppliers s on s.id=b.supplier_id where b.company_id=target_company),'[]');
end $$;

revoke all on function public.register_supplier_budget(uuid,uuid,uuid,text,text),
 public.add_supplier_budget_item(uuid,jsonb),public.decide_supplier_budget_item(uuid,text,text,jsonb),
 public.list_supplier_budgets(uuid) from public,anon;
grant execute on function public.register_supplier_budget(uuid,uuid,uuid,text,text),
 public.add_supplier_budget_item(uuid,jsonb),public.decide_supplier_budget_item(uuid,text,text,jsonb),
 public.list_supplier_budgets(uuid) to authenticated;
