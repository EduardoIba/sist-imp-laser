-- Preserve existing inspections. A null snapshot means no historical preview was captured.
alter table public.receiving_inspections add column confirmed_plan jsonb,
 add column confirmed_by uuid references public.user_profiles;

-- Keep the fiscal, membership, substitution and allocation guards of the deployed routine.
do $migration$
declare original text:=pg_get_functiondef('public.finalize_inspection(uuid)'::regprocedure);
begin
 if position('available := item.received_quantity;' in original)=0 then raise exception 'Versão de distribuição inesperada'; end if;
 execute replace(original,'available := item.received_quantity;',
  'available := least(item.received_quantity,item.original_quantity);');
end $migration$;

alter function public.save_inspection(uuid,jsonb,text,boolean) rename to write_inspection_internal;
revoke all on function public.write_inspection_internal(uuid,jsonb,text,boolean), public.finalize_inspection(uuid) from public,anon,authenticated;

create function public.save_inspection(note_id uuid,items jsonb,comments text default null,complete boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 if complete then raise exception 'Use a confirmação da conferência'; end if;
 if exists(select from jsonb_array_elements(items) e join public.invoice_items x on x.invoice_id=note_id and x.id=(e->>'id')::uuid
   where (e->>'received') is null or (e->>'received'<>'' and
    (e->>'received') !~ (case when upper(trim(x.unit)) in ('UN','UND','UNID','UNIDADE') then '^[0-9]+$' else '^[0-9]+([.][0-9]{1,4})?$' end)))
 then raise exception 'Quantidade inválida para a unidade fiscal'; end if;
 return public.write_inspection_internal(note_id,items,comments,false);
end $$;
revoke all on function public.save_inspection(uuid,jsonb,text,boolean) from public,anon;
grant execute on function public.save_inspection(uuid,jsonb,text,boolean) to authenticated;

create function public.receiving_details(target_company uuid)
returns table(request_id uuid,supplier_id uuid,supplier_name text,customer_name text,product_id uuid,product_name text,
 batch_sequence bigint,customer_position integer,item_position integer,pending_quantity numeric,confirmed_at timestamptz,
 created_at timestamptz,requested_quantity numeric,allocated_quantity numeric,salesperson_name text,company_id uuid,request_code text)
language sql stable security definer set search_path='' as $$
 select v.*,'SOL-'||lpad(c.number::text,greatest(length(c.number::text),6),'0')
 from public.receiving_pending_requests(target_company) v
 join public.purchase_requests r on r.id=v.request_id
 left join public.request_codes c on c.is_submission=(r.seller_submission_id is not null)
 and c.origin_id=coalesce(r.seller_submission_id,r.id)
 order by v.batch_sequence,v.created_at,v.request_id,v.supplier_id
$$;
revoke all on function public.receiving_details(uuid) from public,anon;
grant execute on function public.receiving_details(uuid) to authenticated;

create function public.review_inspection(note_id uuid, items jsonb, approved jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 n public.invoices;
 prior public.receiving_inspections;
 target uuid;
 balances jsonb;
 result jsonb;
begin
 if coalesce(public.current_profile_role(),'') not in ('conferente','administrador') then raise exception 'Perfil sem permissão' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(674901);
 select * into n from public.invoices where id=note_id for update;
 if not found or public.has_company_access(n.company_id) is not true then raise exception 'Empresa sem permissão' using errcode='42501'; end if;
 select * into prior from public.receiving_inspections where invoice_id=note_id for update;
 if prior.inspector_id<>auth.uid() and public.current_profile_role()<>'administrador' then raise exception 'Conferência atribuída a outro usuário' using errcode='42501'; end if;
 if prior.status='completed' then
  if prior.confirmed_plan is not null and approved=prior.confirmed_plan and items=approved->'items' then return jsonb_build_object('saved',true); end if;
  raise exception 'Conferência já finalizada';
 end if;
 if jsonb_typeof(items) is distinct from 'array' or exists(select from jsonb_array_elements(items) e where coalesce(e->>'received','')='')
  or (select count(distinct (e->>'id')::uuid) from jsonb_array_elements(items) e)<>jsonb_array_length(items)
  or jsonb_array_length(items)<>(select count(*) from public.invoice_items where invoice_id=note_id)
 then raise exception 'Informe todas as quantidades físicas'; end if;
 perform 1 from public.purchase_requests r where r.company_id=n.company_id and r.status='open' order by r.id for update;
 select coalesce(jsonb_agg(to_jsonb(v) order by v.batch_sequence,v.created_at,v.request_id),'[]') into balances
 from public.receiving_details(n.company_id) v where v.supplier_id=n.supplier_id
 and exists(select from jsonb_array_elements(items) e where e->>'productId'=v.product_id::text
 or (e->'localRequests') ? (v.request_id::text));
 if approved is not null and approved->'balances' is distinct from balances then
  return jsonb_build_object('saved',false,'refresh',true,'balances',balances);
 end if;
 begin
  target:=public.save_inspection(note_id,items,prior.notes,false);
  perform public.finalize_inspection(target);
  result:=jsonb_build_object('items',items,'balances',balances,
   'rows',coalesce((select jsonb_agg(to_jsonb(d)-'inspection_id' order by d.item_id,d.purchase_request_id)
    from public.distribution_items d where d.inspection_id=target),'[]'::jsonb),
   'alerts',coalesce((select jsonb_agg(jsonb_build_object('item_id',o.invoice_item_id,'type',o.occurrence_type,'description',o.description)
    order by o.invoice_item_id,o.occurrence_type) from public.occurrences o where o.inspection_id=target),'[]'::jsonb));
  if approved is distinct from result then raise exception using errcode='F0901',message='Prévia'; end if;
  update public.receiving_inspections set confirmed_plan=result,confirmed_by=auth.uid() where id=target;
 exception when sqlstate 'F0901' then
  return jsonb_build_object('saved',false,'plan',result);
 end;
 return jsonb_build_object('saved',true);
end $$;
revoke all on function public.review_inspection(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.review_inspection(uuid,jsonb,jsonb) to authenticated;

-- Apply the same additional pigment and shade checks to local links and budget splits.
alter function public.compatible_purchase(text,text,text) rename to compatible_purchase_base;
revoke all on function public.compatible_purchase_base(text,text,text) from public, anon, authenticated;
create function public.compatible_purchase(source_text text, requested text, supplier_code text default null)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 a text := upper(source_text);
 b text := upper(requested);
 shade text;
begin
 if not public.compatible_purchase_base(source_text,requested,supplier_code) then return false; end if;
 foreach shade in array array['VERDE|GREEN','LARANJA|ORANGE','BRANCO|BRANCA|WHITE','CINZA|GREY|GRAY',
  'VERMELHO|RED','AZUL|BLUE','ROSA|PINK','VIOLETA|VIOLET|ROXO|PURPLE','MARROM|BROWN',
  'LIGHT|CLARO|CLARA','DARK|ESCURO|ESCURA','LM','LC'] loop
  if (a ~ ('\m('||shade||')\M'))<>(b ~ ('\m('||shade||')\M')) then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function public.compatible_purchase(text,text,text) from public, anon, authenticated;
