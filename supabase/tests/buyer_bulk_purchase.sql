begin;
do $$
declare
 buyer uuid:=gen_random_uuid();
 seller uuid:=gen_random_uuid();
 company uuid;
 supplier uuid;
 suggestion uuid;
 submission_one uuid;
 submission_two uuid;
 first_id uuid;
 second_id uuid;
 third_id uuid;
 lot_ids jsonb;
 operation_id uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email) values(buyer,buyer||'@example.invalid'),(seller,seller||'@example.invalid');
 insert into public.user_profiles(id,full_name,role) values
  (buyer,'Comprador bulk teste','comprador'),(seller,'Vendedor bulk teste','vendedor');
 insert into public.companies(legal_name,cnpj,created_by)
 values('Empresa bulk compra teste','12345678000195',buyer) returning id into company;
 insert into public.company_memberships(user_id,company_id,granted_by)
 values(buyer,company,buyer),(seller,company,buyer);
 insert into public.salespeople(name,user_id) values('Vendedor bulk teste '||seller,seller);
 insert into public.suppliers(legal_name) values('Fornecedor efetivo bulk '||seller) returning id into supplier;
 insert into public.suppliers(legal_name) values('Fornecedor sugerido bulk '||seller) returning id into suggestion;

 perform set_config('request.jwt.claim.sub',seller::text,true);
 submission_one:=public.save_seller_submission(company,null,'Cliente A',jsonb_build_array(
  jsonb_build_object('description','Produto A','quantity',5,'unitPrice',10,'suggestedSupplierId',suggestion),
  jsonb_build_object('description','Produto B','quantity',3,'unitPrice',20,'suggestedSupplierId',suggestion)));
 submission_two:=public.save_seller_submission(company,null,'Cliente B',jsonb_build_array(
  jsonb_build_object('description','Produto C','quantity',4,'unitPrice',30,'suggestedSupplierId',suggestion)));
 select id into strict first_id from public.purchase_requests where seller_submission_id=submission_one and original_product_description='Produto A';
 select id into strict second_id from public.purchase_requests where seller_submission_id=submission_one and original_product_description='Produto B';
 select id into strict third_id from public.purchase_requests where seller_submission_id=submission_two;

 perform set_config('request.jwt.claim.sub',buyer::text,true);
 if public.classify_seller_requests(array[first_id,third_id],supplier)->>'classified_count'<>'2' then
  raise exception 'Quantidade classificada incorreta'; end if;
 select jsonb_agg(distinct batch_id) into lot_ids from public.purchase_requests where id=any(array[first_id,third_id]);
 if jsonb_array_length(lot_ids)<>1 then raise exception 'Itens da mesma empresa/fornecedor não foram agrupados'; end if;
 if not exists(select 1 from public.purchase_requests where id=first_id and supplier_id=supplier and suggested_supplier_id=suggestion)
  or not exists(select 1 from public.purchase_requests where id=third_id and supplier_id=supplier and suggested_supplier_id=suggestion)
  or not exists(select 1 from public.purchase_requests where id=second_id and supplier_id is null and batch_id is null)
 then raise exception 'A classificação alterou itens fora da seleção ou a sugestão original'; end if;

 begin
  perform public.classify_seller_requests(array[second_id,gen_random_uuid()],supplier);
  raise exception 'Seleção com item já atribuído deveria falhar por inteiro';
 exception when raise_exception then
  if sqlerrm not like 'Um ou mais itens estao indisponiveis%' then raise; end if;
 end;
 if exists(select 1 from public.purchase_requests where id=second_id and batch_id is not null)
 then raise exception 'Falha parcial gravou item da seleção'; end if;

 update public.suppliers set is_active=false where id=supplier;
 begin
  perform public.classify_seller_requests(array[second_id],supplier);
  raise exception 'Fornecedor inativo aceito';
 exception when raise_exception then
  if sqlerrm<>'Fornecedor invalido' then raise; end if;
 end;
 update public.suppliers set is_active=true where id=supplier;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 begin
  perform public.classify_seller_requests(array[second_id],supplier);
  raise exception 'Vendas classificou itens';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',buyer::text,true);

 perform public.close_purchase_lot((select batch_id from public.purchase_requests where id=first_id));
 perform public.record_company_purchase(first_id,2,2.78,operation_id);
 perform public.record_company_purchase(first_id,2,2.78,operation_id);
 if (select sum(quantity) from public.purchase_entries where purchase_request_id=first_id and status='active')<>2
  or not exists(select 1 from public.purchase_requests r where r.id=first_id and r.requested_quantity=5
   and (select sum(e.quantity) from public.purchase_entries e where e.purchase_request_id=r.id and e.status='active')=2)
 then raise exception 'Compra parcial duplicou ou alterou o pedido original'; end if;
 begin
  perform public.record_company_purchase(first_id,4,2.78,gen_random_uuid());
  raise exception 'Compra acima do saldo aceita';
 exception when raise_exception then
  if sqlerrm<>'Quantidade supera o saldo a comprar' then raise; end if;
 end;
 begin
  perform public.classify_seller_requests(array[first_id],supplier);
  raise exception 'Classificação deveria respeitar o estado elegível do item';
 exception when raise_exception then
  if sqlerrm not like 'Um ou mais itens estao indisponiveis%' then raise; end if;
 end;
end $$;
rollback;
select 'buyer_bulk_purchase_ok' as result;
