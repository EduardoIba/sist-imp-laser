-- Keep the existing permission, check digit, cooldown and project-wide quota checks.
alter function public.reserve_meudanfe_lookup(uuid,text) set schema sefaz_private;
revoke all on function sefaz_private.reserve_meudanfe_lookup(uuid,text) from public,anon,authenticated;

-- Claim the lease in the reservation transaction. Only the backend can advance it.
create function public.reserve_meudanfe_lookup(target_company uuid,target_access_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; s sefaz_private.meudanfe_state; aid bigint; token uuid:=gen_random_uuid(); initial boolean;
begin
 if not exists(select from public.companies where id=target_company and is_active)
  or not public.has_company_access(target_company) or auth.uid() is null
  or coalesce(public.current_profile_role(),'') not in ('administrador','conferente') then raise sqlstate '42501'; end if;
 if target_access_key is null or target_access_key !~ '^[0-9]{20}55[0-9]{22}$' then raise sqlstate 'F0807'; end if;
 perform pg_advisory_xact_lock(828318201);
 select * into s from sefaz_private.meudanfe_state where access_key=target_access_key for update;
 if found and s.company_id=target_company and s.source is not null and s.expires_at>clock_timestamp() then
  return jsonb_build_object('status','cached');
 end if;
 begin
  r:=sefaz_private.reserve_meudanfe_lookup(target_company,target_access_key);
 exception when raise_exception then raise sqlstate 'F0807';
 end;
 if r->>'status' is distinct from 'reserved' then return r; end if;
 select id into strict aid from sefaz_private.meudanfe_attempts where access_key=target_access_key order by id desc limit 1;
 initial:=s.access_key is null and not exists(select from sefaz_private.meudanfe_attempts where access_key=target_access_key and id<>aid);
 insert into sefaz_private.meudanfe_state as current_state(access_key,company_id,attempt_id,owner,phase,lease_until)
 values(target_access_key,target_company,aid,token,case when initial then 'initial' else 'read' end,clock_timestamp()+interval '60 seconds')
 on conflict(access_key) do update set
  company_id=excluded.company_id,attempt_id=aid,owner=token,phase='read',lease_until=excluded.lease_until,
  source=null,receipt=null,expires_at=null,version=current_state.version+1,updated_at=clock_timestamp()
 returning * into s;
 insert into sefaz_private.fiscal_events(operation_id,company_id,actor,attempt_id,stage,result)
 values(token,target_company,auth.uid(),aid,'lookup',s.phase);
 return r||jsonb_build_object('attempt_id',aid,'owner',token,'version',s.version,'mode',s.phase);
end $$;

create function public.advance_meudanfe(target_attempt bigint,target_owner uuid,expected_version bigint,event text,payload text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s sefaz_private.meudanfe_state; a sefaz_private.meudanfe_attempts;
 charge text:='none'; doc xml; retain boolean:=false; stale constant jsonb:='{"phase":"stale"}';
begin
 select * into strict a from sefaz_private.meudanfe_attempts where id=target_attempt;
 select * into s from sefaz_private.meudanfe_state where access_key=a.access_key for update;
 if not found or s.attempt_id is distinct from target_attempt or s.owner is null or s.owner is distinct from target_owner
  or s.version is distinct from expected_version or s.lease_until<=clock_timestamp()
  or s.phase not in ('initial','read','sent') then return stale; end if;
 if not exists(select from public.user_profiles p join public.companies c on c.id=a.company_id and c.is_active
  where p.id=a.requested_by and p.is_active and (p.role='administrador' or
  (p.role='conferente' and exists(select from public.company_memberships where user_id=p.id and company_id=c.id))))
 then raise sqlstate '42501'; end if;
 if event='send' then
  perform pg_advisory_xact_lock(hashtextextended(a.access_key,8));
  if s.phase<>'initial' or s.put_at is not null or s.received_at is not null
   or exists(select from public.invoices where access_key=a.access_key) then return stale; end if;
  s.phase:='sent'; s.put_at:=clock_timestamp(); charge:='possible';
 elsif event='received' and payload is not null then
  s.phase:='received'; s.received_at:=clock_timestamp();
  s.receipt:=sha256(convert_to(payload,'UTF8'));
  if octet_length(payload)<=10485760 and payload !~* '<![[:space:]]*(doctype|entity)' and sefaz_private.cache_enabled() then
   begin
    doc:=xmlparse(document payload);
    select count(*)=1 and bool_and(x.id='NFe'||s.access_key and x.k=s.access_key and x.status in ('100','150')
      and x.dest=(select cnpj from public.companies where id=s.company_id and is_active))
    into retain from xmltable(xmlnamespaces('http://www.portalfiscal.inf.br/nfe' as n),
     '/n:nfeProc' passing doc columns id text path 'n:NFe/n:infNFe/@Id',dest text path 'n:NFe/n:infNFe/n:dest/n:CNPJ',
     k text path 'n:protNFe/n:infProt/n:chNFe',status text path 'n:protNFe/n:infProt/n:cStat') x;
   exception when data_exception then retain:=false;
   end;
  end if;
 elsif event='failed' then
  s.phase:='failed';
  if s.put_at is not null then charge:='uncertain'; end if;
 else return stale;
 end if;
 update sefaz_private.meudanfe_state set phase=s.phase,put_at=s.put_at,received_at=s.received_at,receipt=s.receipt,
  source=case when retain then payload end,expires_at=case when retain then clock_timestamp()+interval '24 hours' end,
  updated_at=clock_timestamp(),version=version+1 where access_key=a.access_key;
 insert into sefaz_private.fiscal_events(operation_id,company_id,actor,attempt_id,stage,result,cost)
 values(target_owner,a.company_id,a.requested_by,a.id,'lookup',s.phase,charge);
 return jsonb_build_object('phase',s.phase,'version',s.version+1);
end $$;
revoke all on function public.reserve_meudanfe_lookup(uuid,text),public.advance_meudanfe(bigint,uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.reserve_meudanfe_lookup(uuid,text) to authenticated;
grant execute on function public.advance_meudanfe(bigint,uuid,bigint,text,text) to service_role;
