-- A1 certificate inventory and SEFAZ workflow. Secret values stay in Supabase Vault.
create extension if not exists supabase_vault with schema vault;
revoke all on schema vault from public,anon,authenticated;
revoke all on all tables in schema vault from public,anon,authenticated;

create schema if not exists sefaz_private;
revoke all on schema sefaz_private from public, anon, authenticated;

create table sefaz_private.company_certificates (
 company_id uuid primary key references public.companies(id) on delete restrict,
 cnpj text not null check(cnpj ~ '^[0-9]{14}$'),
 valid_from timestamptz not null,
 expires_at timestamptz not null,
 fingerprint text not null,
 status text not null check(status in ('active','expired','revoked','invalid')),
 certificate_secret_id uuid not null,
 password_secret_id uuid not null,
 uploaded_by uuid not null references public.user_profiles(id),
 uploaded_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(expires_at > valid_from),
 check(certificate_secret_id <> password_secret_id)
);

create table sefaz_private.automation_settings (
 company_id uuid primary key references public.companies(id) on delete cascade,
 consultation_enabled boolean not null default true,
 science_enabled boolean not null default false,
 confirmation_enabled boolean not null default false,
 production_events_enabled boolean not null default false,
 fiscal_authorized_by text,
 fiscal_authorized_role text,
 fiscal_authorized_at timestamptz,
 fiscal_authorization_note text,
 confirmation_blocking_occurrences text[] not null default array['unknown_product','substitution','packaging']::text[],
 updated_by uuid references public.user_profiles(id),
 updated_at timestamptz not null default now(),
 check ((production_events_enabled or (not science_enabled and not confirmation_enabled))
   or (nullif(btrim(fiscal_authorized_by),'') is not null and nullif(btrim(fiscal_authorized_role),'') is not null and fiscal_authorized_at is not null))
);

create table sefaz_private.lookup_jobs (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 access_key text not null check(access_key ~ '^[0-9]{44}$'),
 status text not null default 'queued' check(status in ('queued','processing','summary_waiting_manifest','retry_wait','imported','already_imported','failed')),
 attempts integer not null default 0 check(attempts >= 0),
 max_attempts integer not null default 6 check(max_attempts between 1 and 10),
 next_attempt_at timestamptz not null default now(),
 result_code text,
 protocol text,
 sanitized_error text,
 invoice_id uuid references public.invoices(id),
 created_by uuid references public.user_profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 finished_at timestamptz
);
create unique index sefaz_one_active_lookup on sefaz_private.lookup_jobs(company_id,access_key)
 where status in ('queued','processing','summary_waiting_manifest','retry_wait');
create index sefaz_lookup_due on sefaz_private.lookup_jobs(next_attempt_at,id)
 where status in ('queued','retry_wait','summary_waiting_manifest');

create table sefaz_private.manifestations (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 access_key text not null check(access_key ~ '^[0-9]{44}$'),
 event_type text not null check(event_type in ('science','confirmation')),
 status text not null check(status in ('queued','processing','accepted','rejected','failed')),
 event_at timestamptz,
 protocol text,
 result_code text,
 sanitized_error text,
 created_by uuid references public.user_profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(company_id,access_key,event_type)
);

create table sefaz_private.connection_tests (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 environment text not null check(environment in ('homologation','production')),
 status text not null check(status in ('succeeded','failed')),
 result_code text,
 sanitized_error text,
 performed_by uuid not null references public.user_profiles(id),
 performed_at timestamptz not null default now()
);

alter table sefaz_private.company_certificates enable row level security;
alter table sefaz_private.automation_settings enable row level security;
alter table sefaz_private.lookup_jobs enable row level security;
alter table sefaz_private.manifestations enable row level security;
alter table sefaz_private.connection_tests enable row level security;
revoke all on all tables in schema sefaz_private from public,anon,authenticated;
revoke all on all sequences in schema sefaz_private from public,anon,authenticated;

