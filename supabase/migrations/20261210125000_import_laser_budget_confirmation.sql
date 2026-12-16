alter table public.supplier_budget_items add column confirmed_source_key text;
create unique index supplier_budget_confirmed_source_idx
 on public.supplier_budget_items(budget_id,md5(confirmed_source_key))
 where confirmed_source_key is not null;

create function public.confirm_supplier_budget_link(
 target_budget uuid, target_request uuid, line_data jsonb, target_item uuid default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 budget public.supplier_budgets;
 existing public.supplier_budget_items;
 saved uuid;
 description_value text:=nullif(btrim(line_data->>'description'),'');
 source_key text:=nullif(line_data->>'sourceKey','');
 next_number integer;
begin
 if coalesce(public.current_profile_role(),'') not in ('comprador','administrador') then
  raise exception 'Somente Compras pode confirmar vínculos' using errcode='42501';
 end if;
 select * into budget from public.supplier_budgets where id=target_budget for update;
 if not found or not public.has_company_access(budget.company_id) then
  raise exception 'Orçamento indisponível para esta empresa' using errcode='42501';
 end if;
 if target_request is null then raise exception 'Selecione a solicitação comparada'; end if;
 perform 1 from public.purchase_requests r
  where r.id=target_request and r.company_id=budget.company_id and r.supplier_id=budget.supplier_id
   and r.batch_id=budget.batch_id and r.status='open' for share;
 if not found then raise exception 'Solicitação não pertence ao lote ativo do orçamento'; end if;
 if target_item is not null then
  select * into existing from public.supplier_budget_items
   where id=target_item and budget_id=target_budget for update;
  if not found then raise exception 'Linha indisponível para este orçamento'; end if;
 elsif source_key is not null then
  select * into existing from public.supplier_budget_items where budget_id=target_budget
   and md5(confirmed_source_key)=md5(source_key) and confirmed_source_key=source_key;
 end if;
 if existing.id is not null and existing.decision in ('accepted','corrected') then
  if existing.matched_request_id=target_request then return existing.id; end if;
  raise exception 'Esta linha já foi confirmada para outra solicitação';
 end if;
 if description_value is null then raise exception 'Informe a descrição do produto'; end if;

 if existing.id is null then
  select coalesce(max(line_number),0)+1 into next_number from public.supplier_budget_items where budget_id=target_budget;
  insert into public.supplier_budget_items(
   budget_id,line_number,supplier_code,description,quantity,unit_price,line_total,
   matched_request_id,source_text,extraction_confidence,confirmed_source_key,
   decision,decision_reason,decided_by,decided_at
  ) values(
   target_budget,next_number,nullif(btrim(line_data->>'supplierCode'),''),description_value,
   nullif(line_data->>'quantity','')::numeric,nullif(line_data->>'unitPrice','')::numeric,
   nullif(line_data->>'lineTotal','')::numeric,target_request,
   nullif(line_data->>'sourceText',''),nullif(line_data->>'extractionConfidence',''),source_key,
   'accepted','Vínculo confirmado por Compras',auth.uid(),now()
  ) returning id into saved;
 else
  update public.supplier_budget_items set
   supplier_code=nullif(btrim(line_data->>'supplierCode'),''),description=description_value,
   quantity=nullif(line_data->>'quantity','')::numeric,unit_price=nullif(line_data->>'unitPrice','')::numeric,
   line_total=nullif(line_data->>'lineTotal','')::numeric,matched_request_id=target_request,
   decision='accepted',decision_reason='Vínculo confirmado por Compras',
   decided_by=auth.uid(),decided_at=now(),updated_at=now()
  where id=existing.id returning id into saved;
 end if;
 return saved;
end $$;
revoke all on function public.confirm_supplier_budget_link(uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.confirm_supplier_budget_link(uuid,uuid,jsonb,uuid) to authenticated;
