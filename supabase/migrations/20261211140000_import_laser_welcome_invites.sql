create function public.keep_managed_invite_pending()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 -- Auth can set a temporary password while accepting an invitation, before confirming the email.
 -- Managed access starts only after the verified recipient chooses a password.
 if old.email_confirmed_at is null and new.email_confirmed_at is null
  and coalesce(old.encrypted_password,'')='' and coalesce(new.encrypted_password,'')<>''
  and exists(select 1 from public.user_profiles where id=old.id and managed_invite)
 then
  new.encrypted_password := null;
 end if;
 return new;
end $$;

revoke all on function public.keep_managed_invite_pending() from public,anon,authenticated;

create trigger keep_importlaser_invite_pending
 before update of encrypted_password on auth.users
 for each row execute function public.keep_managed_invite_pending();
