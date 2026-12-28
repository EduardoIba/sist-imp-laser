-- Preserve the existing entry point, revision lock, ACL and ledger checks.
do $patch$
declare
 body text:=pg_get_functiondef('public.save_buyer_workspace_catalog_checked(bigint,jsonb,uuid[],uuid[],text[])'::regprocedure);
 original text:=$sql$update public.buyer_workspace set revision=rev+1,settings=payload-'requests'-'imports';$sql$;
begin
 if strpos(body,original)=0 then raise exception 'Revisar versão de Compras'; end if;
 body:=replace(body,original,$sql$update public.buyer_workspace set revision=rev+1,settings=payload-'requests'-'imports'
 where singleton is true and revision=rev;
 if not found then raise exception 'Revisão indisponível' using errcode='40001'; end if;$sql$);
 -- Legacy requests have no company. Never reuse a tenant's customer by name.
 execute replace(body,'from public.customers where name=row_data','from public.customers where company_id is null and name=row_data');
end $patch$;

alter table public.supplier_budgets add column batch_ids uuid[];

create function public.register_budget_lots(target_company uuid,target_supplier uuid,target_batches uuid[],
 object_path text,filename text) returns uuid language plpgsql security definer set search_path='' as $$
declare doc uuid;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador')
 or public.has_company_access(target_company) is not true then
  raise exception 'Empresa indisponível' using errcode='42501';
 end if;
 if coalesce(cardinality(target_batches),0)=0 or array_lower(target_batches,1)<>1 or array_ndims(target_batches)<>1 then
  raise exception 'Selecione os lotes';
 end if;
 perform 1 from public.purchase_batches where company_id=target_company and supplier_id=target_supplier
  and id=any(target_batches) and status in ('open','confirmed') order by id for share;
 if (select count(*) from public.purchase_batches where company_id=target_company and supplier_id=target_supplier
  and id=any(target_batches) and status in ('open','confirmed'))<>cardinality(target_batches)
 then raise exception 'Lote inválido ou repetido'; end if;
 doc:=public.register_supplier_budget(target_company,target_supplier,target_batches[1],object_path,filename);
 update public.supplier_budgets set batch_ids=target_batches where id=doc;
 return doc;
end $$;
revoke all on function public.register_budget_lots(uuid,uuid,uuid[],text,text) from public,anon;
grant execute on function public.register_budget_lots(uuid,uuid,uuid[],text,text) to authenticated;

-- Budget-only normalization. Do not change receiving or fiscal matching.
create function public.budget_compatible(source_text text,requested text,code text)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 a text:=upper(source_text);
 b text:=upper(requested);
 pattern text;
begin
 foreach pattern in array array['\m(BROTHER|HP|EPSON|CANON|SAMSUNG|LEXMARK|XEROX|RICOH)\M',
 '\m(BYQUALY|PREMIUM|MULTILASER|ELGIN|MASTERPRINT|CHINAMATE)\M'] loop
  if pattern like '%BROTHER%' and a ~ '\mTINTA\M' and a ~ '\m(UNI|UNIVERSAL)\M' then continue; end if;
  if (select count(distinct m[1]) from regexp_matches(a||' '||b,pattern,'g') m)>1 then return false; end if;
 end loop;
 a:=regexp_replace(a,'\m([0-9]+),([0-9]+)\s*K\M','\1.\2K','g');
 b:=regexp_replace(b,'\m([0-9]+),([0-9]+)\s*K\M','\1.\2K','g');
 a:=regexp_replace(a,'\mTN[ -]*217\s*/\s*(TN[ -]*)?213\M','TN217','g');
 if a ~ '\mTN[ -]*217\M' and b ~ '\m(TN[ -]*)?217\M' and b ~ '\mTONER\M' then
  if a ~ '\m(BLACK|PRETO|BK)\M' and a ~ '\m(CYAN|CIANO|MAGENTA|YELLOW|AMARELO|C|M|Y)\M' then return false; end if;
  -- An optional yield on the offer is additional information, not a different requested yield.
  if b !~ '\m[0-9]+([.,][0-9]+)?\s*K\M' then
   a:=regexp_replace(a,'\m[0-9]+([.,][0-9]+)?\s*K\M','','g');
  end if;
 end if;
 return public.compatible_purchase(a,b,code);
end $$;
revoke all on function public.budget_compatible(text,text,text) from public,anon,authenticated;

-- Keep all cumulative split guards and the legacy decision path in sync.
do $patch$
declare
 spec record;
 body text;
begin
 for spec in select * from (values
 ('public.validate_supplier_budget_item_lot()','r.batch_id=b.batch_id','r.batch_id=any(coalesce(b.batch_ids,array[b.batch_id]))'),
 ('public.confirm_supplier_budget_link(uuid,uuid,jsonb,uuid)','r.batch_id=budget.batch_id','r.batch_id=any(coalesce(budget.batch_ids,array[budget.batch_id]))'),
 ('public.guard_budget_splits()','batch_id=doc.batch_id','batch_id=any(coalesce(doc.batch_ids,array[doc.batch_id]))')
 ) as edits(signature,old_scope,new_scope) loop
  body:=pg_get_functiondef(spec.signature::regprocedure);
  if strpos(body,spec.old_scope)=0 then raise exception 'Escopo inesperado em %',spec.signature; end if;
  body:=replace(body,spec.old_scope,spec.new_scope);
  execute replace(body,'public.compatible_purchase(','public.budget_compatible(');
 end loop;
end $patch$;
