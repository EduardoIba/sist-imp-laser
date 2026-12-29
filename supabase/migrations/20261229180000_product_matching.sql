-- Compare only. Preserve fiscal and commercial originals and all existing quantity checks.
create function public.product_comparison_text(value text) returns text
language plpgsql immutable strict set search_path='' as $$
declare
 t text:=upper(translate(value,'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç‐‑‒–—','AAAAEEIOOOUCAAAAEEIOOOUC-----'));
begin
 t:=btrim(regexp_replace(t,'\s+',' ','g'));
 if t ~ '^CART(UCHO)?\.? DE TONER\M' then
  t:=regexp_replace(regexp_replace(t,'^CART(UCHO)?\.? DE ',' '),'\mC/ ','COM ','g');
 end if;
 t:=regexp_replace(btrim(t),'\m(CB|CE|TN)[ -]+([0-9]{3,5}[A-Z0-9]*)\M','\1\2','g');
 t:=regexp_replace(t,'\m([A-Z]+[0-9]{3,5})[ -]([AX])\M','\1\2','g');
 if t ~ '\mLAMINA\M' then t:=regexp_replace(t,'\mHP-?([0-9]{3,5})\M','HP \1','g'); end if;
 return regexp_replace(t,'^(TONER (HP )?)285A\M','\1CE285A');
end $$;
revoke all on function public.product_comparison_text(text) from public,anon,authenticated;

-- Do not let a second colour or a version disappear behind a shared reference.
create function public.match_attributes(a text,b text) returns boolean
language plpgsql immutable set search_path='' as $$
declare
 shade text;
 seen int:=0;
 terms text:=regexp_replace(a||' '||b,'\mC/',' ','g');
begin
 if a is null or b is null then return false; end if;
 foreach shade in array array['BLACK|PRETO|BK|K','CYAN|CIANO|CY|C','MAGENTA|MG|M','YELLOW|AMARELO|YL|Y',
  'VERDE|GREEN','LARANJA|ORANGE','BRANCO|BRANCA|WHITE','CINZA|GREY|GRAY','VERMELHO|RED','AZUL|BLUE',
  'ROSA|PINK','VIOLETA|VIOLET|ROXO|PURPLE','MARROM|BROWN','COLORIDO|COLORS|COLOR|CL|TRICOLOR'] loop
  if terms ~ ('\m('||shade||')\M') then seen:=seen+1; end if;
 end loop;
 if seen>1 then return false; end if;
 if (a ~ '\mLAMINA\M')<>(b ~ '\mLAMINA\M') then return false; end if;
 if a ~ '\mLAMINA\M' and ((a ~ '\mDB\M')<>(b ~ '\mDB\M') or (a ~ '\mWB\M')<>(b ~ '\mWB\M')) then return false; end if;
 return array(select distinct m[1] from regexp_matches(a,'\m(V[0-9]+)\M','g') m order by 1)
      = array(select distinct m[1] from regexp_matches(b,'\m(V[0-9]+)\M','g') m order by 1);
end $$;
revoke all on function public.match_attributes(text,text) from public,anon,authenticated;

alter function public.budget_compatible(text,text,text) rename to budget_compatible_before_matching;
create function public.budget_compatible(source_text text,requested text,code text)
returns boolean language sql immutable set search_path='' as $$
 select public.match_attributes(public.product_comparison_text(source_text),public.product_comparison_text(requested))
   and public.budget_compatible_before_matching(public.product_comparison_text(source_text),
 public.product_comparison_text(requested),code)
$$;
revoke all on function public.budget_compatible(text,text,text) from public,anon,authenticated;

alter function public.compatible_receiving_link(text,text,text) rename to receiving_before_matching;
create function public.compatible_receiving_link(fiscal text,requested text,supplier_code text)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 a text:=public.product_comparison_text(fiscal);
 b text:=public.product_comparison_text(requested);
 pattern text;
begin
 if not public.match_attributes(a,b) then return false; end if;
 foreach pattern in array array['\m(BROTHER|HP|EPSON|CANON|SAMSUNG|LEXMARK|XEROX|RICOH)\M',
 '\m(BYQUALY|PREMIUM|MULTILASER|ELGIN|MASTERPRINT|CHINAMATE)\M'] loop
  if pattern like '%BROTHER%' and a ~ '\mTINTA\M' and a ~ '\m(UNI|UNIVERSAL)\M' then continue; end if;
  if (select count(distinct m[1]) from regexp_matches(a||' '||b,pattern,'g') m)>1 then return false; end if;
 end loop;
 -- Incomplete reference only via the explicitly reviewed local link. Never infer other suffixes.
 if b ~ '^(TONER (HP )?)?CE285$' then
  if a ~ '^(PTC[- ])?TONER (COMPATIVEL )?(HP )?CE285A( DER [0-9])?$' then
   b:='TONER CE285A';
  elsif a !~ '\mCE285\M' then return false;
  end if;
 end if;
 return public.receiving_before_matching(a,b,supplier_code);
end $$;
revoke all on function public.compatible_receiving_link(text,text,text) from public,anon,authenticated;

-- Independent evidence. Operational IDs are provenance, never cascading references.
create table public.confirmed_product_matches (
 company_id uuid not null, supplier_id uuid not null, origin text not null check(origin in ('budget','inspection')),
 line_id uuid not null, request_id uuid not null, code text, original text not null, requested text not null,
 confirmed_by uuid not null, confirmed_at timestamptz not null default now(), revoked_at timestamptz,
 primary key(company_id,origin,supplier_id,line_id,request_id)
);
alter table public.confirmed_product_matches enable row level security;
revoke all on public.confirmed_product_matches from public,anon,authenticated;

