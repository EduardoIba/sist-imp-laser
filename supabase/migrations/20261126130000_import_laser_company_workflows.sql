alter table public.purchase_batches
 alter column confirmed_at drop not null,
 alter column confirmed_at drop default,
 alter column confirmed_by drop not null,
 add column created_by uuid references public.user_profiles;

alter table public.companies drop constraint if exists companies_cnpj_check;
alter table public.companies add constraint companies_cnpj_valid_check check(public.is_valid_cnpj(cnpj));

update public.purchase_batches
 set closed_at=coalesce(closed_at,confirmed_at),closed_by=coalesce(closed_by,confirmed_by),
     created_by=coalesce(created_by,confirmed_by)
 where status in ('confirmed','archived');

create or replace function public.has_company_access(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.user_profiles p where p.id=auth.uid() and p.is_active and (
  (p.role='administrador' and (target is null or exists(select 1 from public.companies c where c.id=target and c.is_active)))
  or (target is not null and exists(select 1 from public.company_memberships m join public.companies c on c.id=m.company_id
   where m.user_id=p.id and m.company_id=target and c.is_active))))
$$;

create function public.create_or_update_seller_request(target_company uuid,request_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 role_name text := public.current_profile_role();
 request_key uuid := nullif(request_data->>'id','')::uuid;
 supplier_key uuid := nullif(request_data->>'supplierId','')::uuid;
 customer_key uuid := nullif(request_data->>'customerId','')::uuid;
 salesperson_key uuid;
 batch_key uuid;
 item_rank integer;
 seller_name text;
begin
 if role_name not in ('vendedor','administrador') or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para esta empresa' using errcode='42501';
 end if;
 if role_name='vendedor' then
  select id,name into salesperson_key,seller_name from public.salespeople
   where user_id=auth.uid() and is_active;
  if salesperson_key is null then raise exception 'Sua conta ainda nao esta vinculada a um vendedor'; end if;
 else
  salesperson_key := nullif(request_data->>'salespersonId','')::uuid;
  select name into seller_name from public.salespeople where id=salesperson_key and is_active;
 end if;
 if customer_key is null and nullif(btrim(request_data->>'customerName'),'') is not null then
  insert into public.customers(company_id,name) values(target_company,btrim(request_data->>'customerName')) returning id into customer_key;
 end if;
 if customer_key is null or not exists(select 1 from public.customers where id=customer_key and (company_id=target_company or company_id is null)) then
  raise exception 'Informe um cliente valido para a empresa';
 end if;
 if supplier_key is not null and not exists(select 1 from public.suppliers where id=supplier_key and is_active) then
  raise exception 'Fornecedor invalido';
 end if;
 if nullif(btrim(request_data->>'description'),'') is null or coalesce((request_data->>'quantity')::numeric,0)<=0 then
  raise exception 'Informe produto e quantidade valida';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(target_company::text||':'||coalesce(supplier_key::text,'sem-fornecedor'),674901));
 if request_key is not null then
  if role_name='vendedor' and not exists(select 1 from public.purchase_requests where id=request_key and created_by=auth.uid()) then
   raise exception 'Solicitacao nao encontrada' using errcode='42501';
  end if;
  if role_name='vendedor' and supplier_key is not null and exists(
   select 1 from public.purchase_requests where id=request_key and supplier_id is null) then
   raise exception 'Solicitacao sem fornecedor deve ser classificada por Compras';
  end if;
  if exists(select 1 from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
    where r.id=request_key and (r.company_id<>target_company or b.status<>'open')) then
   raise exception 'Lote fechado: solicitacao imutavel';
  end if;
 end if;
 if supplier_key is not null then
  select id into batch_key from public.purchase_batches
   where company_id=target_company and supplier_id=supplier_key and status='open' for update;
  if batch_key is null then
   insert into public.purchase_batches(company_id,supplier_id,original_message,status,created_by)
   values(target_company,supplier_key,'Solicitacoes de vendedores','open',auth.uid()) returning id into batch_key;
  end if;
 end if;
 select coalesce(max(r.item_position),0)+1 into item_rank from public.purchase_requests r
  where r.company_id=target_company and r.batch_id is not distinct from batch_key and r.id is distinct from request_key;
 if request_key is null then
  insert into public.purchase_requests(company_id,batch_id,supplier_id,customer_id,salesperson_id,product_id,
   original_product_description,requested_quantity,customer_position,item_position,created_by,buyer_data)
  values(target_company,batch_key,supplier_key,customer_key,salesperson_key,
   nullif(request_data->>'productId','')::uuid, btrim(request_data->>'description'),
   (request_data->>'quantity')::numeric,1,item_rank,auth.uid(),coalesce(request_data,'{}')) returning id into request_key;
 else
  perform set_config('app.lot_request_action','seller_update',true);
  update public.purchase_requests set batch_id=batch_key,supplier_id=supplier_key,customer_id=customer_key,
   salesperson_id=salesperson_key,product_id=nullif(request_data->>'productId','')::uuid,
   original_product_description=btrim(request_data->>'description'),requested_quantity=(request_data->>'quantity')::numeric,
   customer_position=1,item_position=item_rank,
   buyer_data=coalesce(request_data,'{}'),updated_at=now()
  where id=request_key and company_id=target_company and status='open';
  if not found then raise exception 'Solicitacao indisponivel para edicao'; end if;
 end if;
 return request_key;
