begin;
do $$
declare
 buyer uuid:=gen_random_uuid();
 seller uuid:=gen_random_uuid();
 outsider uuid:=gen_random_uuid();
 company uuid;
 vendor uuid;
 other_vendor uuid;
 submission uuid;
 first_item uuid;
 second_item uuid;
 lot uuid;
 operation_id uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email) values
  (buyer,buyer||'@example.invalid'),(seller,seller||'@example.invalid'),(outsider,outsider||'@example.invalid');
 insert into public.user_profiles(id,full_name,role) values
  (buyer,'Comprador de teste','comprador'),(seller,'Vendedor de teste','vendedor'),(outsider,'Outro vendedor','vendedor');
 insert into public.companies(legal_name,cnpj,created_by)
 values('Empresa de teste de submissão','12345678000195',buyer) returning id into company;
 insert into public.company_memberships(user_id,company_id,granted_by) values (buyer,company,buyer),(seller,company,buyer),(outsider,company,buyer);
 insert into public.salespeople(name,user_id) values('Vendedor teste '||seller,seller);
 insert into public.suppliers(legal_name) values('Fornecedor transacional '||seller) returning id into vendor;
 insert into public.suppliers(legal_name) values('Outro fornecedor transacional '||seller) returning id into other_vendor;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 if not exists(select 1 from public.list_seller_suppliers(company) where id=vendor)
 then raise exception 'Fornecedor ativo não aparece para Vendas'; end if;
 begin
  perform public.save_supplier_commercial_name(vendor,'Nome não autorizado');
  raise exception 'Vendas conseguiu administrar fornecedor';
 exception when insufficient_privilege then null;
 end;
 begin
  perform public.create_or_update_seller_request(company,jsonb_build_object(
   'supplierId',vendor,'customerName','Cliente teste','description','Não deve gravar','quantity',1));
  raise exception 'Vendas definiu fornecedor pelo fluxo antigo';
 exception when insufficient_privilege then null;
 end;
 submission:=public.save_seller_submission(company,null,'Cliente teste',jsonb_build_array(
  jsonb_build_object('description','Película I5652','quantity',10,'unitPrice',45,'suggestedSupplierId',vendor),
  jsonb_build_object('description','Toner TN-1060','quantity',2,'unitPrice',52)));
 select id into strict first_item from public.purchase_requests where seller_submission_id=submission and suggested_supplier_id=vendor;
 select id into strict second_item from public.purchase_requests where seller_submission_id=submission and id<>first_item;
 if exists(select 1 from public.purchase_requests where seller_submission_id=submission and (supplier_id is not null or batch_id is not null))
 then raise exception 'Sugestão classificou a solicitação'; end if;
 perform public.save_seller_submission(company,submission,'Cliente teste',jsonb_build_array(
  jsonb_build_object('id',first_item,'description','Película I5652','quantity',12,'unitPrice',45.50,'suggestedSupplierId',vendor)),array[second_item]);
 if not exists(select 1 from public.seller_request_details(company) d
  where d->>'id'=first_item::text and (d->>'quoted_unit_price')::numeric=45.50 and d->>'suggested_supplier_id'=vendor::text)
 or not exists(select 1 from public.purchase_requests where id=second_item and status='cancelled')
 then raise exception 'Alteração ou cancelamento não persistiu'; end if;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 if exists(select 1 from public.seller_request_details(company) d where d->>'submission_id'=submission::text)
 then raise exception 'Histórico de outro vendedor exposto'; end if;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 if not exists(select 1 from public.seller_request_details(company) d
  where d->>'submission_id'=submission::text and d->>'suggested_supplier_id'=vendor::text)
 then raise exception 'Compras não recebeu a sugestão'; end if;
 lot:=public.classify_seller_request(first_item,vendor);
 lot:=public.classify_seller_request(first_item,other_vendor);
 perform public.close_purchase_lot(lot);
 if not exists(select 1 from public.purchase_requests where id=first_item and seller_submission_id=submission
  and batch_id=lot and supplier_id=other_vendor and suggested_supplier_id=vendor and requested_quantity=12)
 then raise exception 'Classificação perdeu os vínculos'; end if;
 perform public.record_company_purchase(first_item,5,41.25,operation_id);
 perform public.record_company_purchase(first_item,5,41.25,operation_id);
 if not exists(select 1 from public.seller_request_details(company) d
  where d->>'id'=first_item::text and (d->>'purchased_quantity')::numeric=5 and (d->>'quoted_unit_price')::numeric=45.50)
 then raise exception 'Compra parcial foi duplicada ou confundida com o valor da venda'; end if;
 begin
  perform public.record_company_purchase(first_item,8,41.25,gen_random_uuid());
  raise exception 'Compra excedente aceita';
 exception when raise_exception then
  if sqlerrm<>'Quantidade supera o saldo a comprar' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 begin
  perform public.record_company_purchase(first_item,1,41.25,gen_random_uuid());
  raise exception 'Vendedor alterou saldo financeiro';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
select 'seller_submissions_ok' as result;
