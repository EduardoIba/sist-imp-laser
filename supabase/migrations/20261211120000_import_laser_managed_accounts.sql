alter table public.user_profiles add column managed_invite boolean not null default false;

create function public.list_managed_accounts()
returns table(id uuid, full_name text, username text, email text, role text, is_active boolean,
 invite_pending boolean, email_confirmed boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 return query
 select p.id,p.full_name,p.username,
  case when lower(u.email) not like '%@login.importlaser.invalid' then u.email::text end,
  p.role,p.is_active,p.managed_invite and coalesce(u.encrypted_password,'')='',
  u.email_confirmed_at is not null
 from public.user_profiles p join auth.users u on u.id=p.id
 order by p.full_name,p.id;
end $$;

create function public.update_managed_account(target uuid, account_name text, active boolean)
returns void language plpgsql security definer set search_path='' as $$
declare account public.user_profiles%rowtype;
begin
 -- Serialize administrator status changes and recheck authority after waiting.
 perform pg_advisory_xact_lock(463860138);
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 if (account_name is null and active is null) or
  (account_name is not null and (btrim(account_name)='' or length(btrim(account_name)) > 160)) then
  raise exception 'Informe um nome válido ou a situação da conta';
 end if;
 select * into account from public.user_profiles where id=target for update;
 if not found then raise exception 'Conta não encontrada'; end if;
 if not active and (target=auth.uid() or (
  account.role='administrador' and not exists (
   select 1 from public.user_profiles p join auth.users u on u.id=p.id
   where p.role='administrador' and p.is_active and p.id<>target
    and (not p.managed_invite or coalesce(u.encrypted_password,'')<>'')
  )
 )) then
  raise exception 'Mantenha o administrador atual ativo';
 end if;
 update public.user_profiles
 set full_name=coalesce(btrim(account_name),account.full_name),
  is_active=coalesce(active,account.is_active),updated_at=now()
 where id=target and (full_name,is_active) is distinct from
  (coalesce(btrim(account_name),account.full_name),coalesce(active,account.is_active));
end $$;

revoke all on function public.list_managed_accounts(),public.update_managed_account(uuid,text,boolean)
 from public,anon;
grant execute on function public.list_managed_accounts(),public.update_managed_account(uuid,text,boolean)
 to authenticated;

-- Existing JWTs must respect account status on policies that previously checked only ownership.
alter policy memberships_read_self_or_admin on public.company_memberships
 using(public.current_profile_role() is not null and
  (user_id=auth.uid() or public.current_profile_role()='administrador'));
alter policy read_allowed on public.user_profiles
 using(public.current_profile_role() is not null and
  (id=auth.uid() or public.current_profile_role()='administrador'));

create or replace function public.current_profile_role()
returns text language sql stable security definer set search_path='' as $$
 select p.role from public.user_profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and p.is_active
  and (not p.managed_invite or coalesce(u.encrypted_password,'')<>'')
$$;

create or replace function public.has_company_access(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select case public.current_profile_role()
  when 'administrador' then true
  else public.current_profile_role() is not null and exists(
   select 1 from public.company_memberships m join public.companies c on c.id=m.company_id
   where m.user_id=auth.uid() and m.company_id=target and c.is_active
  )
 end
$$;

create function public.add_managed_memberships(target uuid, company_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare company_key uuid;
begin
 if public.current_profile_role() is distinct from 'administrador' then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 if coalesce(cardinality(company_ids),0)=0 then raise exception 'Selecione empresas'; end if;
 perform 1 from public.user_profiles where id=target and is_active for update;
 if not found then raise exception 'Usuário ativo não encontrado'; end if;
 for company_key in select distinct unnest(company_ids) loop
  if not exists(select 1 from public.company_memberships where user_id=target and company_id=company_key) then
   perform public.set_company_membership(target,company_key,true,false);
  end if;
 end loop;
end $$;

revoke all on function public.add_managed_memberships(uuid,uuid[]) from public,anon;
grant execute on function public.add_managed_memberships(uuid,uuid[]) to authenticated;

create table public.account_invite_requests (
 nonce uuid primary key,
 actor uuid not null,
 username text not null,
 email text not null,
 full_name text not null,
 role text not null,
 companies uuid[] not null,
 expires_at timestamptz not null default now()+interval '5 minutes'
);
alter table public.account_invite_requests enable row level security;
revoke all on public.account_invite_requests from public,anon,authenticated;

create function public.stage_account_invite(
 request_actor uuid, invite_nonce uuid, account_username text, account_email text, account_name text,
 account_role text, company_ids uuid[]
) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.user_profiles p join auth.users u on u.id=p.id
  where p.id=request_actor and p.is_active and p.role='administrador'
   and (not p.managed_invite or coalesce(u.encrypted_password,'')<>'')
 ) then
  raise exception 'Perfil sem permissão' using errcode='42501';
 end if;
 if account_username is null or account_username !~ '^[a-z0-9][a-z0-9._-]{0,62}[a-z0-9]$'
  or account_email is null or account_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  or account_email like '%@login.importlaser.invalid'
  or nullif(btrim(account_name),'') is null or length(btrim(account_name)) > 160
  or account_role is null or account_role not in ('vendedor','comprador','conferente','administrador')
  or coalesce(cardinality(company_ids),0)=0
  or exists(select 1 from unnest(company_ids) as selected(id) where not exists (
   select 1 from public.companies c where c.id=selected.id and c.is_active
  ))
 then raise exception 'Confira os dados da conta e selecione empresas ativas'; end if;
 if exists(select 1 from public.user_profiles where username=account_username) then
  raise exception 'Nome de usuário já cadastrado';
 end if;
 if exists(select 1 from auth.users where lower(email)=account_email) then
  raise exception 'E-mail já cadastrado. Vincule a conta existente';
 end if;
 delete from public.account_invite_requests where expires_at < now();
 insert into public.account_invite_requests(nonce,actor,username,email,full_name,role,companies)
 values(invite_nonce,request_actor,account_username,account_email,btrim(account_name),account_role,company_ids);
end $$;

create function public.provision_invited_account()
returns trigger language plpgsql security definer set search_path='' as $$
declare invitation public.account_invite_requests%rowtype;
begin
 if new.raw_user_meta_data->>'importlaser_invite' is null then return new; end if;
 delete from public.account_invite_requests
 where nonce::text=new.raw_user_meta_data->>'importlaser_invite'
  and email=lower(new.email) and expires_at>now()
 returning * into invitation;
 if not found then return new; end if;
 if not exists(select 1 from public.user_profiles p join auth.users u on u.id=p.id
  where p.id=invitation.actor and p.is_active and p.role='administrador'
   and (not p.managed_invite or coalesce(u.encrypted_password,'')<>''))
  or exists(select 1 from unnest(invitation.companies) as selected(id) where not exists (
   select 1 from public.companies c where c.id=selected.id and c.is_active
  ))
 then raise exception 'Permissões ou empresas mudaram durante o convite'; end if;
 insert into public.user_profiles(id,username,full_name,role,managed_invite)
 values(new.id,invitation.username,invitation.full_name,invitation.role,true);
 insert into public.company_memberships(user_id,company_id,granted_by)
 select new.id,id,invitation.actor from (select distinct unnest(invitation.companies) id) companies;
 insert into public.audit_logs(user_id,entity_type,entity_id,action,new_data,reason)
 values(invitation.actor,'user_profiles',new.id,'INSERT',
  jsonb_build_object('username',invitation.username,'role',invitation.role,'companies',invitation.companies),
  'Conta criada por convite');
 return new;
end $$;

create trigger provision_importlaser_invite after insert on auth.users
 for each row execute function public.provision_invited_account();

create function public.lookup_account_login(account_username text)
returns text language sql stable security definer set search_path='' as $$
 select u.email from auth.users u join public.user_profiles p on p.id=u.id
 where p.username=account_username and p.is_active;
$$;

revoke all on function public.stage_account_invite(uuid,uuid,text,text,text,text,uuid[]),
 public.provision_invited_account(),public.lookup_account_login(text) from public,anon,authenticated;
grant execute on function public.stage_account_invite(uuid,uuid,text,text,text,text,uuid[]) to service_role;
grant execute on function public.lookup_account_login(text) to service_role;

create or replace function public.get_invoice_xml(note_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare company_key uuid; profile_role text := public.current_profile_role();
begin
 if coalesce(profile_role,'') not in ('conferente','administrador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 select company_id into strict company_key from public.invoices where id=note_id;
 if not public.has_company_access(company_key) and not (company_key is null and profile_role='conferente') then
  raise exception 'Empresa sem permissao' using errcode='42501';
 end if;
 return (select source from public.invoice_xml_sources where invoice_id=note_id);
end $$;

create or replace function public.cancel_seller_request(target uuid)
returns void language plpgsql security definer set search_path='' as $$
declare profile_role text := public.current_profile_role();
begin
 if coalesce(profile_role,'') not in ('vendedor','comprador','administrador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 perform set_config('app.lot_request_action','request_cancel',true);
 update public.purchase_requests r set status='cancelled',updated_at=now()
 where r.id=target and r.status='open'
 and (profile_role in ('comprador','administrador') or r.created_by=auth.uid())
 and (r.company_id is null or public.has_company_access(r.company_id))
 and (r.batch_id is null or exists(select 1 from public.purchase_batches b where b.id=r.batch_id and b.status='open'));
 if not found then raise exception 'Solicitacao indisponivel para cancelamento'; end if;
end $$;
