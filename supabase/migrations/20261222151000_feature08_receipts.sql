-- One provider account per project. Never expose the source or the lease via PostgREST.
create table sefaz_private.meudanfe_state(
 access_key text primary key, company_id uuid not null references public.companies,
 attempt_id bigint references sefaz_private.meudanfe_attempts, owner uuid, lease_until timestamptz,
 phase text not null, version bigint not null default 0, put_at timestamptz, received_at timestamptz,
 source text, receipt bytea, expires_at timestamptz, updated_at timestamptz not null default clock_timestamp()
);
create index meudanfe_expiration on sefaz_private.meudanfe_state(expires_at) where source is not null;
create table sefaz_private.fiscal_events(
 id bigint generated always as identity primary key, operation_id uuid not null, key_ref bytea,
 company_id uuid not null references public.companies, actor uuid not null,
 attempt_id bigint references sefaz_private.meudanfe_attempts,
 stage text not null, result text not null, cost text not null default 'none'
 check(cost in ('none','possible','uncertain','confirmed')), occurred_at timestamptz not null default clock_timestamp()
);
alter table sefaz_private.meudanfe_state enable row level security;
alter table sefaz_private.fiscal_events enable row level security;
revoke all on sefaz_private.meudanfe_state,sefaz_private.fiscal_events from public,anon,authenticated;

-- Without a scheduled cleanup, only the receipt is stored. Reconciliation uses GET.
create function sefaz_private.cache_enabled() returns boolean language sql stable set search_path='' as $$select false$$;
do $setup$
begin
 if exists(select from pg_extension where extname='pg_cron') then
  perform cron.schedule('feature08-expire','*/5 * * * *',
   'update sefaz_private.meudanfe_state set source=null where source is not null and expires_at<=clock_timestamp()');
  execute 'create or replace function sefaz_private.cache_enabled() returns boolean language sql stable set search_path='''' as $body$select exists(select from cron.job where jobname=''feature08-expire'' and active)$body$';
 end if;
end $setup$;

create function sefaz_private.submit_fiscal(payload text,target_company uuid,k text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s sefaz_private.meudanfe_state; op uuid:=gen_random_uuid(); note uuid; err text; channel text:='upload'; declared_key text:=k; ref bytea;
begin
 if auth.uid() is null or coalesce(public.current_profile_role(),'') not in ('administrador','conferente')
  or not public.has_company_access(target_company)
  or not exists(select from public.companies where id=target_company and is_active) then raise sqlstate '42501'; end if;
 if k is not null then
  channel:='edge';
  if k !~ '^[0-9]{20}55[0-9]{22}$' then raise sqlstate 'F0807'; end if;
  select id into note from public.invoices where access_key=k and company_id=target_company;
  if found then return jsonb_build_object('invoice_id',note); end if;
  select * into s from sefaz_private.meudanfe_state where access_key=k and company_id=target_company for update;
  if payload is null then
   if s.source is null or s.expires_at is null or s.expires_at<=clock_timestamp() then return jsonb_build_object('status','miss'); end if;
   payload:=s.source;
  elsif s.receipt is distinct from sha256(convert_to(payload,'UTF8')) or s.received_at is null then
   raise sqlstate '42501';
  end if;
 end if;
 -- Audit only. Never use a declared identifier to authorize or select an invoice.
 if k is null and octet_length(payload)<=10485760 and payload !~* '<![[:space:]]*(doctype|entity)' then
  begin
   select substring(x.id from '^NFe([0-9]{44})$') into strict declared_key
    from xmltable(xmlnamespaces('http://www.portalfiscal.inf.br/nfe' as n),
    '/n:nfeProc/n:NFe/n:infNFe | /n:NFe/n:infNFe' passing xmlparse(document payload)
    columns id text path '@Id') x;
  exception when data_exception or no_data_found or too_many_rows then declared_key:=null;
  end;
 end if;
 ref:=sha256(convert_to(target_company::text||declared_key,'UTF8'));
 insert into sefaz_private.fiscal_events(operation_id,company_id,actor,attempt_id,stage,result,key_ref)
 values(op,target_company,auth.uid(),s.attempt_id,'import','started',ref);
 begin
  note:=sefaz_private.import_checked(payload,target_company,k,channel);
 exception when others then
  err:=case when sqlstate like 'F08%' or sqlstate='42501' then sqlstate else 'internal' end;
 end;
 if k is not null then
  update sefaz_private.meudanfe_state set phase=case when err is null then 'imported' else 'rejected' end,
   source=case when err in ('F0802','F0803','internal') then source end,
   owner=null,lease_until=null,version=version+1,updated_at=clock_timestamp()
  where access_key=k and company_id=target_company;
 end if;
 insert into sefaz_private.fiscal_events(operation_id,company_id,actor,attempt_id,stage,result,key_ref)
 values(op,target_company,auth.uid(),s.attempt_id,'import',coalesce(err,'imported'),ref);
 if err is not null then return jsonb_build_object('code',err,'reference',op); end if;
 return jsonb_build_object('invoice_id',note);
end $$;
create function public.submit_invoice_xml(source text,target_company uuid) returns jsonb
language sql security definer set search_path='' as $$
 select sefaz_private.submit_fiscal(source,target_company,null)
$$;
create function public.reprocess_meudanfe(target_company uuid,target_access_key text,source text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if target_access_key is null then raise sqlstate 'F0807'; end if;
 return sefaz_private.submit_fiscal(source,target_company,target_access_key);
end $$;
revoke all on function sefaz_private.submit_fiscal(text,uuid,text),sefaz_private.cache_enabled(),
 public.submit_invoice_xml(text,uuid),public.reprocess_meudanfe(uuid,text,text) from public,anon,authenticated;
grant execute on function public.submit_invoice_xml(text,uuid),public.reprocess_meudanfe(uuid,text,text) to authenticated;
