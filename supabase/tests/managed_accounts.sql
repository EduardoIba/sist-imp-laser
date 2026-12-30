begin;
grant select on public.company_memberships to authenticated;
do $$
declare
 actor uuid := gen_random_uuid();
 staff uuid := gen_random_uuid();
 seller uuid := gen_random_uuid();
 nonce uuid := gen_random_uuid();
 seller_nonce uuid := gen_random_uuid();
 company_a uuid;
 company_b uuid;
 company_c uuid;
 staff_email text := staff||'@example.invalid';
 staff_username text := 'teste-'||staff;
begin
 insert into auth.users(id,email) values(actor,actor||'@example.invalid');
 insert into public.user_profiles(id,full_name,role) values(actor,'Master teste','administrador');
 insert into public.companies(legal_name,cnpj,created_by) values('Empresa teste A','11222333000181',actor) returning id into company_a;
 insert into public.companies(legal_name,cnpj,created_by) values('Empresa teste B','11222333000262',actor) returning id into company_b;
 insert into public.companies(legal_name,cnpj,created_by) values('Empresa teste C','11222333000343',actor) returning id into company_c;

 perform public.stage_account_invite(actor,seller_nonce,'vendedor-'||seller,
  seller||'@example.invalid','Vendedor novo','vendedor',array[company_a]);
 insert into auth.users(id,email,raw_user_meta_data)
 values(seller,seller||'@example.invalid',jsonb_build_object('importlaser_invite',seller_nonce));
 if not exists(select 1 from public.salespeople where user_id=seller and is_active) then
  raise exception 'Conta de vendedor criada sem cadastro operacional';
 end if;

 perform public.stage_account_invite(actor,nonce,staff_username,staff_email,'Funcionário teste','conferente',array[company_a]);
 insert into auth.users(id,email,encrypted_password,raw_user_meta_data)
 values(staff,staff_email,'generated-password-hash',jsonb_build_object('importlaser_invite',nonce));
 if exists(select 1 from auth.users where id=staff and coalesce(encrypted_password,'')<>'') then
  raise exception 'Senha automática do Auth tornou o convite utilizável antes da ativação';
 end if;
 if not exists(select 1 from public.company_memberships where user_id=staff and company_id=company_a) then
  raise exception 'Convite sem perfil e vínculo provisionados';
 end if;

 begin
  perform public.stage_account_invite(actor,gen_random_uuid(),staff_username,'outro@example.invalid','Duplicado','vendedor',array[company_a]);
  raise exception 'Nome de usuário duplicado aceito' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm <> 'Nome de usuário já cadastrado' then raise; end if;
 end;
 begin
  perform public.stage_account_invite(actor,gen_random_uuid(),'outro-'||staff,staff_email,'Duplicado','vendedor',array[company_a]);
  raise exception 'E-mail duplicado aceito' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm <> 'E-mail já cadastrado. Vincule a conta existente' then raise; end if;
 end;

 perform set_config('request.jwt.claim.sub',staff::text,true);
 if public.current_profile_role() is not null or public.has_company_access(company_a) then
  raise exception 'Convite pendente tem acesso operacional';
 end if;
 update auth.users set encrypted_password='temporary-auth-invite-password' where id=staff;
 update auth.users set email_confirmed_at=now() where id=staff;
 if public.current_profile_role() is not null or public.has_company_access(company_a) then
  raise exception 'Aceitar convite concedeu acesso antes da definição da senha';
 end if;
 update auth.users set encrypted_password='fixture' where id=staff;

 execute 'set local role authenticated';
 if public.current_profile_role() is distinct from 'conferente'
  or not public.has_company_access(company_a) or public.has_company_access(company_c) then
  raise exception 'Perfil ou isolamento incorreto após primeiro acesso';
 end if;
 begin
  perform public.list_managed_accounts();
  raise exception 'Conferente acessou diretório administrativo' using errcode='XX000';
 exception when insufficient_privilege then null;
 end;
 begin
  perform public.lookup_account_login(staff_username);
  raise exception 'Conferente consultou e-mail pelo nome de usuário' using errcode='XX000';
 exception when insufficient_privilege then null;
 end;

 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform public.add_managed_memberships(staff,array[company_a,company_b,company_b]);
 perform public.update_managed_account(staff,'Funcionário renomeado',null);
 perform public.update_managed_account(staff,null,false);
 perform set_config('request.jwt.claim.sub',staff::text,true);
 if public.current_profile_role() is not null or public.has_company_access(company_a)
  or exists(select 1 from public.user_profiles where id=staff)
  or exists(select 1 from public.company_memberships where user_id=staff) then
  raise exception 'Sessão existente manteve o acesso após desativação';
 end if;
 begin
  perform public.get_invoice_xml(gen_random_uuid());
  raise exception 'Sessão inativa passou pela autorização do XML' using errcode='XX000';
 exception when insufficient_privilege then null;
 end;
 begin
  perform public.cancel_seller_request(gen_random_uuid());
  raise exception 'Sessão inativa passou pela autorização de cancelamento' using errcode='XX000';
 exception when insufficient_privilege then null;
 end;

 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform public.update_managed_account(staff,null,true);
 if not exists(select 1 from public.audit_logs where entity_id=staff and user_id=actor
  and action='UPDATE' and new_data->>'is_active'='false') then
  raise exception 'Desativação sem auditoria';
 end if;
 perform set_config('request.jwt.claim.sub',staff::text,true);
 if public.current_profile_role() is distinct from 'conferente' or
  not public.has_company_access(company_a) or not public.has_company_access(company_b)
  or public.has_company_access(company_c)
  or (select count(*) from public.company_memberships where user_id=staff)<>2 then
  raise exception 'Reativação não restaurou perfil e vínculos originais';
 end if;
end $$;
select 'managed_accounts_ok' as result;
rollback;
