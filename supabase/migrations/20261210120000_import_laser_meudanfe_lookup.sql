create table sefaz_private.meudanfe_attempts (
 id bigint generated always as identity primary key,
 company_id uuid not null references public.companies,
 access_key text not null,
 requested_by uuid not null,
 started_at timestamptz not null default clock_timestamp()
);
alter table sefaz_private.meudanfe_attempts enable row level security;
create index meudanfe_attempts_key_idx on sefaz_private.meudanfe_attempts(access_key, started_at desc);
create index meudanfe_attempts_recent_idx on sefaz_private.meudanfe_attempts(started_at desc);

create function public.reserve_meudanfe_lookup(target_company uuid, target_access_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 existing public.invoices;
 expected_digit integer;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador')
  or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para consulta fiscal' using errcode='42501';
 end if;
 if target_access_key is null or target_access_key !~ '^[0-9]{20}55[0-9]{22}$' then
  raise exception 'Informe uma chave numerica de NF-e modelo 55';
 end if;
 select (11-sum(substring(target_access_key from n for 1)::integer*(2+(43-n)%8))%11)::integer
 into expected_digit from generate_series(1,43) n;
 if right(target_access_key,1)::integer <> (case when expected_digit>=10 then 0 else expected_digit end) then
  raise exception 'Digito verificador invalido';
 end if;

 perform pg_advisory_xact_lock(828318201);
 select * into existing from public.invoices where access_key=target_access_key;
 if found then
  if existing.company_id is distinct from target_company then
   raise exception 'Chave cadastrada fora da empresa autorizada' using errcode='42501';
  end if;
  return jsonb_build_object('invoice_id',existing.id);
 end if;
 if exists(select 1 from sefaz_private.meudanfe_attempts
  where access_key=target_access_key and started_at>clock_timestamp()-interval '5 minutes') then
  return jsonb_build_object('status','cooldown');
 end if;
 if exists(select 1 from sefaz_private.meudanfe_attempts
  where started_at>clock_timestamp()-interval '2 seconds')
  or (select count(*) from sefaz_private.meudanfe_attempts
  where started_at>clock_timestamp()-interval '24 hours')>=100 then
  return jsonb_build_object('status','rate_limited');
 end if;
 insert into sefaz_private.meudanfe_attempts(company_id,access_key,requested_by)
 values(target_company,target_access_key,auth.uid());
 return jsonb_build_object('status','reserved');
end $$;

create function public.import_meudanfe_xml(source text,target_company uuid,target_access_key text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 doc xml;
 document_id text;
 protocol_key text;
 protocol_status text;
 invoice_key uuid;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador')
  or not public.has_company_access(target_company) then
  raise exception 'Perfil sem permissao para consulta fiscal' using errcode='42501';
 end if;
 if source is null or octet_length(source)>10485760 or source ~* '<![[:space:]]*(doctype|entity)' then
  raise exception 'XML invalido';
 end if;
 doc:=xmlparse(document source);
 select id, key, status into strict document_id,protocol_key,protocol_status
 from xmltable(xmlnamespaces('http://www.portalfiscal.inf.br/nfe' as n),
  '/n:nfeProc' passing doc columns id text path 'n:NFe/n:infNFe/@Id',
  key text path 'n:protNFe/n:infProt/n:chNFe', status text path 'n:protNFe/n:infProt/n:cStat');
 if target_access_key is null or document_id is distinct from ('NFe'||target_access_key)
  or protocol_key is distinct from target_access_key or coalesce(protocol_status,'') not in ('100','150') then
  raise exception 'XML completo com protocolo de autorizacao e chave correspondente exigido';
 end if;

 begin
  invoice_key:=public.import_invoice_xml(source,target_company);
 exception when unique_violation then
  select id into invoice_key from public.invoices
   where access_key=target_access_key and company_id=target_company;
  if invoice_key is null then raise; end if;
 end;
 return invoice_key;
end $$;

revoke all on function public.reserve_meudanfe_lookup(uuid,text),
 public.import_meudanfe_xml(text,uuid,text) from public,anon;
grant execute on function public.reserve_meudanfe_lookup(uuid,text),
 public.import_meudanfe_xml(text,uuid,text) to authenticated;
