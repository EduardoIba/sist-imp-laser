begin;
do $$
declare
 actor uuid := gen_random_uuid();
 buyer_user uuid := gen_random_uuid();
 seller_user uuid := gen_random_uuid();
 inspector_user uuid := gen_random_uuid();
 company_a uuid;
 company_b uuid;
 unique_supplier uuid;
 supplier_key uuid;
 salesperson_key uuid;
 batch_a uuid;
 batch_next uuid;
 request_legacy uuid;
 request_a uuid;
 request_b uuid;
 request_unassigned uuid;
 request_next uuid;
 created timestamptz := '2026-01-02 03:04:05+00';
 original_created timestamptz;
 invoice_key uuid;
 budget_key uuid;
 budget_item_key uuid;
 allocated_before numeric;
 xml_template text := '<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe%KEY%"><ide><nNF>123</nNF><serie>1</serie><dhEmi>2026-11-19T08:00:00-03:00</dhEmi></ide><emit><CNPJ>98765432000199</CNPJ></emit><dest><CNPJ>12345678000195</CNPJ></dest><det nItem="1"><prod><cProd>EXT</cProd><xProd>Test item</xProd><cEAN>SEM GTIN</cEAN><uCom>UN</uCom><qCom>2</qCom><vUnCom>1.42</vUnCom><vProd>2.84</vProd></prod></det></infNFe></NFe>';
 key_good text := '35261198765432000199550010000001231111111110';
 key_mismatch text := '35261198765432000199550010000001232222222228';
