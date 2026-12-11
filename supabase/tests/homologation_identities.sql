begin;
do $$
declare
 account record;
 alias_email text;
begin
 if has_function_privilege('authenticated','public.homologation_identities()','EXECUTE')
  or not has_function_privilege('service_role','public.homologation_identities()','EXECUTE') then
  raise exception 'Catalogo de identidades fora do escopo administrativo';
 end if;
 for account in select * from public.homologation_identities() loop
  alias_email:=account.username||'@login.importlaser.invalid';
  begin
   insert into auth.users(id,email) values(gen_random_uuid(),alias_email);
   raise exception 'Alias reservado aceitou ID nao autorizado';
  exception when raise_exception then
   if sqlerrm<>'Alias de homologacao reservado' then raise; end if;
  end;
  if not exists(select 1 from auth.users where id=account.account_id) then
   insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
    values(account.account_id,alias_email,now(),'{}');
   if exists(select 1 from public.user_profiles where id=account.account_id) then
    raise exception 'Perfil criado sem metadado confiavel';
   end if;
   update auth.users set raw_app_meta_data='{"import_laser_account":"eduardo-homologation-v1"}'
    where id=account.account_id;
  end if;
  if not exists(select 1 from auth.users where id=account.account_id and email=alias_email
   and email_confirmed_at is not null
   and raw_app_meta_data->>'import_laser_account'='eduardo-homologation-v1') then
   raise exception 'Identidade de homologacao diverge do cadastro esperado';
  end if;
  if not exists(select 1 from public.user_profiles where id=account.account_id
   and role=account.profile_role and username=account.username and full_name='Eduardo') then
   raise exception 'Identidade nao recebeu o perfil esperado';
  end if;
  if account.profile_role='vendedor' and not exists(
   select 1 from public.salespeople where user_id=account.account_id and is_active
  ) then raise exception 'Vendedor de teste ficou sem cadastro operacional'; end if;
 end loop;
end $$;
rollback;
select 'homologation_identities_ok' as result;
