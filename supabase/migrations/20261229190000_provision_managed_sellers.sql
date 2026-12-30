-- A managed seller needs an operational salesperson record to create requests.
create function public.ensure_managed_seller(target_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 profile public.user_profiles%rowtype;
begin
 select * into profile from public.user_profiles where id=target_user;
 if not found or profile.role<>'vendedor' or profile.managed_invite is not true then return; end if;
 if exists(select 1 from public.salespeople where user_id=target_user) then return; end if;

 -- Keep historical salespeople unclaimed until an administrator links them explicitly.
 insert into public.salespeople(name,user_id)
 values(
  case when exists(select 1 from public.salespeople where name=profile.full_name)
   then profile.full_name||' ('||profile.username||' - '||left(target_user::text,8)||')'
   else profile.full_name end,
  target_user
 );
end $$;

create function public.provision_managed_seller()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform public.ensure_managed_seller(new.id);
 return new;
end $$;

create trigger provision_managed_seller_after_profile
after insert on public.user_profiles
for each row when (new.role='vendedor' and new.managed_invite)
execute function public.provision_managed_seller();

-- Repair seller invites created before this migration.
do $$
declare seller record;
begin
 for seller in
  select p.id from public.user_profiles p
  where p.role='vendedor' and p.managed_invite
   and not exists(select 1 from public.salespeople s where s.user_id=p.id)
 loop
  perform public.ensure_managed_seller(seller.id);
 end loop;
end $$;

revoke all on function public.ensure_managed_seller(uuid),public.provision_managed_seller()
from public,anon,authenticated;
