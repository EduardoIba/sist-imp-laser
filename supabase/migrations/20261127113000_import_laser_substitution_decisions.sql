alter table public.inspection_items
 add column substitution_decision text check(substitution_decision in ('accepted','pending'));

update public.inspection_items
 set substitution_decision='accepted'
 where matching_status='substitution';

alter table public.inspection_items
 add constraint inspection_substitution_decision_matches_status
 check((matching_status='substitution') = (substitution_decision is not null));

create or replace function public.save_inspection(note_id uuid, items jsonb, comments text default null, complete boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 target public.receiving_inspections;
 entry jsonb;
 original public.invoice_items;
 product_key uuid;
 match_state text;
 decision text;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(674901);
 if jsonb_typeof(items) is distinct from 'array' then raise exception 'Itens invalidos'; end if;
 insert into public.receiving_inspections(invoice_id,inspector_id,notes)
 values(note_id,auth.uid(),comments) on conflict(invoice_id) do nothing;
 select * into strict target from public.receiving_inspections where invoice_id=note_id for update;
 if target.inspector_id<>auth.uid() and public.current_profile_role()<>'administrador' then
  raise exception 'Conferencia atribuida a outro usuario' using errcode='42501';
 end if;
 if target.status='completed' then
  if complete then return target.id; end if;
  raise exception 'Conferencia ja finalizada';
 end if;
 update public.receiving_inspections set notes=comments,updated_at=now() where id=target.id;
 for entry in select value from jsonb_array_elements(items) loop
  select * into strict original from public.invoice_items where invoice_id=note_id and id=(entry->>'id')::uuid;
  product_key := nullif(entry->>'productId','')::uuid;
  match_state := case when product_key is null then 'unmatched'
   when product_key=original.product_id then 'matched' else 'substitution' end;
  decision := case when match_state='substitution' then entry->>'substitutionDecision' else null end;
  if match_state='substitution' and (decision is null or decision not in ('accepted','pending')) then
   raise exception 'Escolha uma decisao para a substituicao';
  end if;
  insert into public.inspection_items(inspection_id,invoice_id,invoice_item_id,product_id,invoiced_quantity,
   received_quantity,matching_status,notes,substitution_decision)
  values(target.id,note_id,original.id,product_key,original.invoiced_quantity,(entry->>'received')::numeric,
   match_state,entry->>'notes',decision)
  on conflict(inspection_id,invoice_item_id) do update set product_id=excluded.product_id,
   received_quantity=excluded.received_quantity,matching_status=excluded.matching_status,notes=excluded.notes,
   substitution_decision=excluded.substitution_decision,updated_at=now();
 end loop;
 if complete then perform public.finalize_inspection(target.id); end if;
 return target.id;
end $$;

create or replace function public.finalize_inspection(target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 inspection public.receiving_inspections;
 invoice public.invoices;
 item record;
 demand record;
 available numeric;
 amount numeric;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador') then
  raise exception 'Perfil sem permissao' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(674901);
 select * into strict inspection from public.receiving_inspections where id=target for update;
 if inspection.inspector_id<>auth.uid() and public.current_profile_role()<>'administrador' then
  raise exception 'Conferencia atribuida a outro usuario' using errcode='42501';
 end if;
 if inspection.status='completed' then return target; end if;
 select * into strict invoice from public.invoices where id=inspection.invoice_id for update;
 if not public.has_company_access(invoice.company_id) then raise exception 'Empresa sem permissao' using errcode='42501'; end if;
 if invoice.company_id is null and public.current_profile_role()<>'administrador' then raise exception 'Nota sem empresa exige revisao administrativa'; end if;
 if invoice.company_id is not null and invoice.recipient_cnpj is distinct from
  (select c.cnpj from public.companies c where c.id=invoice.company_id and c.is_active) then
  raise exception 'CNPJ destinatario diverge da empresa recebedora';
 end if;
 if invoice.validation_status<>'validated' then raise exception 'NFe aguardando validacao'; end if;
 if not exists(select 1 from public.invoice_items where invoice_id=invoice.id) or exists(
  select 1 from public.invoice_items x where x.invoice_id=invoice.id and not exists(
   select 1 from public.inspection_items y where y.inspection_id=target and y.invoice_item_id=x.id
  )
 ) then raise exception 'Confirme todos os itens da NFe'; end if;
 for item in
  select i.*,x.product_id as expected_product_id,x.invoiced_quantity as original_quantity
  from public.inspection_items i join public.invoice_items x on x.id=i.invoice_item_id
  where i.inspection_id=target order by x.item_number
 loop
  insert into public.occurrences(invoice_id,inspection_id,invoice_item_id,occurrence_type,expected_product_id,
   received_product_id,expected_quantity,received_quantity,description,created_by)
  select invoice.id,target,item.invoice_item_id,issue.kind,item.expected_product_id,item.product_id,
   item.original_quantity,item.received_quantity,issue.description,auth.uid()
  from (values
   ('shortage','Falta fisica',item.received_quantity<item.original_quantity),
   ('excess','Excedente fisico',item.received_quantity>item.original_quantity),
   ('unknown_product','Produto desconhecido',item.matching_status='unmatched'),
   ('substitution',case when item.substitution_decision='pending'
    then 'Substituicao aguardando decisao de Compras: '||coalesce(item.notes,'')
    else 'Substituicao aceita pelo conferente: '||coalesce(item.notes,'') end,
    item.matching_status='substitution')
  ) issue(kind,description,applies) where issue.applies;
  if item.matching_status='substitution' and item.substitution_decision='pending' then continue; end if;
  if item.product_id is null or not exists(
   select 1 from public.products p join public.invoice_items x on x.id=item.invoice_item_id
   where p.id=item.product_id and p.is_active and coalesce(p.package_quantity,1)=1
    and upper(btrim(p.unit))=upper(btrim(x.unit))
  ) then
   if item.product_id is not null then
    insert into public.occurrences(invoice_id,inspection_id,invoice_item_id,occurrence_type,
     received_product_id,description,created_by)
    values(invoice.id,target,item.invoice_item_id,'packaging',item.product_id,
     'Unidade ou embalagem sem equivalencia segura para distribuicao automatica',auth.uid());
   end if;
   continue;
  end if;
  available := item.received_quantity;
  for demand in
   select r.id,r.customer_id,r.pending_quantity from public.purchase_requests r
   join public.purchase_batches b on b.id=r.batch_id
   where r.status='open' and b.status='confirmed' and r.company_id is not distinct from invoice.company_id
    and r.product_id=item.product_id and r.supplier_id=invoice.supplier_id and r.pending_quantity>0
   order by b.batch_sequence,r.created_at,r.id for update of r
  loop
   exit when available<=0;
   amount := least(available,demand.pending_quantity);
   insert into public.allocations(inspection_id,inspection_item_id,invoice_item_id,purchase_request_id,
    customer_id,product_id,allocated_quantity,created_by)
   values(target,item.id,item.invoice_item_id,demand.id,demand.customer_id,item.product_id,amount,auth.uid());
   update public.purchase_requests set allocated_quantity=allocated_quantity+amount,updated_at=now()
   where id=demand.id;
   available := available-amount;
  end loop;
 end loop;
 update public.receiving_inspections set status='completed',completed_at=now(),updated_at=now()
 where id=target;
 update public.invoices set status='received',updated_at=now() where id=invoice.id;
 return target;
end $$;

revoke all on function public.save_inspection(uuid,jsonb,text,boolean),public.finalize_inspection(uuid)
 from public,anon;
grant execute on function public.save_inspection(uuid,jsonb,text,boolean),public.finalize_inspection(uuid)
 to authenticated;