end $$;

create function public.cancel_seller_request(target uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_profile_role() not in ('vendedor','comprador','administrador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 perform set_config('app.lot_request_action','request_cancel',true);
 update public.purchase_requests r set status='cancelled',updated_at=now()
 where r.id=target and r.status='open'
 and (public.current_profile_role() in ('comprador','administrador') or r.created_by=auth.uid())
 and (r.batch_id is null or exists(select 1 from public.purchase_batches b where b.id=r.batch_id and b.status='open'));
 if not found then raise exception 'Solicitacao indisponivel para cancelamento'; end if;
end $$;

create function public.classify_seller_request(target uuid,target_supplier uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare request_row public.purchase_requests; batch_key uuid; item_rank integer;
begin
 if public.current_profile_role() not in ('comprador','administrador') then
  raise exception 'Somente Compras pode classificar solicitacoes' using errcode='42501';
 end if;
 select * into strict request_row from public.purchase_requests where id=target and batch_id is null and supplier_id is null and status='open' for update;
 if not public.has_company_access(request_row.company_id) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if not exists(select 1 from public.suppliers where id=target_supplier and is_active) then raise exception 'Fornecedor invalido'; end if;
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

create function public.close_purchase_lot(target uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_profile_role() not in ('comprador','administrador') then
  raise exception 'Somente Compras pode fechar lotes' using errcode='42501';
 end if;
 update public.purchase_batches set status='confirmed',confirmed_at=now(),confirmed_by=auth.uid(),
  closed_at=now(),closed_by=auth.uid(),updated_at=now()
 where id=target and status='open' and public.has_company_access(company_id);
 if not found then raise exception 'Lote indisponivel ou empresa sem permissao'; end if;
end $$;

create function public.seller_request_list(target_company uuid)
returns table(id uuid,company_id uuid,batch_id uuid,supplier_id uuid,supplier_name text,customer_id uuid,customer_name text,salesperson_id uuid,
 description text,quantity numeric,created_at timestamptz,status text,batch_status text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_profile_role() not in ('vendedor','comprador','administrador') or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para esta empresa' using errcode='42501';
 end if;
 return query select r.id,r.company_id,r.batch_id,r.supplier_id,coalesce(s.trade_name,s.legal_name),r.customer_id,c.name,r.salesperson_id,
  r.original_product_description,r.requested_quantity,r.created_at,r.status,b.status
 from public.purchase_requests r left join public.purchase_batches b on b.id=r.batch_id
 left join public.suppliers s on s.id=r.supplier_id join public.customers c on c.id=r.customer_id
 where r.company_id=target_company and r.status in ('open','cancelled')
 and (public.current_profile_role()<>'vendedor' or r.created_by=auth.uid())
 order by coalesce(b.batch_sequence,9223372036854775807),r.created_at,r.id;
end $$;

create function public.list_seller_accounts()
returns table(user_id uuid,full_name text,salesperson_id uuid,salesperson_name text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_profile_role() is distinct from 'administrador' then raise exception 'Perfil sem permissao' using errcode='42501'; end if;
 return query select p.id,p.full_name,s.id,s.name from public.user_profiles p
  left join public.salespeople s on s.user_id=p.id where p.role='vendedor' and p.is_active order by p.full_name,p.id;
end $$;

create function public.link_seller_account(target_user uuid,target_salesperson uuid)
returns void language plpgsql security definer set search_path='' as $$
declare old_person uuid;
begin
 if public.current_profile_role() is distinct from 'administrador' then raise exception 'Perfil sem permissao' using errcode='42501'; end if;
 if not exists(select 1 from public.user_profiles where id=target_user and role='vendedor' and is_active) then raise exception 'Perfil vendedor ativo nao encontrado'; end if;
 if not exists(select 1 from public.salespeople where id=target_salesperson and is_active) then raise exception 'Cadastro de vendedor ativo nao encontrado'; end if;
 if exists(select 1 from public.salespeople where id=target_salesperson and user_id is not null and user_id<>target_user) then raise exception 'Cadastro ja vinculado a outra conta'; end if;
 select id into old_person from public.salespeople where user_id=target_user;
 update public.salespeople set user_id=null,updated_at=now() where user_id=target_user;
 update public.salespeople set user_id=target_user,updated_at=now() where id=target_salesperson;
 insert into public.audit_logs(user_id,entity_type,entity_id,action,previous_data,new_data,reason)
 values(auth.uid(),'salespeople',target_salesperson,'LINK_USER',jsonb_build_object('salesperson_id',old_person),
  jsonb_build_object('user_id',target_user,'salesperson_id',target_salesperson),'Vinculo de conta de vendedor por administrador');
end $$;

create function public.import_invoice_xml(source text,target_company uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 doc xml; header record; line record; supplier_key uuid; invoice_key uuid; key_text text; digit integer;
begin
 if public.current_profile_role() not in ('conferente','administrador') or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para esta empresa' using errcode='42501';
 end if;
 if octet_length(source)>10485760 or source ~* '<![[:space:]]*(doctype|entity)' then raise exception 'XML acima do limite ou com declaracao de entidade'; end if;
 doc:=xmlparse(document source);
 select * into strict header from xmltable(xmlnamespaces('http://www.portalfiscal.inf.br/nfe' as n),
  '/n:nfeProc/n:NFe/n:infNFe | /n:NFe/n:infNFe' passing doc columns
  id text path '@Id',number text path 'n:ide/n:nNF',series text path 'n:ide/n:serie',issuer text path 'n:emit/n:CNPJ',
  recipient text path 'n:dest/n:CNPJ',issued text path 'n:ide/n:dhEmi');
 if header.id is null or header.id !~ '^NFe[0-9]{44}$' then raise exception 'Chave de acesso invalida'; end if;
 key_text:=substring(header.id from 4);
 select (11-sum(substring(key_text from n for 1)::integer*(2+(43-n)%8))%11)::integer into digit from generate_series(1,43) n;
 if digit>=10 then digit:=0; end if;
 if right(key_text,1)::integer<>digit then raise exception 'Digito verificador da chave invalido'; end if;
 if substring(key_text from 7 for 14) is distinct from header.issuer then raise exception 'CNPJ do emitente diverge da chave'; end if;
 if header.recipient is distinct from (select c.cnpj from public.companies c where c.id=target_company and c.is_active) then
  raise exception 'CNPJ destinatario da NF-e diverge da empresa selecionada';
 end if;
 if nullif(header.number,'') is null or nullif(header.series,'') is null then raise exception 'Numero ou serie ausente'; end if;
 select id into strict supplier_key from public.suppliers where cnpj=header.issuer and is_active;
 select id into invoice_key from public.invoices where access_key=key_text;
 if invoice_key is not null then
  if (select company_id from public.invoices where id=invoice_key) is distinct from target_company then raise exception 'Chave ja cadastrada em outra empresa'; end if;
  return invoice_key;
 end if;
 insert into public.invoices(access_key,invoice_number,series,supplier_id,issuer_cnpj,recipient_cnpj,issued_at,
  xml_storage_path,xml_import_method,validation_status,company_id)
 values(key_text,header.number,header.series,supplier_key,header.issuer,header.recipient,header.issued::timestamptz,
  key_text||'.xml','upload','validated',target_company) returning id into invoice_key;
 for line in select * from xmltable(xmlnamespaces('http://www.portalfiscal.inf.br/nfe' as n),
  '/n:nfeProc/n:NFe/n:infNFe/n:det | /n:NFe/n:infNFe/n:det' passing doc columns
  item integer path '@nItem',code text path 'n:prod/n:cProd',description text path 'n:prod/n:xProd',gtin text path 'n:prod/n:cEAN',
  unit text path 'n:prod/n:uCom',quantity numeric path 'n:prod/n:qCom',price numeric path 'n:prod/n:vUnCom',amount numeric path 'n:prod/n:vProd')
 loop
  insert into public.invoice_items(invoice_id,item_number,supplier_product_code,description,gtin,unit,invoiced_quantity,unit_price,total_amount,product_id,matching_status)
  select invoice_key,line.item,line.code,line.description,line.gtin,line.unit,line.quantity,line.price,line.amount,p.id,
   case when p.id is null then 'unmatched' else 'matched' end from (select 1) seed left join lateral (
    select pr.id from public.product_equivalences e join public.products pr on pr.id=e.product_id
    where e.supplier_id=supplier_key and e.supplier_product_code=line.code and e.source_unit=line.unit
     and e.validation_status='validated' and e.conversion_factor=1 and pr.is_active
     and upper(btrim(pr.unit))=upper(btrim(line.unit)) and (e.gtin is null or e.gtin=line.gtin)) p on true;
 end loop;
 if not found then raise exception 'NF-e sem itens'; end if;
 insert into public.invoice_xml_sources(invoice_id,source) values(invoice_key,source);
 return invoice_key;
end $$;

create or replace function public.receiving_pending_requests(target_company uuid)
returns table (request_id uuid,supplier_id uuid,supplier_name text,customer_name text,product_id uuid,product_name text,
 batch_sequence bigint,customer_position integer,item_position integer,pending_quantity numeric,confirmed_at timestamptz,
 created_at timestamptz,requested_quantity numeric,allocated_quantity numeric,salesperson_name text,company_id uuid)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_profile_role() not in ('conferente','comprador','administrador') or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para esta empresa' using errcode='42501';
 end if;
 return query select r.id,r.supplier_id,coalesce(s.trade_name,s.legal_name),c.name,r.product_id,
  coalesce(p.name,r.original_product_description),b.batch_sequence,r.customer_position,r.item_position,
  r.pending_quantity,b.confirmed_at,r.created_at,r.requested_quantity,r.allocated_quantity,sp.name,r.company_id
 from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
 join public.customers c on c.id=r.customer_id left join public.suppliers s on s.id=r.supplier_id
 left join public.products p on p.id=r.product_id left join public.salespeople sp on sp.id=r.salesperson_id
 where r.company_id=target_company and r.status='open' and b.status='confirmed' and r.pending_quantity>0
 order by b.batch_sequence,r.created_at,r.id;
end $$;

revoke all on function public.create_or_update_seller_request(uuid,jsonb),public.cancel_seller_request(uuid),
 public.classify_seller_request(uuid,uuid),public.close_purchase_lot(uuid),public.seller_request_list(uuid),
 public.list_seller_accounts(),public.link_seller_account(uuid,uuid),
 public.import_invoice_xml(text,uuid),public.receiving_pending_requests(uuid) from public,anon;
grant execute on function public.create_or_update_seller_request(uuid,jsonb),public.cancel_seller_request(uuid),
 public.classify_seller_request(uuid,uuid),public.close_purchase_lot(uuid),public.seller_request_list(uuid),
 public.list_seller_accounts(),public.link_seller_account(uuid,uuid),
 public.import_invoice_xml(text,uuid),public.receiving_pending_requests(uuid) to authenticated;

create function public.receiving_pending_requests()
returns table (request_id uuid,supplier_id uuid,supplier_name text,customer_name text,product_id uuid,product_name text,
 batch_sequence bigint,customer_position integer,item_position integer,pending_quantity numeric,confirmed_at timestamptz,
 created_at timestamptz,requested_quantity numeric,allocated_quantity numeric,salesperson_name text,company_id uuid)
language plpgsql stable security definer set search_path='' as $$
declare target_company uuid; membership_count integer;
begin
 if public.current_profile_role() not in ('conferente','administrador') then raise exception 'Perfil sem permissao' using errcode='42501'; end if;
 select count(*) into membership_count from public.company_memberships m
  join public.companies c on c.id=m.company_id and c.is_active where m.user_id=auth.uid();
 if membership_count>1 then raise exception 'Selecione a empresa para consultar pendencias' using errcode='42501'; end if;
 if membership_count=1 then
  select m.company_id into target_company from public.company_memberships m where m.user_id=auth.uid() and m.is_default;
  if target_company is null then select m.company_id into target_company from public.company_memberships m where m.user_id=auth.uid() limit 1; end if;
  return query select * from public.receiving_pending_requests(target_company); return;
 end if;
 if public.current_profile_role()<>'administrador' then
  return query select r.id,r.supplier_id,coalesce(s.trade_name,s.legal_name),c.name,r.product_id,
   coalesce(p.name,r.original_product_description),b.batch_sequence,r.customer_position,r.item_position,
   r.pending_quantity,b.confirmed_at,r.created_at,r.requested_quantity,r.allocated_quantity,sp.name,r.company_id
  from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
   join public.customers c on c.id=r.customer_id left join public.suppliers s on s.id=r.supplier_id
   left join public.products p on p.id=r.product_id left join public.salespeople sp on sp.id=r.salesperson_id
  where r.company_id is null and r.status='open' and b.status='confirmed' and r.pending_quantity>0
  order by b.batch_sequence,r.created_at,r.id;
 end if;
end $$;
revoke all on function public.receiving_pending_requests() from public,anon;
grant execute on function public.receiving_pending_requests() to authenticated;

revoke all on function public.import_invoice_xml(text) from authenticated;



create or replace function public.finalize_inspection(target uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare
 inspection public.receiving_inspections;
 invoice public.invoices;
 item record;
 demand record;
 available numeric;
 amount numeric;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador') then
  raise exception 'Perfil sem permissÃ£o' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(674901);
 select * into strict inspection from public.receiving_inspections where id=target for update;
 if inspection.inspector_id<>auth.uid() and public.current_profile_role()<>'administrador' then
  raise exception 'ConferÃªncia atribuÃ­da a outro usuÃ¡rio' using errcode='42501';
 end if;
 if inspection.status='completed' then return target; end if;
 select * into strict invoice from public.invoices where id=inspection.invoice_id for update;
 if not public.has_company_access(invoice.company_id) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if invoice.company_id is null and public.current_profile_role()<>'administrador' then raise exception 'Nota sem empresa exige revisao administrativa'; end if;
 if invoice.company_id is not null and invoice.recipient_cnpj is distinct from (select c.cnpj from public.companies c where c.id=invoice.company_id and c.is_active) then raise exception 'CNPJ destinatario diverge da empresa recebedora'; end if;
 if invoice.validation_status<>'validated' then raise exception 'NF-e aguardando validaÃ§Ã£o'; end if;
 if not exists(select 1 from public.invoice_items where invoice_id=invoice.id) or exists(
  select 1 from public.invoice_items x where x.invoice_id=invoice.id and not exists(
   select 1 from public.inspection_items y where y.inspection_id=target and y.invoice_item_id=x.id
  )
 ) then raise exception 'Confirme todos os itens da NF-e'; end if;
 for item in
  select i.*, x.product_id as expected_product_id, x.invoiced_quantity as original_quantity
  from public.inspection_items i join public.invoice_items x on x.id=i.invoice_item_id
  where i.inspection_id=target order by x.item_number
 loop
  insert into public.occurrences(invoice_id,inspection_id,invoice_item_id,occurrence_type,expected_product_id,received_product_id,
   expected_quantity,received_quantity,description,created_by)
  select invoice.id,target,item.invoice_item_id,issue.kind,item.expected_product_id,item.product_id,
   item.original_quantity,item.received_quantity,issue.description,auth.uid()
  from (values
   ('shortage','Falta fÃ­sica',item.received_quantity<item.original_quantity),
   ('excess','Excedente fÃ­sico',item.received_quantity>item.original_quantity),
   ('unknown_product','Produto desconhecido',item.matching_status='unmatched'),
   ('substitution',coalesce(item.notes,'SubstituiÃ§Ã£o'),item.matching_status='substitution')
  ) issue(kind,description,applies) where issue.applies;
  -- ConferÃªncia usa a unidade original do XML. SÃ³ distribui na mesma unidade do catÃ¡logo.
  if item.product_id is null or not exists(
   select 1 from public.products p join public.invoice_items x on x.id=item.invoice_item_id
   where p.id=item.product_id and p.is_active and coalesce(p.package_quantity,1)=1 and upper(btrim(p.unit))=upper(btrim(x.unit))
  ) then
   if item.product_id is not null then
    insert into public.occurrences(invoice_id,inspection_id,invoice_item_id,occurrence_type,received_product_id,description,created_by)
    values(invoice.id,target,item.invoice_item_id,'packaging',item.product_id,'Unidade ou embalagem sem equivalÃªncia segura para distribuiÃ§Ã£o automÃ¡tica',auth.uid());
   end if;
   continue;
  end if;
  available := item.received_quantity;
  for demand in
   select r.id,r.customer_id,r.pending_quantity from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
   where r.status='open' and b.status='confirmed' and r.company_id is not distinct from invoice.company_id
    and r.product_id=item.product_id and r.supplier_id=invoice.supplier_id and r.pending_quantity>0
   order by b.batch_sequence,r.created_at,r.id for update of r
  loop
   exit when available<=0;
   amount := least(available,demand.pending_quantity);
   insert into public.allocations(inspection_id,inspection_item_id,invoice_item_id,purchase_request_id,customer_id,product_id,allocated_quantity,created_by)
   values(target,item.id,item.invoice_item_id,demand.id,demand.customer_id,item.product_id,amount,auth.uid());
   update public.purchase_requests set allocated_quantity=allocated_quantity+amount,updated_at=now() where id=demand.id;
   available := available-amount;
  end loop;
 end loop;
 update public.receiving_inspections set status='completed',completed_at=now(),updated_at=now() where id=target;
 update public.invoices set status='received',updated_at=now() where id=invoice.id;
 return target;
end $$;

revoke all on function public.finalize_inspection(uuid) from public,anon;
grant execute on function public.finalize_inspection(uuid) to authenticated;

create function public.guard_closed_lot_request()
returns trigger language plpgsql security definer set search_path='' as $$
declare lot_status text; action_name text;
begin
 action_name:=coalesce(current_setting('app.lot_request_action',true),'');
 if tg_op='DELETE' then
  if old.company_id is not null then raise exception 'Solicitacao de empresa preservada por auditoria; cancele pelo fluxo'; end if;
  return old;
 end if;
 if old.company_id is not null then
  if (to_jsonb(new)-'allocated_quantity'-'updated_at') is not distinct from (to_jsonb(old)-'allocated_quantity'-'updated_at') then return new; end if;
  if action_name='seller_update' and old.created_by=auth.uid() and old.status='open' then
   if old.batch_id is null then lot_status:='open'; else select status into lot_status from public.purchase_batches where id=old.batch_id; end if;
   if lot_status='open' then return new; end if;
  end if;
  if action_name='classify' and old.status='open' and old.batch_id is null and old.supplier_id is null
   and new.batch_id is not null and new.supplier_id is not null
   and (to_jsonb(new)-'batch_id'-'supplier_id'-'customer_position'-'item_position'-'updated_at')
    is not distinct from (to_jsonb(old)-'batch_id'-'supplier_id'-'customer_position'-'item_position'-'updated_at') then return new; end if;
  if action_name='request_cancel' and old.status='open' and new.status='cancelled'
   and (public.current_profile_role() in ('comprador','administrador') or old.created_by=auth.uid()) then
   if old.batch_id is null then lot_status:='open'; else select status into lot_status from public.purchase_batches where id=old.batch_id; end if;
   if lot_status='open' then return new; end if;
  end if;
  raise exception 'Solicitacao de empresa exige operacao autorizada';
 end if;
 return new;
end $$;
revoke all on function public.guard_closed_lot_request() from public,anon,authenticated;
create trigger guard_closed_lot_request before update or delete on public.purchase_requests
 for each row execute function public.guard_closed_lot_request();

drop policy if exists purchase_batches_read_company on public.purchase_batches;
create policy purchase_batches_read_company on public.purchase_batches for select to authenticated
 using((company_id is null and public.current_profile_role() in ('comprador','administrador')) or (public.has_company_access(company_id) and (
  public.current_profile_role() in ('comprador','administrador') or
  (public.current_profile_role()='conferente' and status in ('confirmed','archived')))));
drop policy if exists purchase_requests_read_company on public.purchase_requests;
create policy purchase_requests_read_company on public.purchase_requests for select to authenticated
 using((company_id is null and public.current_profile_role() in ('comprador','administrador')) or (public.has_company_access(company_id) and (
  public.current_profile_role() in ('comprador','administrador') or
  (public.current_profile_role()='vendedor' and created_by=auth.uid()) or
  (public.current_profile_role()='conferente' and batch_id is not null and exists(
   select 1 from public.purchase_batches b where b.id=batch_id and b.status in ('confirmed','archived'))))));
drop policy if exists invoices_read_company on public.invoices;
create policy invoices_read_company on public.invoices for select to authenticated
 using((company_id is null and public.current_profile_role() in ('conferente','administrador')) or
  (public.has_company_access(company_id) and public.current_profile_role() in ('conferente','comprador','administrador')));
drop policy if exists invoice_items_read_company on public.invoice_items;
create policy invoice_items_read_company on public.invoice_items for select to authenticated
 using(exists(select 1 from public.invoices i where i.id=invoice_id and
  ((i.company_id is null and public.current_profile_role() in ('conferente','administrador')) or
   (public.has_company_access(i.company_id) and public.current_profile_role() in ('conferente','comprador','administrador')))));
drop policy if exists inspections_read_company on public.receiving_inspections;
create policy inspections_read_company on public.receiving_inspections for select to authenticated
 using(exists(select 1 from public.invoices i where i.id=invoice_id and
  ((i.company_id is null and public.current_profile_role() in ('conferente','administrador')) or
   (public.has_company_access(i.company_id) and public.current_profile_role() in ('conferente','comprador','administrador')))));
drop policy if exists inspection_items_read_company on public.inspection_items;
create policy inspection_items_read_company on public.inspection_items for select to authenticated
 using(exists(select 1 from public.invoices i where i.id=invoice_id and
  ((i.company_id is null and public.current_profile_role() in ('conferente','administrador')) or
   (public.has_company_access(i.company_id) and public.current_profile_role() in ('conferente','comprador','administrador')))));
drop policy if exists allocations_read_company on public.allocations;
create policy allocations_read_company on public.allocations for select to authenticated
 using(exists(select 1 from public.invoice_items ii join public.invoices i on i.id=ii.invoice_id
  where ii.id=invoice_item_id and
  ((i.company_id is null and public.current_profile_role() in ('conferente','administrador')) or
   (public.has_company_access(i.company_id) and public.current_profile_role() in ('conferente','comprador','administrador')))));
drop policy if exists occurrences_read_company on public.occurrences;
create policy occurrences_read_company on public.occurrences for select to authenticated
 using(exists(select 1 from public.invoices i where i.id=invoice_id and
  ((i.company_id is null and public.current_profile_role() in ('conferente','comprador','administrador')) or
   (public.has_company_access(i.company_id) and public.current_profile_role() in ('conferente','comprador','administrador')))));
drop policy if exists purchase_entries_read_company on public.purchase_entries;
create policy purchase_entries_read_company on public.purchase_entries for select to authenticated
 using(exists(select 1 from public.purchase_requests r where r.id=purchase_request_id and
  ((r.company_id is null and public.current_profile_role() in ('comprador','administrador')) or
   (public.has_company_access(r.company_id) and public.current_profile_role() in ('comprador','administrador')))));
drop policy if exists customers_read_company on public.customers;
create policy customers_read_company on public.customers for select to authenticated
 using((company_id is null and public.current_profile_role() in ('comprador','conferente','administrador'))
  or (public.current_profile_role() in ('comprador','administrador') and public.has_company_access(company_id))
  or exists(select 1 from public.purchase_requests r where r.customer_id=id and r.created_by=auth.uid()
   and public.current_profile_role()='vendedor' and public.has_company_access(r.company_id)));

create or replace function public.get_invoice_xml(note_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare company_key uuid;
begin
 if public.current_profile_role() not in ('conferente','administrador') then raise exception 'Perfil sem permissao' using errcode='42501'; end if;
 select company_id into strict company_key from public.invoices where id=note_id;
 if not public.has_company_access(company_key) and not (company_key is null and public.current_profile_role()='conferente') then
  raise exception 'Empresa sem permissao' using errcode='42501';
 end if;
 return (select source from public.invoice_xml_sources where invoice_id=note_id);
end $$;

create or replace function public.resolve_occurrence(target uuid,justification text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.current_profile_role() not in ('comprador','administrador') then raise exception 'Somente Compras pode resolver ocorrencias' using errcode='42501'; end if;
 if nullif(btrim(justification),'') is null then raise exception 'Informe a resolucao'; end if;
 update public.occurrences o set status='resolved',resolution_notes=btrim(justification),resolved_at=now(),resolved_by=auth.uid()
 where o.id=target and o.status='open' and exists(select 1 from public.invoices i where i.id=o.invoice_id
  and (public.has_company_access(i.company_id) or (i.company_id is null and public.current_profile_role()='comprador')));
 if not found then raise exception 'Ocorrencia indisponivel ou empresa sem permissao'; end if;
end $$;

revoke all on function public.get_invoice_xml(uuid),public.resolve_occurrence(uuid,text) from public,anon;
grant execute on function public.get_invoice_xml(uuid),public.resolve_occurrence(uuid,text) to authenticated;

drop policy if exists insert_invoice_xml on storage.objects;
drop policy if exists read_invoice_xml on storage.objects;
create policy read_invoice_xml on storage.objects for select to authenticated
 using(bucket_id='nfe-xml' and public.current_profile_role() in ('conferente','administrador')
  and exists(select 1 from public.invoices i where i.access_key=split_part(name,'.',1)
   and (public.has_company_access(i.company_id) or
    (i.company_id is null and public.current_profile_role() in ('conferente','administrador')))));

create or replace function public.load_buyer_workspace() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if public.current_profile_role() not in ('comprador','administrador') then
  raise exception 'Perfil sem permissao para Compras' using errcode='42501';
 end if;
 return (select jsonb_build_object('revision',w.revision,'data',w.settings || jsonb_build_object(
  'imports',coalesce((select jsonb_agg(b.buyer_data || jsonb_build_object('sequence',b.batch_sequence) order by b.batch_sequence desc)
   from public.purchase_batches b where b.status='confirmed' and b.company_id is null),'[]'),
  'requests',coalesce((select jsonb_agg(r.buyer_data || jsonb_build_object('allocatedQty',r.allocated_quantity,'pendingQty',r.pending_quantity)
   order by b.batch_sequence desc,r.customer_position,r.item_position)
   from public.purchase_requests r join public.purchase_batches b on b.id=r.batch_id
   where r.status<>'archived' and b.status='confirmed' and r.company_id is null),'[]')
 )) from public.buyer_workspace w);
end $$;

create function public.guard_inspection_company()
returns trigger language plpgsql security definer set search_path='' as $$
declare company_key uuid;
begin
 select company_id into strict company_key from public.invoices where id=new.invoice_id;
 if public.current_profile_role() not in ('conferente','administrador') or not public.has_company_access(company_key) then
  raise exception 'Perfil sem permissao para esta conferencia' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function public.guard_inspection_company() from public,anon,authenticated;
create trigger guard_inspection_company before insert or update on public.receiving_inspections
 for each row execute function public.guard_inspection_company();
