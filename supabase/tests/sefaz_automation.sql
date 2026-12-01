begin;
do $$
declare
 admin_id uuid:=gen_random_uuid();
 inspector_id uuid:=gen_random_uuid();
 company_id uuid;
 first_job jsonb;
 duplicate_job jsonb;
 certificate_status jsonb;
 access_key text:='35261198765432000199550010000001231111111110';
begin
 insert into auth.users(id,email) values
  (admin_id,'sefaz-admin-'||admin_id||'@example.invalid'),
  (inspector_id,'sefaz-inspector-'||inspector_id||'@example.invalid');
 insert into public.user_profiles(id,full_name,role) values
  (admin_id,'SEFAZ administrator test','administrador'),
  (inspector_id,'SEFAZ inspector test','conferente');
 insert into public.companies(legal_name,cnpj,created_by)
  values('SEFAZ test company','12345678000195',admin_id) returning id into company_id;
 insert into public.company_memberships(user_id,company_id,is_default,granted_by)
  values(inspector_id,company_id,true,admin_id);

 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 certificate_status:=public.get_sefaz_certificate_status(company_id);
 if certificate_status->>'status'<>'not_configured'
  or (certificate_status->'automation'->>'science_enabled')::boolean
  or (certificate_status->'automation'->>'confirmation_enabled')::boolean
  or (certificate_status->'automation'->>'production_events_enabled')::boolean then
  raise exception 'SEFAZ automation must start disabled';
 end if;
 if has_function_privilege('authenticated',
  'public.replace_sefaz_certificate(uuid,uuid,text,timestamptz,timestamptz,text,text,text)','EXECUTE') then
  raise exception 'Authenticated role must not call Vault certificate writer directly';
 end if;
 if to_regclass('vault.decrypted_secrets') is not null and
  has_table_privilege('authenticated','vault.decrypted_secrets','SELECT') then
  raise exception 'Authenticated role can read decrypted Vault secrets';
 end if;
 if has_schema_privilege('authenticated','vault','USAGE') then
  raise exception 'Authenticated role must not access the Vault schema';
 end if;

 begin
  perform public.set_sefaz_automation(company_id,true,true,true,true,'Fiscal test','Responsavel fiscal','Teste local',array['unknown_product']::text[]);
  raise exception 'Attempt to enable production events without an A1 certificate succeeded';
 exception when raise_exception then
  if sqlerrm='Attempt to enable production events without an A1 certificate succeeded' then raise; end if;
 end;

 insert into sefaz_private.company_certificates(company_id,cnpj,valid_from,expires_at,fingerprint,status,
  certificate_secret_id,password_secret_id,uploaded_by)
 values(company_id,'12345678000195',now()-interval '1 day',now()+interval '1 year','fixture','active',
  gen_random_uuid(),gen_random_uuid(),admin_id);

 perform set_config('request.jwt.claim.sub',inspector_id::text,true);
 first_job:=public.enqueue_sefaz_lookup(company_id,access_key);
 duplicate_job:=public.enqueue_sefaz_lookup(company_id,access_key);
 if first_job->>'job_id' is distinct from duplicate_job->>'job_id'
  or first_job->>'status'<>'queued' then
  raise exception 'Repeated company/key lookup must reuse the active job';
 end if;
 if (public.get_sefaz_lookup_status((first_job->>'job_id')::uuid)->>'status')<>'queued' then
  raise exception 'Authorized inspector cannot read lookup status';
 end if;

 perform set_config('request.jwt.claim.sub',admin_id::text,true);
end $$;
rollback;
select 'sefaz_automation_ok' as result;
