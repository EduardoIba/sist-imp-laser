begin;
do $$
declare
 buyer uuid:=gen_random_uuid();
 master uuid:=gen_random_uuid();
 seller uuid:=gen_random_uuid();
 inspector uuid:=gen_random_uuid();
 company uuid;
 vendor uuid;
 other uuid;
 legacy uuid;
 submission uuid;
 item uuid;
 lot uuid;
begin
 insert into auth.users(id,email) select id,id||'@example.invalid' from unnest(array[buyer,master,seller,inspector]) id;
 insert into public.user_profiles(id,full_name,role) values
 (buyer,'Comprador teste','comprador'),(master,'Master teste','administrador'),
 (seller,'Vendedor teste','vendedor'),(inspector,'Conferente teste','conferente');
 insert into public.companies(legal_name,cnpj,created_by)
 values('Empresa teste catálogo','11222333000343',master) returning id into company;
 insert into public.company_memberships(user_id,company_id,granted_by) values
 (buyer,company,master),(seller,company,master);
 insert into public.salespeople(name,user_id) values('Vendedor catálogo '||seller,seller);
 insert into public.suppliers(legal_name) values('Legado sem CNPJ '||seller) returning id into legacy;

 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 vendor:=public.save_supplier(null,'Fornecedor catálogo '||seller,'12.abc.345/01de-35','11999999999',
  'teste@example.invalid','Contato','Observação teste');
 perform public.save_supplier(legacy,'Legado renomeado',null,null,null,null,null);
 if not exists(select 1 from public.list_supplier_catalog(0) where id=vendor and cnpj='12ABC34501DE35'
  and commercial_notes='Observação teste') then raise exception 'Cadastro alfanumérico ou campos não persistiram'; end if;
 begin
  perform public.save_supplier(null,'CNPJ errado','12ABC34501DE36',null,null,null,null);
  raise exception 'CNPJ inválido aceito' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm<>'Informe um CNPJ válido' then raise; end if;
 end;
 begin
  perform public.save_supplier(null,'CNPJ duplicado','12ABC34501DE35',null,null,null,null);
  raise exception 'CNPJ duplicado aceito' using errcode='XX000';
 exception when unique_violation then null;
 end;
 other:=public.save_supplier(null,'Fornecedor numérico '||seller,'11.222.333/0001-81',null,null,null,null);

 perform set_config('request.jwt.claim.sub',inspector::text,true);
 begin
  perform public.set_supplier_active(vendor,false);
  raise exception 'Conferência administrou fornecedores' using errcode='XX000';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 begin
  perform public.list_supplier_catalog(0);
  raise exception 'Vendas leu catálogo administrativo' using errcode='XX000';
 exception when insufficient_privilege then null;
 end;
 if has_column_privilege('authenticated','public.suppliers','commercial_notes','select') then
  raise exception 'Observações comerciais expostas aos perfis operacionais'; end if;
 if not exists(select 1 from public.list_seller_suppliers(company) where id=vendor) then
  raise exception 'Fornecedor ativo não aparece em Vendas'; end if;
 submission:=public.save_seller_submission(company,null,'Cliente catálogo',jsonb_build_array(
  jsonb_build_object('description','Item fictício','quantity',2,'unitPrice',10,'suggestedSupplierId',vendor)));
 select (d->>'id')::uuid into strict item from public.seller_request_details(company) d
 where d->>'submission_id'=submission::text;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 lot:=public.classify_seller_request(item,other);
 begin
  perform public.set_supplier_active(other,false);
  raise exception 'Inativação permitida com lote aberto' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm not like 'Fornecedor tem lote aberto%' then raise; end if;
 end;
 perform public.set_supplier_active(vendor,false);
 if not exists(select 1 from public.seller_request_details(company) d where d->>'id'=item::text
  and d->>'supplier_id'=other::text and d->>'suggested_supplier_id'=vendor::text
  and d->>'batch_id'=lot::text and d->>'suggested_supplier_name' is not null) then
  raise exception 'Histórico perdeu o fornecedor efetivo ou sugerido';
 end if;
 begin
  perform public.classify_seller_request(item,vendor);
  raise exception 'Classificação permitiu fornecedor inativo' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm<>'Fornecedor invalido' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 if exists(select 1 from public.list_seller_suppliers(company) where id=vendor) then
  raise exception 'Fornecedor inativo aparece em Vendas'; end if;
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform public.set_supplier_active(vendor,true);
 if not exists(select 1 from public.audit_logs where entity_type='suppliers' and entity_id=vendor
  and user_id=buyer and new_data->>'is_active'='false') then
  raise exception 'Inativação sem auditoria';
 end if;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 if not exists(select 1 from public.list_seller_suppliers(company) where id=vendor) then
  raise exception 'Reativação não restaurou seletor de Vendas'; end if;
end $$;
rollback;
select 'supplier_catalog_ok' as result;
