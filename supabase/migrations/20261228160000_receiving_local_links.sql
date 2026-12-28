-- Comparison only. The XML, source description and purchase records stay untouched.
-- Keep budget matching independent from aliases confirmed for receiving.
create function public.compatible_receiving_link(fiscal text, requested text, supplier_code text)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 -- Uppercase accented component names explicitly even under the C locale.
 a text := translate(fiscal,'ÂâÍíÓó','AAIIOO');
 b text := translate(requested,'ÂâÍíÓó','AAIIOO');
begin
 if a || ' ' || b ~* '\mLAMINA\M' and (
   (a ~* '\mDB\M') <> (b ~* '\mDB\M') or
   (a ~* '\mWB\M') <> (b ~* '\mWB\M')
 ) then return false; end if;
 -- Preserve the variant letter. Never infer a missing suffix or strip arbitrary prefixes.
 a := regexp_replace(a, '\mCE285-A\M', 'CE285A', 'gi');
 b := regexp_replace(b, '\mCE285-A\M', 'CE285A', 'gi');
 if a ~* '\mCE285A\M' and a ~* '\mTONER\M' then
  b := regexp_replace(b, '^(\s*TONER\s+(?:HP\s+)?)285A\M', '\1CE285A', 'i');
 end if;
 return public.compatible_purchase(a,b,supplier_code);
end $$;
revoke all on function public.compatible_receiving_link(text,text,text) from public,anon,authenticated;

-- Replace only the link guard. Abort on drift. Retain the existing ACL, locks and transaction.
do $migration$
declare
 definition text := replace(pg_get_functiondef('public.write_inspection_internal(uuid,jsonb,text,boolean)'::regprocedure),chr(13),'');
 previous_guard text := $old$  if jsonb_typeof(links)<>'array' or (links<>'[]' and (
   original.product_id is not null or nullif(entry->>'productId','') is not null or upper(btrim(original.unit))<>'UN'
   or exists(select 1 from jsonb_array_elements_text(links) l(k) where not exists(
    select from public.receivable_purchases v join public.purchase_requests r on r.id=v.id
    where v.id=l.k::uuid and v.company_id=note.company_id and v.supplier_id=note.supplier_id
     and v.product_id is null and public.compatible_purchase(original.description,r.original_product_description,original.supplier_product_code)
   )))) then raise exception 'Vínculo incompatível ou compra sem saldo disponível'; end if;$old$;
 next_guard text := $new$  if jsonb_typeof(links)<>'array' or (links<>'[]' and (
   original.product_id is not null or nullif(entry->>'productId','') is not null
   or upper(btrim(original.unit)) is distinct from 'UN'
  )) then
   raise exception 'Item % (%): vínculo incompatível com o produto ou a unidade da nota.',
    original.item_number,left(original.description,100);
  end if;
  declare
   link record;
   requested text;
  begin
   for link in select value,ordinality from jsonb_array_elements_text(links) with ordinality loop
    select r.original_product_description into requested
    from public.receivable_purchases v join public.purchase_requests r on r.id=v.id
    where v.id=link.value::uuid and v.company_id=note.company_id and v.supplier_id=note.supplier_id
     and v.product_id is null and v.pending_quantity>0;
    if not found then
     raise exception 'Item % (%), vínculo %: compra incompatível ou sem saldo a receber nesta empresa e fornecedor.',
      original.item_number,left(original.description,100),link.ordinality;
    end if;
    if public.compatible_receiving_link(original.description,requested,original.supplier_product_code) is not true then
     raise exception 'Item % (%): vínculo incompatível com a solicitação "%". Confira modelo, componente, cor e capacidade.',
      original.item_number,left(original.description,100),left(requested,100);
    end if;
   end loop;
  exception when invalid_text_representation then
   raise exception 'Item % (%): identificação de vínculo inválida.',original.item_number,left(original.description,100);
  end;$new$;
begin
 -- The migration and the deployed body may use different line endings.
 previous_guard := replace(previous_guard,chr(13),'');
 next_guard := replace(next_guard,chr(13),'');
 if strpos(definition, previous_guard)=0 then
  raise exception 'Versão inesperada da validação de vínculos da conferência';
 end if;
 execute replace(definition,previous_guard,next_guard);
end $migration$;