create or replace function public.get_sefaz_certificate_status(target_company uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Somente administrador pode consultar status do certificado' using errcode='42501';
 end if;
 if not public.has_company_access(target_company) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 select jsonb_build_object('company_id',c.company_id,'cnpj',c.cnpj,'valid_from',c.valid_from,
  'expires_at',c.expires_at,'fingerprint',c.fingerprint,
  'status',case when c.status='active' and c.expires_at<=now() then 'expired' else c.status end,
  'uploaded_at',c.uploaded_at,'updated_at',c.updated_at,
  'days_to_expiry',floor(extract(epoch from (c.expires_at-now()))/86400)::integer,
  'automation',jsonb_build_object('consultation_enabled',coalesce(a.consultation_enabled,true),
   'science_enabled',coalesce(a.science_enabled,false),'confirmation_enabled',coalesce(a.confirmation_enabled,false),
   'production_events_enabled',coalesce(a.production_events_enabled,false),
   'fiscal_authorized_by',a.fiscal_authorized_by,'fiscal_authorized_role',a.fiscal_authorized_role,
   'fiscal_authorized_at',a.fiscal_authorized_at,'confirmation_blocking_occurrences',coalesce(a.confirmation_blocking_occurrences,array['unknown_product','substitution','packaging']::text[])))
 into result from sefaz_private.company_certificates c
 left join sefaz_private.automation_settings a using(company_id) where c.company_id=target_company;
 if result is null then
  select jsonb_build_object('company_id',c.id,'cnpj',c.cnpj,'status','not_configured',
   'automation',jsonb_build_object('consultation_enabled',coalesce(a.consultation_enabled,true),
    'science_enabled',coalesce(a.science_enabled,false),'confirmation_enabled',coalesce(a.confirmation_enabled,false),
    'production_events_enabled',coalesce(a.production_events_enabled,false),
    'fiscal_authorized_by',a.fiscal_authorized_by,'fiscal_authorized_role',a.fiscal_authorized_role,
    'fiscal_authorized_at',a.fiscal_authorized_at,'confirmation_blocking_occurrences',coalesce(a.confirmation_blocking_occurrences,array['unknown_product','substitution','packaging']::text[])))
   into result from public.companies c left join sefaz_private.automation_settings a on a.company_id=c.id
   where c.id=target_company and c.is_active;
 end if;
 return result;
end $$;

create or replace function public.record_sefaz_connection_test(target_company uuid,test_environment text,
 succeeded boolean,result_code text,test_error text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_profile_role() is distinct from 'administrador' or not public.has_company_access(target_company) then
  raise exception 'Somente administrador autorizado pode testar SEFAZ' using errcode='42501';
 end if;
 insert into sefaz_private.connection_tests(company_id,environment,status,result_code,sanitized_error,performed_by)
 values(target_company,test_environment,case when succeeded then 'succeeded' else 'failed' end,
  left(result_code,30),left(test_error,400),auth.uid());
 insert into public.audit_logs(user_id,entity_type,entity_id,action,new_data,reason)
 values(auth.uid(),'sefaz_connection_test',target_company,case when succeeded then 'succeeded' else 'failed' end,
  jsonb_build_object('environment',test_environment,'result_code',left(result_code,30)),left(test_error,400));
end $$;

create or replace function public.list_sefaz_history(target_company uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if public.current_profile_role() is distinct from 'administrador' or not public.has_company_access(target_company) then
  raise exception 'Somente administrador autorizado pode consultar historico SEFAZ' using errcode='42501';
 end if;
 select jsonb_build_object(
  'manifestations',coalesce((select jsonb_agg(jsonb_build_object('event_type',m.event_type,'status',m.status,
   'access_key',m.access_key,'protocol',m.protocol,'result_code',m.result_code,'error',m.sanitized_error,
   'created_at',m.created_at,'updated_at',m.updated_at) order by m.created_at desc)
   from (select * from sefaz_private.manifestations where company_id=target_company order by created_at desc limit 30) m),'[]'::jsonb),
  'connection_tests',coalesce((select jsonb_agg(jsonb_build_object('environment',t.environment,'status',t.status,
   'result_code',t.result_code,'error',t.sanitized_error,'performed_at',t.performed_at) order by t.performed_at desc)
   from (select * from sefaz_private.connection_tests where company_id=target_company order by performed_at desc limit 20) t),'[]'::jsonb),
  'administrative',coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'created_at',a.created_at,
   'reason',a.reason,'new_data',a.new_data) order by a.created_at desc)
   from (select * from public.audit_logs where entity_id=target_company and entity_type in ('sefaz_certificate','sefaz_automation')
    order by created_at desc limit 20) a),'[]'::jsonb)) into result;
 return result;
end $$;

