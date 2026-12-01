alter table public.supplier_budget_items
 add column source_text text,
 add column extraction_confidence text check(extraction_confidence in ('high','low'));

create or replace function public.add_supplier_budget_item(target_budget uuid,line_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 budget_row public.supplier_budgets;
 request_key uuid:=nullif(line_data->>'matchedRequestId','')::uuid;
 item_key uuid;
 confidence text:=nullif(line_data->>'extractionConfidence','');
begin
 select * into strict budget_row from public.supplier_budgets where id=target_budget for update;
 if public.current_profile_role() not in ('comprador','administrador')
  or not public.has_company_access(budget_row.company_id) then
  raise exception 'Somente Compras pode revisar orcamentos' using errcode='42501';
 end if;
 if nullif(btrim(line_data->>'description'),'') is null then raise exception 'Informe a descricao da linha'; end if;
 if confidence is not null and confidence not in ('high','low') then
  raise exception 'Confianca de extracao invalida';
 end if;
 if request_key is not null and not exists(select 1 from public.purchase_requests where id=request_key
  and company_id=budget_row.company_id and supplier_id=budget_row.supplier_id) then
  raise exception 'Solicitacao nao pertence ao fornecedor/empresa';
 end if;
 insert into public.supplier_budget_items(budget_id,line_number,supplier_code,description,quantity,unit_price,
  line_total,matched_request_id,source_text,extraction_confidence)
 values(target_budget,(line_data->>'lineNumber')::integer,nullif(line_data->>'supplierCode',''),
  btrim(line_data->>'description'),nullif(line_data->>'quantity','')::numeric,
  nullif(line_data->>'unitPrice','')::numeric,nullif(line_data->>'lineTotal','')::numeric,request_key,
  nullif(line_data->>'sourceText',''),confidence)
 returning id into item_key;
 return item_key;
end $$;

revoke all on function public.add_supplier_budget_item(uuid,jsonb) from public,anon;
grant execute on function public.add_supplier_budget_item(uuid,jsonb) to authenticated;