create function public.capture_product_match() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='receiving_inspections' then
  insert into public.confirmed_product_matches(company_id,supplier_id,origin,line_id,request_id,code,original,requested,confirmed_by)
  select n.company_id,n.supplier_id,'inspection',i.id,r.id,i.supplier_product_code,i.description,
    r.original_product_description,new.confirmed_by
  from public.invoices n join public.invoice_items i on i.invoice_id=n.id
   join public.allocations a on a.invoice_item_id=i.id and a.inspection_id=new.id
   join public.purchase_requests r on r.id=a.purchase_request_id and r.company_id=n.company_id
  where n.id=new.invoice_id and a.local_link and a.allocated_quantity>0
   and public.compatible_receiving_link(i.description,r.original_product_description,i.supplier_product_code)
  on conflict do nothing;
 else
  insert into public.confirmed_product_matches(company_id,supplier_id,origin,line_id,request_id,code,original,requested,confirmed_by)
  select d.company_id,d.supplier_id,'budget',new.id,r.id,new.supplier_code,
   coalesce(new.corrected_description,new.description),r.original_product_description,new.decided_by
  from public.supplier_budgets d cross join lateral jsonb_array_elements(new.splits) part
   join public.purchase_requests r on r.id=(part->>'requestId')::uuid
  where d.id=new.budget_id and r.company_id=d.company_id and r.supplier_id=d.supplier_id
   and (part->>'quantity')::numeric>0 and public.budget_compatible(coalesce(new.corrected_description,new.description),
    r.original_product_description,new.supplier_code)
  on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function public.capture_product_match() from public,anon,authenticated;
create trigger remember_inspection after update of confirmed_plan on public.receiving_inspections
 for each row when (old.confirmed_plan is null and new.confirmed_plan is not null and new.status='completed' and new.confirmed_by is not null)
 execute function public.capture_product_match();
create trigger remember_budget after insert or update on public.supplier_budget_items
 for each row when (new.decision in ('accepted','corrected') and new.decided_by is not null and new.matched_request_id is not null)
 execute function public.capture_product_match();

create function public.association_memory(target_company uuid,source_kind text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor_role text:=public.current_profile_role();
begin
 if public.has_company_access(target_company) is not true or
   (actor_role='administrador' or (actor_role='comprador' and source_kind='budget')
   or (actor_role='conferente' and source_kind='inspection')) is not true then
   raise exception 'Sem acesso ao histórico de equivalências' using errcode='42501';
 end if;
 return (select coalesce(jsonb_agg(distinct jsonb_build_object('company_id',company_id,'supplier_id',supplier_id,
   'code',code,'original',original,'requested',requested)),'[]'::jsonb)
 from public.confirmed_product_matches where company_id=target_company and origin=source_kind and revoked_at is null);
end $$;
revoke all on function public.association_memory(uuid,text) from public,anon;
grant execute on function public.association_memory(uuid,text) to authenticated;

-- Seed only confirmed, still compatible evidence. Do not mutate the source documents.
insert into public.confirmed_product_matches(company_id,supplier_id,origin,line_id,request_id,code,original,requested,confirmed_by,confirmed_at)
select n.company_id,n.supplier_id,'inspection',i.id,r.id,i.supplier_product_code,i.description,
 r.original_product_description,h.confirmed_by,h.completed_at
from public.receiving_inspections h join public.invoices n on n.id=h.invoice_id
 join public.allocations a on a.inspection_id=h.id
 join public.invoice_items i on i.id=a.invoice_item_id and i.invoice_id=n.id
 join public.purchase_requests r on r.id=a.purchase_request_id and r.company_id=n.company_id
where h.confirmed_plan is not null and h.status='completed' and h.confirmed_by is not null
 and h.completed_at is not null and a.local_link and a.allocated_quantity>0
 and exists(select from jsonb_array_elements(h.confirmed_plan->'rows') e
  where e->>'item_id'=i.id::text and e->>'purchase_request_id'=r.id::text)
 and public.compatible_receiving_link(i.description,r.original_product_description,i.supplier_product_code)
on conflict do nothing;

insert into public.confirmed_product_matches(company_id,supplier_id,origin,line_id,request_id,code,original,requested,confirmed_by,confirmed_at)
select d.company_id,d.supplier_id,'budget',i.id,r.id,i.supplier_code,coalesce(i.corrected_description,i.description),
 r.original_product_description,i.decided_by,i.decided_at
from public.supplier_budget_items i join public.supplier_budgets d on d.id=i.budget_id
 cross join lateral jsonb_array_elements(coalesce(i.splits,jsonb_build_array(jsonb_build_object(
  'requestId',i.matched_request_id,'quantity',coalesce(i.corrected_quantity,i.quantity))))) part
 join public.purchase_requests r on r.id::text=part->>'requestId'
where i.decision in ('accepted','corrected') and i.matched_request_id is not null
 and i.decided_by is not null and i.decided_at is not null and r.company_id=d.company_id and r.supplier_id=d.supplier_id
 and (part->>'quantity')::numeric>0 and upper(coalesce(i.source_values->>'unit','UN')) in ('UN','UND','UNID','UNIDADE')
 and public.budget_compatible(coalesce(i.corrected_description,i.description),r.original_product_description,i.supplier_code)
on conflict do nothing;