begin
 insert into auth.users(id,email) values(actor,'company-lot-'||actor||'@example.invalid');
 insert into auth.users(id,email) values
  (buyer_user,'company-buyer-'||buyer_user||'@example.invalid'),
  (seller_user,'company-seller-'||seller_user||'@example.invalid'),
  (inspector_user,'company-inspector-'||inspector_user||'@example.invalid');
 insert into public.user_profiles(id,full_name,role) values
  (actor,'Company lot test','administrador'),(buyer_user,'Buyer test','comprador'),
  (seller_user,'Seller test','vendedor'),(inspector_user,'Inspector test','conferente');
 insert into public.companies(legal_name,cnpj,created_by)
 values('Company A test','12345678000195',actor) returning id into company_a;
 insert into public.companies(legal_name,cnpj,created_by)
 values('Company B test','12345678000276',actor) returning id into company_b;
 if not public.is_valid_cnpj('12345678000195') or public.is_valid_cnpj('12345678000199') then
  raise exception 'CNPJ checksum validation failed';
 end if;
 insert into public.company_memberships(user_id,company_id,is_default,granted_by) values
  (buyer_user,company_a,true,actor),(seller_user,company_a,true,actor),
  (inspector_user,company_a,true,actor),(inspector_user,company_b,false,actor);
 insert into public.suppliers(legal_name) values('Legacy lot supplier '||actor) returning id into unique_supplier;
 insert into public.purchase_batches(company_id,supplier_id,created_by,status)
 values(company_a,unique_supplier,actor,'open') returning id into batch_a;
 begin
  insert into public.purchase_batches(company_id,supplier_id,created_by,status)
  values(company_a,unique_supplier,actor,'open');
  raise exception 'Second open lot for same company/supplier was accepted';
 exception when unique_violation then null;
 end;
 insert into public.purchase_batches(company_id,supplier_id,created_by,status)
 values(company_b,unique_supplier,actor,'open');
 insert into public.customers(company_id,name) values(company_a,'Legacy customer '||actor) returning id into request_legacy;
 insert into public.purchase_requests(batch_id,company_id,created_by,supplier_id,customer_id,
  original_product_description,requested_quantity,customer_position,item_position,created_at)
 values(batch_a,company_a,actor,unique_supplier,request_legacy,'Test item',2,1,1,created);
 update public.purchase_requests set created_at=created+interval '1 day' where id=request_legacy;
 if (select created_at from public.purchase_requests where id=request_legacy)<>created then
  raise exception 'Original request timestamp was overwritten';
 end if;
 insert into public.suppliers(legal_name,cnpj) values('Workflow supplier '||actor,'98765432000199') returning id into supplier_key;
 insert into public.salespeople(name,user_id) values('Company seller '||seller_user,seller_user) returning id into salesperson_key;

 perform set_config('request.jwt.claim.sub',seller_user::text,true);
 request_a:=public.create_or_update_seller_request(company_a,jsonb_build_object(
  'customerName','Seller customer A','description','First request','quantity',2));
 request_b:=public.create_or_update_seller_request(company_a,jsonb_build_object(
  'customerName','Seller customer B','description','Second request','quantity',3));
 perform set_config('request.jwt.claim.sub',buyer_user::text,true);
 perform public.classify_seller_request(request_a,supplier_key);
 perform public.classify_seller_request(request_b,supplier_key);
 perform set_config('request.jwt.claim.sub',seller_user::text,true);
 if (select batch_id from public.purchase_requests where id=request_a) is distinct from
    (select batch_id from public.purchase_requests where id=request_b) then
  raise exception 'Seller requests did not reuse one open lot';
 end if;
 select batch_id into batch_a from public.purchase_requests where id=request_a;
 select created_at into original_created from public.purchase_requests where id=request_a;
 perform public.create_or_update_seller_request(company_a,jsonb_build_object(
  'id',request_a,'supplierId',supplier_key,'customerName','Seller customer A','description','Edited request','quantity',4));
 if (select created_at from public.purchase_requests where id=request_a) is distinct from original_created then
  raise exception 'Seller edit changed original creation time';
 end if;
 request_unassigned:=public.create_or_update_seller_request(company_a,jsonb_build_object(
  'customerName','Unassigned customer','description','Needs classification','quantity',1));
 if (select batch_id from public.purchase_requests where id=request_unassigned) is not null then
  raise exception 'Supplier-less request entered a lot';
 end if;
 begin
  perform public.create_or_update_seller_request(company_a,jsonb_build_object(
   'id',request_unassigned,'supplierId',supplier_key,'customerName','Unassigned customer','description','Needs classification','quantity',1));
  raise exception 'Seller classified a supplier-less request';
 exception when raise_exception then
  if sqlerrm='Seller classified a supplier-less request' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',buyer_user::text,true);
 perform public.classify_seller_request(request_unassigned,supplier_key);
 if (select batch_id from public.purchase_requests where id=request_unassigned) is distinct from batch_a then
  raise exception 'Buyer classification did not reuse open lot';
 end if;
 perform public.close_purchase_lot(batch_a);
 if (select status from public.purchase_batches where id=batch_a)<>'confirmed'
   or (select closed_by from public.purchase_batches where id=batch_a)<>buyer_user
   or (select closed_at from public.purchase_batches where id=batch_a) is null then
  raise exception 'Lot close actor/time not recorded';
 end if;
 perform set_config('request.jwt.claim.sub',seller_user::text,true);
 request_next:=public.create_or_update_seller_request(company_a,jsonb_build_object(
  'customerName','Next customer','description','Next lot request','quantity',1));
 perform set_config('request.jwt.claim.sub',buyer_user::text,true);
 perform public.classify_seller_request(request_next,supplier_key);
 perform set_config('request.jwt.claim.sub',seller_user::text,true);
 select batch_id into batch_next from public.purchase_requests where id=request_next;
 if batch_next=batch_a or (select status from public.purchase_batches where id=batch_next)<>'open' then
  raise exception 'Next request did not enter a new open lot';
 end if;
 begin
  perform public.close_purchase_lot(batch_next);
  raise exception 'Seller closed a lot';
 exception when insufficient_privilege then null;
 end;
 begin
  perform public.create_or_update_seller_request(company_a,jsonb_build_object(
   'id',request_a,'supplierId',supplier_key,'customerName','Seller customer A','description','Late edit','quantity',4));
  raise exception 'Seller edited a closed lot';
 exception when raise_exception then
  if sqlerrm='Seller edited a closed lot' then raise; end if;
 end;

 perform set_config('request.jwt.claim.sub',inspector_user::text,true);
 invoice_key:=public.import_invoice_xml(replace(xml_template,'%KEY%',key_good),company_a);
 begin
  perform public.import_invoice_xml(replace(xml_template,'%KEY%',key_mismatch),company_b);
  raise exception 'Mismatched recipient CNPJ was accepted';
 exception when raise_exception then
  if sqlerrm='Mismatched recipient CNPJ was accepted' then raise; end if;
 end;
 if exists(select 1 from public.invoices where access_key=key_mismatch)
   or not exists(select 1 from public.invoices where id=invoice_key and company_id=company_a and recipient_cnpj='12345678000195') then
  raise exception 'CNPJ mismatch left partial data or matching import failed';
 end if;

 perform set_config('request.jwt.claim.sub',buyer_user::text,true);
 select allocated_quantity into allocated_before from public.purchase_requests where id=request_a;
 insert into public.supplier_budgets(company_id,supplier_id,batch_id,storage_path,original_filename,uploaded_by)
 values(company_a,supplier_key,batch_a,company_a::text||'/'||gen_random_uuid()::text||'.pdf','supplier-quote.pdf',buyer_user)
 returning id into budget_key;
 budget_item_key:=public.add_supplier_budget_item(budget_key,jsonb_build_object(
  'lineNumber',1,'supplierCode','EXT','description','Quoted product','quantity',5,'unitPrice',1.55,
  'matchedRequestId',request_a,'sourceText','EXT Quoted product 5 1.55 7.75','extractionConfidence','high'));
 perform public.decide_supplier_budget_item(budget_item_key,'accepted','Compras aceitou a diferenca comercial');
 if (select allocated_quantity from public.purchase_requests where id=request_a) is distinct from allocated_before
   or (select decision from public.supplier_budget_items where id=budget_item_key)<>'accepted'
   or (select source_text from public.supplier_budget_items where id=budget_item_key)<>'EXT Quoted product 5 1.55 7.75'
   or (select extraction_confidence from public.supplier_budget_items where id=budget_item_key)<>'high' then
  raise exception 'Budget decision changed request balances or was not recorded';
 end if;

 begin
  insert into public.companies(legal_name,cnpj,created_by) values('Invalid company test','123',actor);
  raise exception 'Invalid CNPJ was accepted';
 exception when check_violation then null;
 end;
end $$;
rollback;
select 'company_lot_workflow_ok' as result;