create or replace function public.replace_sefaz_certificate(actor_id uuid,target_company uuid,cert_cnpj text,
 cert_valid_from timestamptz,cert_expires_at timestamptz,cert_fingerprint text,
 cert_base64 text,cert_password text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare old_cert sefaz_private.company_certificates; cert_secret uuid; pass_secret uuid; company_cnpj text;
begin
 if auth.role() is distinct from 'service_role' or not exists(select 1 from public.user_profiles p
  where p.id=actor_id and p.role='administrador' and p.is_active) then
  raise exception 'Backend validado e administrador ativo obrigatorios' using errcode='42501';
 end if;
 select c.cnpj into strict company_cnpj from public.companies c where c.id=target_company and c.is_active;
 if not exists(select 1 from public.company_memberships m where m.user_id=actor_id and m.company_id=target_company)
  and not exists(select 1 from public.user_profiles p where p.id=actor_id and p.role='administrador' and p.is_active) then
  raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if cert_cnpj !~ '^[0-9]{14}$' or cert_cnpj<>company_cnpj then raise exception 'CNPJ titular do certificado difere da empresa'; end if;
 if cert_expires_at<=now() or cert_valid_from>now() or cert_expires_at<=cert_valid_from then raise exception 'Certificado expirado ou fora da validade'; end if;
 if length(cert_base64)<100 or length(cert_base64)>12000000 or nullif(cert_password,'') is null then raise exception 'Arquivo ou senha do certificado invalido'; end if;
 select * into old_cert from sefaz_private.company_certificates where company_id=target_company for update;
 cert_secret:=vault.create_secret(cert_base64,'sefaz-pfx-'||target_company::text,'A1 base64 da empresa '||target_company::text);
 pass_secret:=vault.create_secret(cert_password,'sefaz-password-'||target_company::text,'Senha A1 da empresa '||target_company::text);
 insert into sefaz_private.company_certificates(company_id,cnpj,valid_from,expires_at,fingerprint,status,
  certificate_secret_id,password_secret_id,uploaded_by,uploaded_at,updated_at)
 values(target_company,cert_cnpj,cert_valid_from,cert_expires_at,cert_fingerprint,'active',cert_secret,pass_secret,actor_id,now(),now())
 on conflict(company_id) do update set cnpj=excluded.cnpj,valid_from=excluded.valid_from,expires_at=excluded.expires_at,
  fingerprint=excluded.fingerprint,status='active',certificate_secret_id=excluded.certificate_secret_id,
  password_secret_id=excluded.password_secret_id,uploaded_by=excluded.uploaded_by,uploaded_at=now(),updated_at=now();
 insert into sefaz_private.automation_settings(company_id) values(target_company) on conflict do nothing;
 insert into public.audit_logs(user_id,entity_type,entity_id,action,previous_data,new_data,reason)
 values(actor_id,'sefaz_certificate',target_company,case when old_cert.company_id is null then 'created' else 'replaced' end,
  case when old_cert.company_id is null then null else jsonb_build_object('cnpj',old_cert.cnpj,'expires_at',old_cert.expires_at,'fingerprint',old_cert.fingerprint,'status',old_cert.status) end,
  jsonb_build_object('cnpj',cert_cnpj,'valid_from',cert_valid_from,'expires_at',cert_expires_at,'fingerprint',cert_fingerprint,'status','active'),
  'Cadastro/substituicao A1; segredos omitidos');
 if old_cert.certificate_secret_id is not null then delete from vault.secrets where id in (old_cert.certificate_secret_id,old_cert.password_secret_id); end if;
 return jsonb_build_object('company_id',target_company,'cnpj',cert_cnpj,'expires_at',cert_expires_at,'status','active');
end $$;

create or replace function public.get_sefaz_certificate_material(target_company uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 select jsonb_build_object('certificate_base64',pfx.decrypted_secret,'password',pwd.decrypted_secret,
  'cnpj',c.cnpj,'expires_at',c.expires_at,'fingerprint',c.fingerprint,'status',c.status)
 into result from sefaz_private.company_certificates c
 join vault.decrypted_secrets pfx on pfx.id=c.certificate_secret_id
 join vault.decrypted_secrets pwd on pwd.id=c.password_secret_id
 where c.company_id=target_company and c.status='active' and c.expires_at>now();
 return result;
end $$;

create or replace function public.set_sefaz_automation(target_company uuid,consultation_on boolean,science_on boolean,confirmation_on boolean,
 production_on boolean,fiscal_name text,fiscal_role text,authorization_note text,blocking_occurrences text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare old_settings sefaz_private.automation_settings;
begin
 if public.current_profile_role() is distinct from 'administrador' then raise exception 'Somente administrador pode configurar automacao' using errcode='42501'; end if;
 if not public.has_company_access(target_company) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if (science_on or confirmation_on or production_on) and
  (nullif(btrim(fiscal_name),'') is null or nullif(btrim(fiscal_role),'') is null or nullif(btrim(authorization_note),'') is null) then
  raise exception 'Informe autorizador fiscal, funcao e justificativa';
 end if;
 if (science_on or confirmation_on or production_on) and not exists(select 1 from sefaz_private.company_certificates c
  where c.company_id=target_company and c.status='active' and c.expires_at>now()) then
  raise exception 'Certificado A1 ativo obrigatorio para habilitar eventos fiscais';
 end if;
 select * into old_settings from sefaz_private.automation_settings where company_id=target_company for update;
 insert into sefaz_private.automation_settings(company_id,consultation_enabled,science_enabled,confirmation_enabled,production_events_enabled,
  fiscal_authorized_by,fiscal_authorized_role,fiscal_authorized_at,fiscal_authorization_note,
  confirmation_blocking_occurrences,updated_by,updated_at)
 values(target_company,consultation_on,science_on,confirmation_on,production_on,nullif(btrim(fiscal_name),''),nullif(btrim(fiscal_role),''),
  case when science_on or confirmation_on or production_on then now() else null end,
  nullif(btrim(authorization_note),''),coalesce(blocking_occurrences,array['unknown_product','substitution','packaging']::text[]),auth.uid(),now())
 on conflict(company_id) do update set consultation_enabled=excluded.consultation_enabled,science_enabled=excluded.science_enabled,confirmation_enabled=excluded.confirmation_enabled,
  production_events_enabled=excluded.production_events_enabled,fiscal_authorized_by=excluded.fiscal_authorized_by,
  fiscal_authorized_role=excluded.fiscal_authorized_role,fiscal_authorized_at=excluded.fiscal_authorized_at,
  fiscal_authorization_note=excluded.fiscal_authorization_note,confirmation_blocking_occurrences=excluded.confirmation_blocking_occurrences,
  updated_by=excluded.updated_by,updated_at=now();
 insert into public.audit_logs(user_id,entity_type,entity_id,action,previous_data,new_data,reason)
 values(auth.uid(),'sefaz_automation',target_company,'updated',to_jsonb(old_settings),
  jsonb_build_object('consultation_enabled',consultation_on,'science_enabled',science_on,'confirmation_enabled',confirmation_on,'production_events_enabled',production_on,
   'fiscal_authorized_by',nullif(btrim(fiscal_name),''),'fiscal_authorized_role',nullif(btrim(fiscal_role),''),
   'confirmation_blocking_occurrences',blocking_occurrences),'Autorizacao de automacao fiscal');
 return public.get_sefaz_certificate_status(target_company);
end $$;

create or replace function public.enqueue_sefaz_lookup(target_company uuid,target_access_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare found_job sefaz_private.lookup_jobs; existing_invoice public.invoices; created sefaz_private.lookup_jobs; expected_digit integer;
begin
 if public.current_profile_role() not in ('conferente','administrador') or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para consulta fiscal' using errcode='42501';
 end if;
 if target_access_key !~ '^[0-9]{44}$' then raise exception 'Chave de acesso deve conter 44 digitos'; end if;
 select (11-sum(substring(target_access_key from n for 1)::integer*(2+(43-n)%8))%11)::integer
  into expected_digit from generate_series(1,43) n;
 if expected_digit>=10 then expected_digit:=0; end if;
 if right(target_access_key,1)::integer<>expected_digit then raise exception 'Digito verificador da chave invalido'; end if;
 if not exists(select 1 from sefaz_private.company_certificates c where c.company_id=target_company
  and c.status='active' and c.expires_at>now()) then raise exception 'Certificado A1 ativo nao cadastrado para esta empresa'; end if;
 if exists(select 1 from sefaz_private.automation_settings a where a.company_id=target_company
  and not a.consultation_enabled) then raise exception 'Consulta automatica SEFAZ desabilitada para esta empresa'; end if;
 select * into existing_invoice from public.invoices where access_key=target_access_key;
 if found then
  if existing_invoice.company_id is distinct from target_company then
   raise exception 'Chave ja cadastrada fora da empresa autorizada' using errcode='42501';
  end if;
  return jsonb_build_object('status','already_imported','invoice_id',existing_invoice.id);
 end if;
 select * into found_job from sefaz_private.lookup_jobs where company_id=target_company and access_key=target_access_key
  and status in ('queued','processing','summary_waiting_manifest','retry_wait') order by created_at desc limit 1;
 if found_job.id is not null then return jsonb_build_object('job_id',found_job.id,'status',found_job.status,'next_attempt_at',found_job.next_attempt_at); end if;
 insert into sefaz_private.lookup_jobs(company_id,access_key,created_by)
 values(target_company,target_access_key,auth.uid())
 on conflict(company_id,access_key) where status in ('queued','processing','summary_waiting_manifest','retry_wait') do nothing
 returning * into created;
 if created.id is null then
  select * into strict created from sefaz_private.lookup_jobs where company_id=target_company and access_key=target_access_key
   and status in ('queued','processing','summary_waiting_manifest','retry_wait') order by created_at desc limit 1;
 end if;
 return jsonb_build_object('job_id',created.id,'status',created.status,'next_attempt_at',created.next_attempt_at);
end $$;

create or replace function public.get_sefaz_lookup_status(target_job uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('job_id',j.id,'company_id',j.company_id,'access_key',j.access_key,'status',j.status,
  'attempts',j.attempts,'max_attempts',j.max_attempts,'next_attempt_at',j.next_attempt_at,'result_code',j.result_code,
  'protocol',j.protocol,'error',j.sanitized_error,'invoice_id',j.invoice_id,'updated_at',j.updated_at)
 into result from sefaz_private.lookup_jobs j where j.id=target_job
  and public.has_company_access(j.company_id)
  and public.current_profile_role() in ('conferente','administrador');
 if result is null then raise exception 'Consulta inexistente ou sem permissao' using errcode='42501'; end if;
 return result;
end $$;

create or replace function public.read_sefaz_job(target_job uuid)
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('job',to_jsonb(j),'settings',to_jsonb(a))
 from sefaz_private.lookup_jobs j left join sefaz_private.automation_settings a using(company_id)
 where j.id=target_job and auth.role()='service_role'
$$;

create or replace function public.claim_sefaz_job(target_job uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed sefaz_private.lookup_jobs;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 update sefaz_private.lookup_jobs set status='processing',updated_at=now()
 where id=target_job and status in ('queued','retry_wait','summary_waiting_manifest') and next_attempt_at<=now()
 returning * into claimed;
 if claimed.id is null then return null; end if;
 return to_jsonb(claimed);
end $$;

create or replace function public.claim_due_sefaz_jobs()
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 with due as (
  select id from sefaz_private.lookup_jobs where
   (status in ('queued','retry_wait','summary_waiting_manifest') and next_attempt_at<=now())
   or (status='processing' and updated_at<now()-interval '5 minutes')
   order by next_attempt_at,id for update skip locked limit 10
 ), claimed as (
  update sefaz_private.lookup_jobs j set status='processing',updated_at=now() from due where j.id=due.id returning j.*
 ) select coalesce(jsonb_agg(to_jsonb(claimed) order by claimed.next_attempt_at,claimed.id),'[]'::jsonb) into result from claimed;
 return result;
end $$;

create or replace function public.import_sefaz_invoice_xml(source text,target_company uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare doc xml; header record; line record; supplier_key uuid; invoice_key uuid; key_text text; digit integer; line_count integer:=0;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend SEFAZ autorizado requerido' using errcode='42501'; end if;
 if octet_length(source)>10485760 or source ~* '<![[:space:]]*(doctype|entity)' then raise exception 'XML acima do limite ou com declaracao de entidade'; end if;
 if not exists(select 1 from public.companies c where c.id=target_company and c.is_active) then raise exception 'Empresa recebedora inativa'; end if;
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
 if substring(key_text from 7 for 14) is distinct from header.issuer then raise exception 'CNPJ emitente diverge da chave'; end if;
 if header.recipient is distinct from (select c.cnpj from public.companies c where c.id=target_company and c.is_active) then raise exception 'CNPJ destinatario diverge da empresa'; end if;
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
  key_text||'.xml','sefaz', 'validated',target_company) returning id into invoice_key;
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
  line_count:=line_count+1;
 end loop;
 if line_count=0 then raise exception 'NF-e sem itens'; end if;
 insert into public.invoice_xml_sources(invoice_id,source) values(invoice_key,source);
 return invoice_key;
end $$;

create or replace function public.update_sefaz_job(target_job uuid,new_status text,attempt_delta integer,
 new_next_attempt timestamptz,new_result_code text,new_protocol text,new_error text,new_invoice_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 update sefaz_private.lookup_jobs set status=new_status,attempts=attempts+greatest(attempt_delta,0),
  next_attempt_at=new_next_attempt,result_code=new_result_code,protocol=new_protocol,
  sanitized_error=left(new_error,500),invoice_id=coalesce(new_invoice_id,invoice_id),updated_at=now(),
  finished_at=case when new_status in ('imported','already_imported','failed') then now() else null end
 where id=target_job;
 if not found then raise exception 'Consulta inexistente'; end if;
end $$;

create or replace function public.queue_sefaz_manifestation(target_company uuid,target_access_key text,target_event_type text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare config sefaz_private.automation_settings; event sefaz_private.manifestations; enabled boolean;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 if target_event_type not in ('science','confirmation') then raise exception 'Tipo de manifestacao nao permitido'; end if;
 select * into strict config from sefaz_private.automation_settings where company_id=target_company;
 enabled:=case when target_event_type='science' then config.science_enabled else config.confirmation_enabled end;
 if not enabled or config.fiscal_authorized_at is null
   or nullif(btrim(config.fiscal_authorized_by),'') is null then
  raise exception 'Automacao fiscal sem autorizacao ativa';
 end if;
 if target_event_type='confirmation' then raise exception 'Confirmacao exige aprovacao explicita do recebimento'; end if;
 insert into sefaz_private.manifestations(company_id,access_key,event_type,status)
 values(target_company,target_access_key,target_event_type,'queued')
 on conflict(company_id,access_key,event_type) do nothing;
 select * into strict event from sefaz_private.manifestations
 where company_id=target_company and access_key=target_access_key and event_type=target_event_type;
 return jsonb_build_object('id',event.id,'status',event.status,'protocol',event.protocol,'result_code',event.result_code);
end $$;

create or replace function public.read_sefaz_manifestation(target_company uuid,target_access_key text,target_event_type text)
returns jsonb language sql security definer set search_path='' as $$
 select to_jsonb(m) from sefaz_private.manifestations m
 where m.company_id=target_company and m.access_key=target_access_key and m.event_type=target_event_type
 and auth.role()='service_role'
$$;

create or replace function public.can_send_sefaz_manifestation(target_company uuid,target_access_key text,target_event_type text,target_environment text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare config sefaz_private.automation_settings; company_cnpj text; invoice public.invoices;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 select * into strict config from sefaz_private.automation_settings where company_id=target_company;
 select c.cnpj into strict company_cnpj from public.companies c where c.id=target_company and c.is_active;
 if target_environment not in ('homologation','production') or config.fiscal_authorized_at is null then
  return jsonb_build_object('allowed',false,'reason','Autorizacao fiscal desabilitada'); end if;
 if target_environment='production' and not config.production_events_enabled then
  return jsonb_build_object('allowed',false,'reason','Envio fiscal em producao desabilitado'); end if;
 if target_event_type='science' and not config.science_enabled then
  return jsonb_build_object('allowed',false,'reason','Ciencia automatica desabilitada'); end if;
 if target_event_type='confirmation' then
  if not config.confirmation_enabled then return jsonb_build_object('allowed',false,'reason','Confirmacao automatica desabilitada'); end if;
  select * into invoice from public.invoices where company_id=target_company and access_key=target_access_key;
  if invoice.id is null or invoice.status<>'received' or invoice.validation_status<>'validated' then
   return jsonb_build_object('allowed',false,'reason','Recebimento nao finalizado e validado'); end if;
  if not exists(select 1 from public.receiving_inspections where invoice_id=invoice.id and status='completed') then
   return jsonb_build_object('allowed',false,'reason','Conferencia fisica nao concluida'); end if;
  if exists(select 1 from public.occurrences o where o.invoice_id=invoice.id and o.status='open'
   and o.occurrence_type=any(config.confirmation_blocking_occurrences)) then
   return jsonb_build_object('allowed',false,'reason','Pendencia fiscal aberta'); end if;
 elsif target_event_type<>'science' then
  return jsonb_build_object('allowed',false,'reason','Tipo de evento nao permitido');
 end if;
 return jsonb_build_object('allowed',true,'cnpj',company_cnpj,'authorized_by',config.fiscal_authorized_by,
  'authorized_at',config.fiscal_authorized_at);
end $$;

create or replace function public.update_sefaz_manifestation(target_company uuid,target_access_key text,target_event_type text,
 new_status text,new_event_at timestamptz,new_protocol text,new_result_code text,new_error text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 update sefaz_private.manifestations set status=new_status,event_at=new_event_at,protocol=new_protocol,
  result_code=new_result_code,sanitized_error=left(new_error,500),updated_at=now()
 where company_id=target_company and access_key=target_access_key and event_type=target_event_type;
 if not found then raise exception 'Manifestacao nao enfileirada'; end if;
 insert into public.audit_logs(user_id,entity_type,entity_id,action,new_data,reason)
 select null,'sefaz_manifestation',i.id,target_event_type||'_'||new_status,
  jsonb_build_object('company_id',target_company,'access_key',target_access_key,'event_type',target_event_type,
   'status',new_status,'protocol',new_protocol,'result_code',new_result_code,'occurred_at',new_event_at),left(new_error,500)
 from public.invoices i where i.company_id=target_company and i.access_key=target_access_key;
end $$;

create or replace function public.list_sefaz_confirmation_candidates(target_company uuid)
returns table(invoice_id uuid,access_key text,invoice_number text,issuer_cnpj text,completed_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare settings sefaz_private.automation_settings;
begin
 if public.current_profile_role() is distinct from 'administrador' or not public.has_company_access(target_company) then
  raise exception 'Somente administrador autorizado da empresa pode aprovar confirmacoes' using errcode='42501';
 end if;
 select * into settings from sefaz_private.automation_settings where company_id=target_company;
 if not coalesce(settings.confirmation_enabled,false) or not coalesce(settings.production_events_enabled,false)
  or settings.fiscal_authorized_at is null or not exists(select 1 from sefaz_private.company_certificates c
   where c.company_id=target_company and c.status='active' and c.expires_at>now()) then return; end if;
 return query select i.id,i.access_key,i.invoice_number,i.issuer_cnpj,r.completed_at
  from public.invoices i join public.receiving_inspections r on r.invoice_id=i.id and r.status='completed'
  where i.company_id=target_company and i.validation_status='validated' and i.status='received'
   and not exists(select 1 from sefaz_private.manifestations m where m.company_id=target_company
    and m.access_key=i.access_key and m.event_type='confirmation')
   and not exists(select 1 from public.occurrences o where o.invoice_id=i.id and o.status='open'
    and o.occurrence_type=any(settings.confirmation_blocking_occurrences))
  order by r.completed_at,i.id;
end $$;

create or replace function public.approve_sefaz_confirmation(target_invoice uuid,approval_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare invoice public.invoices; settings sefaz_private.automation_settings; inspection public.receiving_inspections; created sefaz_private.manifestations;
begin
 if public.current_profile_role() is distinct from 'administrador' or nullif(btrim(approval_reason),'') is null then
  raise exception 'Aprovacao fiscal exige administrador e justificativa' using errcode='42501';
 end if;
 select * into strict invoice from public.invoices where id=target_invoice for update;
 if not public.has_company_access(invoice.company_id) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 select * into strict settings from sefaz_private.automation_settings where company_id=invoice.company_id;
 if not settings.confirmation_enabled or not settings.production_events_enabled or settings.fiscal_authorized_at is null then
  raise exception 'Confirmacao automatica sem autorizacao fiscal ativa'; end if;
 if not exists(select 1 from sefaz_private.company_certificates c where c.company_id=invoice.company_id
  and c.status='active' and c.expires_at>now()) then raise exception 'Certificado A1 ativo obrigatorio'; end if;
 select * into strict inspection from public.receiving_inspections where invoice_id=invoice.id and status='completed';
 if invoice.status<>'received' or invoice.validation_status<>'validated' then raise exception 'Recebimento nao esta finalizado e validado'; end if;
 if exists(select 1 from public.occurrences o where o.invoice_id=invoice.id and o.status='open'
  and o.occurrence_type=any(settings.confirmation_blocking_occurrences)) then
  raise exception 'Existem pendencias fiscais que impedem confirmacao';
 end if;
 insert into sefaz_private.manifestations(company_id,access_key,event_type,status,created_by)
 values(invoice.company_id,invoice.access_key,'confirmation','queued',auth.uid())
 on conflict(company_id,access_key,event_type) do nothing returning * into created;
 if created.id is null then raise exception 'Manifestacao de confirmacao ja solicitada'; end if;
 insert into public.audit_logs(user_id,entity_type,entity_id,action,new_data,reason)
 values(auth.uid(),'sefaz_manifestation',invoice.id,'confirmation_approved',
  jsonb_build_object('access_key',invoice.access_key,'inspection_completed_at',inspection.completed_at,
   'manifestation_id',created.id,'status','queued'),btrim(approval_reason));
 return jsonb_build_object('id',created.id,'status',created.status,'access_key',created.access_key);
end $$;

create or replace function public.claim_due_sefaz_manifestations()
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Backend autorizado requerido' using errcode='42501'; end if;
 -- A transmission may have reached SEFAZ before the worker crashed. Never resend
 -- an interrupted fiscal event automatically; leave it for explicit reconciliation.
 update sefaz_private.manifestations set status='failed',updated_at=now(),
  sanitized_error='Processo interrompido durante o envio; resultado incerto. Revisao fiscal necessaria antes de qualquer novo envio.'
 where status='processing' and updated_at<now()-interval '5 minutes';
 with due as (
  select id from sefaz_private.manifestations where status='queued' and event_type='confirmation' order by created_at,id
  for update skip locked limit 10
 ), claimed as (
  update sefaz_private.manifestations m set status='processing',updated_at=now() from due where m.id=due.id returning m.*
 ) select coalesce(jsonb_agg(to_jsonb(claimed) order by claimed.created_at,claimed.id),'[]'::jsonb) into result from claimed;
 return result;
end $$;

revoke all on function public.get_sefaz_certificate_status(uuid),public.replace_sefaz_certificate(uuid,uuid,text,timestamptz,timestamptz,text,text,text),
 public.get_sefaz_certificate_material(uuid),public.set_sefaz_automation(uuid,boolean,boolean,boolean,boolean,text,text,text,text[]),
 public.record_sefaz_connection_test(uuid,text,boolean,text,text),public.list_sefaz_history(uuid),
 public.enqueue_sefaz_lookup(uuid,text),public.get_sefaz_lookup_status(uuid),public.read_sefaz_job(uuid),
 public.claim_sefaz_job(uuid),public.claim_due_sefaz_jobs(),public.queue_sefaz_manifestation(uuid,text,text),public.read_sefaz_manifestation(uuid,text,text),
 public.update_sefaz_manifestation(uuid,text,text,text,timestamptz,text,text,text),
  public.can_send_sefaz_manifestation(uuid,text,text,text),
 public.list_sefaz_confirmation_candidates(uuid),public.approve_sefaz_confirmation(uuid,text),public.claim_due_sefaz_manifestations(),
 public.update_sefaz_job(uuid,text,integer,timestamptz,text,text,text,uuid),public.import_sefaz_invoice_xml(text,uuid) from public,anon,authenticated;
grant execute on function public.get_sefaz_certificate_status(uuid),
 public.set_sefaz_automation(uuid,boolean,boolean,boolean,boolean,text,text,text,text[]),
 public.record_sefaz_connection_test(uuid,text,boolean,text,text),public.list_sefaz_history(uuid),
 public.enqueue_sefaz_lookup(uuid,text),public.get_sefaz_lookup_status(uuid) to authenticated;
grant execute on function public.get_sefaz_certificate_material(uuid),public.read_sefaz_job(uuid),
 public.replace_sefaz_certificate(uuid,uuid,text,timestamptz,timestamptz,text,text,text),
 public.claim_sefaz_job(uuid),public.claim_due_sefaz_jobs(),public.queue_sefaz_manifestation(uuid,text,text),public.read_sefaz_manifestation(uuid,text,text),
 public.update_sefaz_manifestation(uuid,text,text,text,timestamptz,text,text,text),
  public.can_send_sefaz_manifestation(uuid,text,text,text),
 public.claim_due_sefaz_manifestations(),
 public.update_sefaz_job(uuid,text,integer,timestamptz,text,text,text,uuid),public.import_sefaz_invoice_xml(text,uuid) to service_role;
grant execute on function public.list_sefaz_confirmation_candidates(uuid),public.approve_sefaz_confirmation(uuid,text) to authenticated;
