create function public.is_valid_supplier_cnpj(document text)
returns boolean language plpgsql immutable strict set search_path='' as $$
declare base text:=left(document,12); position integer; total integer; digit integer; dv integer;
begin
 if document !~ '^[A-Z0-9]{12}[0-9]{2}$' or document ~ '^([0-9])\1{13}$' then return false; end if;
 for digit in 1..2 loop
  total:=0;
  for position in 1..length(base) loop
   total:=total+(ascii(substr(base,position,1))-48)*(2+(length(base)-position)%8);
  end loop;
  dv:=case when total%11<2 then 0 else 11-total%11 end;
  base:=base||dv::text;
 end loop;
 return base=document;
end $$;
revoke all on function public.is_valid_supplier_cnpj(text) from public,anon,authenticated;

-- Preserve the original unique constraint and the historical numeric registrations.
alter table public.suppliers drop constraint suppliers_cnpj_check,
 add constraint suppliers_cnpj_check check(cnpj ~ '^[A-Z0-9]{12}[0-9]{2}$'),
 add column commercial_notes text;

create function public.save_supplier(target uuid, supplier_name text, document text,
 phone_number text, email_address text, contact text, notes text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 cleaned text:=nullif(btrim(supplier_name),'');
 canonical text:=nullif(upper(regexp_replace(btrim(document),'[./[:space:]-]','','g')),'');
 previous text;
 saved uuid;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Perfil sem permissão para administrar fornecedores' using errcode='42501';
 end if;
 if cleaned is null or length(cleaned)>120 then raise exception 'Informe um nome de até 120 caracteres'; end if;
 if target is not null then
  select cnpj into previous from public.suppliers where id=target for update;
  if not found then raise exception 'Fornecedor não encontrado'; end if;
 end if;
 if (canonical is null and (target is null or previous is not null))
  or (canonical is not null and canonical is distinct from previous and not public.is_valid_supplier_cnpj(canonical))
 then raise exception 'Informe um CNPJ válido'; end if;
 if length(coalesce(email_address,''))>254 or (nullif(btrim(email_address),'') is not null
  and btrim(email_address) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
  raise exception 'Informe um e-mail válido';
 end if;
 if length(coalesce(phone_number,''))>40 or length(coalesce(contact,''))>120 or length(coalesce(notes,''))>2000 then
  raise exception 'Telefone, contato ou observações excedem o limite';
 end if;
 if target is null then
  insert into public.suppliers(legal_name,trade_name,cnpj,phone,email,contact_name,commercial_notes)
  values(cleaned,cleaned,canonical,nullif(btrim(phone_number),''),nullif(btrim(email_address),''),
   nullif(btrim(contact),''),nullif(btrim(notes),'')) returning id into saved;
 else
  update public.suppliers set trade_name=cleaned,cnpj=canonical,phone=nullif(btrim(phone_number),''),
   email=nullif(btrim(email_address),''),contact_name=nullif(btrim(contact),''),
   commercial_notes=nullif(btrim(notes),''),updated_at=now() where id=target returning id into saved;
 end if;
 return saved;
end $$;

create function public.set_supplier_active(target uuid, active boolean)
returns void language plpgsql security definer set search_path='' as $$
declare current_status boolean;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Perfil sem permissão para administrar fornecedores' using errcode='42501';
 end if;
 if active is null then raise exception 'Informe a situação do fornecedor'; end if;
 select is_active into current_status from public.suppliers where id=target for update;
 if not found then raise exception 'Fornecedor não encontrado'; end if;
 if current_status=active then return; end if;
 if not active and (
  exists(select 1 from public.purchase_batches where supplier_id=target and status='open')
  or exists(select 1 from public.purchase_requests where supplier_id=target and status='open' and pending_quantity>0)
 ) then raise exception 'Fornecedor tem lote aberto ou solicitação pendente. Finalize essas operações antes de inativar.'; end if;
 update public.suppliers set is_active=active,updated_at=now() where id=target;
end $$;

revoke all on function public.save_supplier(uuid,text,text,text,text,text,text), public.set_supplier_active(uuid,boolean) from public,anon;
grant execute on function public.save_supplier(uuid,text,text,text,text,text,text), public.set_supplier_active(uuid,boolean) to authenticated;

-- The legacy entry point can still edit names. All new suppliers use the validated catalog.
create or replace function public.save_supplier_commercial_name(target uuid, commercial_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Somente Master pode administrar fornecedores' using errcode='42501';
 end if;
 if target is null then raise exception 'Use o cadastro de fornecedores para informar o CNPJ'; end if;
 if nullif(btrim(commercial_name),'') is null or length(btrim(commercial_name))>120 then
  raise exception 'Informe um nome comercial válido'; end if;
 update public.suppliers set trade_name=btrim(commercial_name),updated_at=now() where id=target returning id into saved;
 if saved is null then raise exception 'Fornecedor não encontrado'; end if;
 return saved;
end $$;

create or replace function public.classify_seller_request(target uuid,target_supplier uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare request_row public.purchase_requests; batch_key uuid; item_rank integer;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Somente Compras pode classificar solicitacoes' using errcode='42501';
 end if;
 select * into strict request_row from public.purchase_requests where id=target and company_id is not null and status='open' for update;
 if not public.has_company_access(request_row.company_id) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if request_row.batch_id is not null then
  perform 1 from public.purchase_batches where id=request_row.batch_id and status='open' for update;
  if not found then raise exception 'Só é possível trocar o fornecedor de itens em lote aberto'; end if;
  if request_row.supplier_id=target_supplier then return request_row.batch_id; end if;
  if exists(select 1 from public.supplier_budget_items where matched_request_id=target)
   or exists(select 1 from public.purchase_entries where purchase_request_id=target)
   or request_row.allocated_quantity>0 then
   raise exception 'Item já possui orçamento vinculado, compra ou distribuição';
  end if;
 end if;
 perform 1 from public.suppliers where id=target_supplier and is_active for key share;
 if not found then raise exception 'Fornecedor invalido'; end if;
 perform pg_advisory_xact_lock(hashtextextended(request_row.company_id::text||':'||target_supplier::text,674901));
 select id into batch_key from public.purchase_batches where company_id=request_row.company_id and supplier_id=target_supplier and status='open' for update;
 if batch_key is null then
  insert into public.purchase_batches(company_id,supplier_id,original_message,status,created_by)
  values(request_row.company_id,target_supplier,'Solicitacoes classificadas por Compras','open',auth.uid()) returning id into batch_key;
 end if;
 select coalesce(max(item_position),0)+1 into item_rank from public.purchase_requests where batch_id=batch_key;
 perform set_config('app.lot_request_action','classify',true);
 update public.purchase_requests set supplier_id=target_supplier,batch_id=batch_key,customer_position=1,item_position=item_rank,updated_at=now() where id=target;
 return batch_key;
end $$;

-- Commercial notes are part of the catalog administration screen, not the shared selectors.
revoke select on public.suppliers from authenticated;
grant select (id,legal_name,trade_name,cnpj,contact_name,phone,email,is_active,created_at,updated_at)
 on public.suppliers to authenticated;

create function public.list_supplier_catalog(page_offset integer default 0)
returns setof public.suppliers language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Perfil sem permissão para administrar fornecedores' using errcode='42501';
 end if;
 return query select s.* from public.suppliers s order by s.legal_name,s.id
 limit 200 offset greatest(0,page_offset);
end $$;
revoke all on function public.list_supplier_catalog(integer) from public,anon;
grant execute on function public.list_supplier_catalog(integer) to authenticated;

-- Legacy workspace saves may reference existing suppliers. Creation uses save_supplier.
alter function public.save_buyer_workspace(bigint,jsonb,uuid[],uuid[],text[]) rename to save_buyer_workspace_catalog_checked;
revoke all on function public.save_buyer_workspace_catalog_checked(bigint,jsonb,uuid[],uuid[],text[]) from public,anon,authenticated;
create function public.save_buyer_workspace(expected_revision bigint,payload jsonb,
 archive_requests uuid[] default '{}',archive_batches uuid[] default '{}',deactivate_sellers text[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Perfil sem permissão para Compras' using errcode='42501';
 end if;
 if exists(select 1 from jsonb_array_elements_text(payload->'suppliers') as supplied(name)
  where nullif(btrim(supplied.name),'') is not null and not exists (
   select 1 from public.suppliers s where s.legal_name=supplied.name
  )) then raise exception 'Cadastre o fornecedor e seu CNPJ no catálogo de Fornecedores antes de usar nas solicitações'; end if;
 return public.save_buyer_workspace_catalog_checked(expected_revision,payload,archive_requests,archive_batches,deactivate_sellers);
end $$;
revoke all on function public.save_buyer_workspace(bigint,jsonb,uuid[],uuid[],text[]) from public,anon;
grant execute on function public.save_buyer_workspace(bigint,jsonb,uuid[],uuid[],text[]) to authenticated;
