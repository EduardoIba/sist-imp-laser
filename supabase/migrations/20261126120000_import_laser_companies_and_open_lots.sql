create function public.is_valid_cnpj(document text)
returns boolean language plpgsql immutable set search_path='' as $$
declare digits text:=coalesce(document,''); weights integer[]; total integer; remainder integer; first_digit integer; second_digit integer; i integer;
begin
 if digits !~ '^[0-9]{14}$' or digits ~ '^([0-9])\1{13}$' then return false; end if;
 weights:=array[5,4,3,2,9,8,7,6,5,4,3,2]; total:=0;
 for i in 1..12 loop total:=total+substring(digits from i for 1)::integer*weights[i]; end loop;
 remainder:=total%11; first_digit:=case when remainder<2 then 0 else 11-remainder end;
 if substring(digits from 13 for 1)::integer<>first_digit then return false; end if;
 weights:=array[6,5,4,3,2,9,8,7,6,5,4,3,2]; total:=0;
 for i in 1..13 loop total:=total+substring(digits from i for 1)::integer*weights[i]; end loop;
 remainder:=total%11; second_digit:=case when remainder<2 then 0 else 11-remainder end;
 return substring(digits from 14 for 1)::integer=second_digit;
end $$;
revoke all on function public.is_valid_cnpj(text) from public,anon,authenticated;

create table public.companies (
 id uuid primary key default gen_random_uuid(),
 legal_name text not null,
 cnpj text not null unique check(public.is_valid_cnpj(cnpj)),
 is_active boolean not null default true,
 created_by uuid not null references public.user_profiles,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.company_memberships (
 user_id uuid not null references public.user_profiles,
 company_id uuid not null references public.companies,
 is_default boolean not null default false,
 granted_by uuid not null references public.user_profiles,
 granted_at timestamptz not null default now(),
 primary key(user_id,company_id)
);

create unique index company_memberships_one_default
 on public.company_memberships(user_id) where is_default;

alter table public.companies enable row level security;
alter table public.company_memberships enable row level security;
revoke all on public.companies,public.company_memberships from public,anon,authenticated;

alter table public.user_profiles drop constraint if exists user_profiles_role_check;
alter table public.user_profiles add constraint user_profiles_role_check
 check(role in ('comprador','conferente','vendedor','administrador'));

create unique index salespeople_user_id_unique
 on public.salespeople(user_id) where user_id is not null;

alter table public.purchase_batches
 add column company_id uuid references public.companies,
 add column closed_at timestamptz,
 add column closed_by uuid references public.user_profiles;

alter table public.purchase_batches drop constraint if exists purchase_batches_status_check;
alter table public.purchase_batches add constraint purchase_batches_status_check
 check(status in ('open','confirmed','archived'));

alter table public.purchase_requests alter column batch_id drop not null;
alter table public.purchase_requests
 add column company_id uuid references public.companies,
 add column created_by uuid references public.user_profiles;

alter table public.invoices add column company_id uuid references public.companies;

create unique index purchase_batches_one_open_per_supplier_company
 on public.purchase_batches(company_id,supplier_id)
 where status='open' and company_id is not null and supplier_id is not null;

create index purchase_requests_company_priority
 on public.purchase_requests(company_id,supplier_id,product_id,batch_id,created_at,id)
 where status='open';

create function public.preserve_purchase_request_created_at()
returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
  new.created_at := old.created_at;
 end if;
 return new;
end $$;

revoke all on function public.preserve_purchase_request_created_at() from public,anon,authenticated;
create trigger preserve_purchase_request_created_at
 before update on public.purchase_requests
 for each row execute function public.preserve_purchase_request_created_at();

create function public.validate_purchase_request_company()
returns trigger language plpgsql set search_path='' as $$
declare batch_company uuid;
begin
 if new.batch_id is null then
  if new.company_id is null then raise exception 'Informe a empresa da solicitação'; end if;
  return new;
 end if;
 select company_id into strict batch_company from public.purchase_batches where id=new.batch_id;
 if new.company_id is distinct from batch_company then
  raise exception 'Solicitação e lote devem pertencer à mesma empresa';
 end if;
 return new;
end $$;

revoke all on function public.validate_purchase_request_company() from public,anon,authenticated;
create trigger validate_purchase_request_company
 before insert or update of batch_id,company_id on public.purchase_requests
 for each row execute function public.validate_purchase_request_company();
