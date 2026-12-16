create or replace function public.provision_invited_account()
returns trigger language plpgsql security definer set search_path='' as $$
declare invitation public.account_invite_requests%rowtype;
begin
 if new.raw_user_meta_data->>'importlaser_invite' is null then return new; end if;
 delete from public.account_invite_requests
 where nonce::text=new.raw_user_meta_data->>'importlaser_invite'
  and email=lower(new.email) and expires_at>now()
 returning * into invitation;
 if not found then raise exception 'Solicitação de cadastro inválida ou expirada'; end if;
 if not exists(select 1 from public.user_profiles p join auth.users u on u.id=p.id
  where p.id=invitation.actor and p.is_active and p.role='administrador'
   and (not p.managed_invite or coalesce(u.encrypted_password,'')<>''))
  or exists(select 1 from unnest(invitation.companies) as selected(id) where not exists (
   select 1 from public.companies c where c.id=selected.id and c.is_active
  ))
 then raise exception 'Permissões ou empresas mudaram durante o convite'; end if;
 -- Auth Admin may generate a random password. Keep managed accounts pending until the recipient sets one.
 update auth.users set encrypted_password=null where id=new.id and encrypted_password is not null;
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
