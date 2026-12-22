alter table public.supplier_budget_items add column splits jsonb, add column source_values jsonb;

-- Also validate the legacy decision route. One document lock serializes cumulative limits.
create function public.guard_budget_splits() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 doc public.supplier_budgets;
 part record;
 request public.purchase_requests;
 total numeric:=0;
 taken numeric;
 qty numeric:=coalesce(new.corrected_quantity,new.quantity);
begin
 if tg_op='UPDATE' and old.splits is not null and old.decision in ('accepted','corrected') then
  raise exception 'Rateio já confirmado';
 end if;
 if new.decision not in ('accepted','corrected') or new.matched_request_id is null then return new; end if;
 select * into strict doc from public.supplier_budgets where id=new.budget_id for update;
 if new.splits is null then
  new.splits:=jsonb_build_array(jsonb_build_object('requestId',new.matched_request_id,'quantity',qty));
 end if;
 if jsonb_array_length(new.splits)=0 or (new.splits->0->>'requestId')::uuid is distinct from new.matched_request_id then
  raise exception 'Rateio inválido';
 end if;
 for part in select "requestId" id,sum(quantity) amount,count(*) n from jsonb_to_recordset(new.splits)
  as x("requestId" uuid,quantity numeric) group by "requestId" loop
  select * into request from public.purchase_requests where id=part.id and company_id=doc.company_id
   and batch_id=doc.batch_id and supplier_id=doc.supplier_id and status='open' for share;
  if not found then raise exception 'Solicitação fora do lote'; end if;
  if upper(coalesce(new.source_values->>'unit','UN')) not in ('UN','UND','UNID','UNIDADE')
   or not public.compatible_purchase(coalesce(new.corrected_description,new.description)||' '||coalesce(new.supplier_code,''),request.original_product_description)
   then raise exception 'Produto incompatível com a solicitação'; end if;
  if part.n<>1 or part.amount is null or part.amount<=0 or scale(part.amount)>4 or part.amount::text='NaN'
   then raise exception 'Rateio inválido'; end if;
  select coalesce(sum(x.quantity),0) into taken from public.supplier_budget_items i
   cross join lateral jsonb_to_recordset(coalesce(i.splits,jsonb_build_array(jsonb_build_object(
   'requestId',i.matched_request_id,'quantity',coalesce(i.corrected_quantity,i.quantity))))) as x("requestId" uuid,quantity numeric)
   where i.budget_id=doc.id and i.id<>new.id and i.decision in ('accepted','corrected') and x."requestId"=part.id;
  if taken+part.amount>request.requested_quantity then raise exception 'Rateio supera o saldo a cotar'; end if;
  total:=total+part.amount;
 end loop;
 if qty is null or total>qty or qty::text='NaN' then raise exception 'Rateio supera a quantidade cotada'; end if;
 return new;
end $$;
revoke all on function public.guard_budget_splits() from public,anon,authenticated;
create trigger validate_budget_splits before insert or update on public.supplier_budget_items
 for each row execute function public.guard_budget_splits();

create or replace function public.confirm_supplier_budget_link(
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
  if existing.matched_request_id=target_request and (not line_data ? 'splits' or existing.splits=line_data->'splits') then return existing.id; end if;
  raise exception 'Esta linha já foi confirmada para outra solicitação';
 end if;
 if description_value is null then raise exception 'Informe a descrição do produto'; end if;

 if existing.id is null then
  select coalesce(max(line_number),0)+1 into next_number from public.supplier_budget_items where budget_id=target_budget;
  insert into public.supplier_budget_items(
   budget_id,line_number,supplier_code,description,quantity,unit_price,line_total,
   matched_request_id,source_text,extraction_confidence,confirmed_source_key,
   splits,source_values,decision,decision_reason,decided_by,decided_at
  ) values(
   target_budget,next_number,nullif(btrim(line_data->>'supplierCode'),''),description_value,
   nullif(line_data->>'quantity','')::numeric,nullif(line_data->>'unitPrice','')::numeric,
   nullif(line_data->>'lineTotal','')::numeric,target_request,
   nullif(line_data->>'sourceText',''),nullif(line_data->>'extractionConfidence',''),source_key,line_data->'splits',line_data->'original',
   'accepted','Vínculo confirmado por Compras',auth.uid(),now()
  ) returning id into saved;
 else
  update public.supplier_budget_items set
   splits=line_data->'splits',source_values=coalesce(existing.source_values,line_data->'original',to_jsonb(existing)),
   supplier_code=nullif(btrim(line_data->>'supplierCode'),''),description=description_value,
   quantity=nullif(line_data->>'quantity','')::numeric,unit_price=nullif(line_data->>'unitPrice','')::numeric,
   line_total=nullif(line_data->>'lineTotal','')::numeric,matched_request_id=target_request,
   source_text=coalesce(existing.source_text,nullif(line_data->>'sourceText','')),
   extraction_confidence=coalesce(existing.extraction_confidence,nullif(line_data->>'extractionConfidence','')),
   confirmed_source_key=coalesce(existing.confirmed_source_key,source_key),
   decision='accepted',decision_reason='Vínculo confirmado por Compras',
   decided_by=auth.uid(),decided_at=now(),updated_at=now()
  where id=existing.id returning id into saved;
 end if;
 return saved;
end $$;
