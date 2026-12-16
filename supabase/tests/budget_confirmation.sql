begin;
do $$
declare
 buyer uuid:=gen_random_uuid();
 seller uuid:=gen_random_uuid();
 company uuid;
 supplier uuid;
 lot uuid;
 request uuid;
 budget uuid;
 saved uuid;
 again uuid;
 line_data jsonb:=jsonb_build_object(
  'supplierCode','226040072','description','Tinta Epson 504/544 Yellow',
  'quantity','336','unitPrice','2.78','lineTotal','934.42',
  'sourceKey','1:0:test','sourceText','Linha original de teste','extractionConfidence','low');
begin
 insert into auth.users(id,email) values(buyer,buyer||'@example.invalid'),(seller,seller||'@example.invalid');
 insert into public.user_profiles(id,full_name,role) values(buyer,'Compras teste','comprador'),(seller,'Vendas teste','vendedor');
 insert into public.companies(legal_name,cnpj,created_by)
 values('Empresa teste de confirmação','12345678000195',buyer) returning id into company;
 insert into public.company_memberships(user_id,company_id,granted_by) values(buyer,company,buyer),(seller,company,buyer);
 insert into public.salespeople(name,user_id) values('Vendedor teste '||seller,seller);
 insert into public.suppliers(legal_name) values('Fornecedor teste de confirmação '||seller) returning id into supplier;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 request:=public.create_or_update_seller_request(company,jsonb_build_object(
  'description','Tinta 544 Yellow','quantity',336,'customerName','Cliente teste'));
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 lot:=public.classify_seller_request(request,supplier);
 insert into public.supplier_budgets(company_id,supplier_id,batch_id,storage_path,original_filename,uploaded_by)
 values(company,supplier,lot,company||'/'||gen_random_uuid()||'.pdf','Teste.pdf',buyer) returning id into budget;

 begin
  perform public.confirm_supplier_budget_link(budget,request,line_data||'{"description":"   "}');
  raise exception 'Linha vazia aceita';
 exception when raise_exception then
  if sqlerrm<>'Informe a descrição do produto' then raise; end if;
 end;
 begin
  perform public.confirm_supplier_budget_link(budget,gen_random_uuid(),line_data);
  raise exception 'Vínculo fora do lote aceito';
 exception when raise_exception then
  if sqlerrm<>'Solicitação não pertence ao lote ativo do orçamento' then raise; end if;
 end;
 saved:=public.confirm_supplier_budget_link(budget,request,line_data);
 again:=public.confirm_supplier_budget_link(budget,request,line_data);
 if saved is distinct from again or (select count(*) from public.supplier_budget_items where budget_id=budget)<>1
  or not exists(select 1 from public.supplier_budget_items where id=saved and matched_request_id=request
   and description='Tinta Epson 504/544 Yellow' and supplier_code='226040072'
   and quantity=336 and unit_price=2.78 and line_total=934.42 and decision='accepted' and decided_by=buyer
   and source_text='Linha original de teste')
 then raise exception 'A confirmação não preservou os dados do PDF'; end if;
 if not exists(select 1 from public.audit_logs where entity_id=saved and entity_type='supplier_budget_items' and user_id=buyer)
 then raise exception 'A confirmação não gerou auditoria'; end if;
 if exists(select 1 from public.purchase_entries where purchase_request_id=request)
  or not exists(select 1 from public.purchase_requests where id=request and pending_quantity=336 and allocated_quantity=0)
 then raise exception 'A conferência do orçamento modificou a compra'; end if;
 insert into public.supplier_budget_items(budget_id,line_number,description,matched_request_id)
 values(budget,2,'la',request) returning id into saved;
 line_data:=line_data||'{"sourceKey":"1:1:test"}';
 again:=public.confirm_supplier_budget_link(budget,request,line_data,saved);
 if again is distinct from saved
  or not exists(select 1 from public.supplier_budget_items where id=saved and decision='accepted'
   and source_text='Linha original de teste' and confirmed_source_key='1:1:test')
  or not exists(select 1 from public.audit_logs where entity_id=saved and previous_data->>'description'='la')
  or public.confirm_supplier_budget_link(budget,request,line_data) is distinct from saved
 then raise exception 'Linha antiga não reaproveitada com auditoria'; end if;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 begin
  perform public.confirm_supplier_budget_link(budget,request,line_data);
  raise exception 'Vendas confirmou orçamento';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
select 'budget_confirmation_ok' as result;
