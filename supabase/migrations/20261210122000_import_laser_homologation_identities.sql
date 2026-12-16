create function public.homologation_identities()
returns table(account_id uuid, username text, profile_role text)
language sql immutable set search_path='' as $$
 values
 ('246c33e6-dc38-4d2d-b80e-eaeea6085018'::uuid,'eduardo.vendas','vendedor'),
 ('fa473b03-d087-4ec9-8510-dbc51b8a4776'::uuid,'eduardo.compras','comprador'),
 ('356f53c2-3240-4386-aa0f-08c769044d89'::uuid,'eduardo.conferencia','conferente')
$$;

create function public.guard_homologation_identity()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.homologation_identities() a
  where ((lower(new.email) is not distinct from (a.username||'@login.importlaser.invalid')) <>
   (new.id=a.account_id)))
 then
  raise exception 'Alias de homologacao reservado';
 end if;
 return new;
end $$;

create function public.attach_homologation_profile()
returns trigger language plpgsql security definer set search_path='' as $$
declare account record;
begin
 select * into account from public.homologation_identities() where account_id=new.id;
 if not found or new.email_confirmed_at is null or
  new.raw_app_meta_data->>'import_laser_account' is distinct from 'eduardo-homologation-v1'
 then return new;
 end if;
 insert into public.user_profiles(id,username,full_name,role)
 values(new.id,account.username,'Eduardo',account.profile_role)
 on conflict(id) do nothing;
 if account.profile_role='vendedor' and not exists(
  select 1 from public.salespeople where user_id=new.id
 ) then
  insert into public.salespeople(name,user_id) values('Eduardo (homologação)',new.id);
 end if;
 return new;
end $$;

revoke all on function public.homologation_identities(),public.guard_homologation_identity(),
 public.attach_homologation_profile() from public,anon,authenticated;
grant execute on function public.homologation_identities() to service_role;

create trigger import_laser_guard_homologation_identity
before insert or update of id,email on auth.users
for each row execute function public.guard_homologation_identity();

create trigger import_laser_attach_homologation_profile
after insert or update of raw_app_meta_data,email_confirmed_at on auth.users
for each row execute function public.attach_homologation_profile();
