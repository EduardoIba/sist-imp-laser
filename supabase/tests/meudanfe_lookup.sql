begin;
do $$
declare
 inspector_id uuid:=gen_random_uuid();
 buyer_id uuid:=gen_random_uuid();
 company_id uuid;
 outside_company uuid;
 access_key text:='35261198765432000199550010000001231111111110';
begin
 insert into auth.users(id,email) values
  (inspector_id,'meudanfe-inspector-'||inspector_id||'@example.invalid'),
  (buyer_id,'meudanfe-buyer-'||buyer_id||'@example.invalid');
 insert into public.user_profiles(id,full_name,role) values
  (inspector_id,'Conferente de teste','conferente'),
  (buyer_id,'Comprador de teste','comprador');
 insert into public.companies(legal_name,cnpj,created_by)
  values('Empresa teste MeuDanfe','12345678000195',buyer_id) returning id into company_id;
 insert into public.companies(legal_name,cnpj,created_by)
  values('Empresa fora do escopo','98765432000198',buyer_id) returning id into outside_company;
 insert into public.company_memberships(user_id,company_id,is_default,granted_by) values
  (inspector_id,company_id,true,buyer_id),
  (buyer_id,company_id,true,buyer_id);

 if has_function_privilege('anon','public.reserve_meudanfe_lookup(uuid,text)','EXECUTE') then
  raise exception 'Anonimo pode reservar consulta fiscal';
 end if;
 perform set_config('request.jwt.claim.sub',buyer_id::text,true);
 begin
  perform public.reserve_meudanfe_lookup(company_id,access_key);
  raise exception 'Comprador conseguiu reservar consulta fiscal';
 exception when insufficient_privilege then null;
 end;

 perform set_config('request.jwt.claim.sub',inspector_id::text,true);
 begin
  perform public.reserve_meudanfe_lookup(outside_company,access_key);
  raise exception 'Conferente conseguiu consultar empresa sem vinculo';
 exception when insufficient_privilege then null;
 end;

 if public.reserve_meudanfe_lookup(company_id,access_key)->>'status' is distinct from 'reserved' then
  raise exception 'Conferente autorizado nao conseguiu reservar sem A1';
 end if;
 if public.reserve_meudanfe_lookup(company_id,access_key)->>'status' is distinct from 'cooldown' then
  raise exception 'Consulta duplicada nao respeitou o intervalo';
 end if;

 begin
  perform public.import_meudanfe_xml(
   '<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe'||access_key||
   '"/></NFe></nfeProc>',company_id,access_key);
  raise exception 'XML incompleto foi aceito';
 exception when raise_exception then
  if sqlerrm<>'XML completo com protocolo de autorizacao e chave correspondente exigido' then raise; end if;
 end;
end $$;
rollback;
select 'meudanfe_lookup_ok' as result;
