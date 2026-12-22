alter table public.invoice_xml_sources
 add column origin text not null default 'unknown' check(origin in ('unknown','upload','declared','edge','sefaz')),
 add column item_format text not null default 'unknown' check(item_format in ('unknown','attribute','child','mixed')),
 add column signature_state text not null default 'unknown' check(signature_state in ('unknown','absent','present_unverified'));

-- Interpret the two observed encodings without serializing the source XML.
create function sefaz_private.invoice_lines(doc xml)
returns table(item integer,code text,description text,gtin text,unit text,quantity numeric,price numeric,amount numeric,encoding text)
language plpgsql set search_path='' as $$
declare r record; seen integer[]:='{}'; v text;
begin
 for r in select * from xmltable(xmlnamespaces('http://www.portalfiscal.inf.br/nfe' as n),
  '/n:nfeProc/n:NFe/n:infNFe/n:det | /n:NFe/n:infNFe/n:det' passing doc columns
  attr text path '@nItem', child text path 'n:nItem[1]', children integer path 'count(n:nItem)',
  nested integer path 'count(n:nItem/*)', products integer path 'count(n:prod)',
  sku text path 'n:prod/n:cProd',label text path 'n:prod/n:xProd',barcode text path 'n:prod/n:cEAN',
  u text path 'n:prod/n:uCom',q numeric path 'n:prod/n:qCom',p numeric path 'n:prod/n:vUnCom',a numeric path 'n:prod/n:vProd')
 loop
  if r.children>1 or r.nested>0 then raise sqlstate 'F0815'; end if;
  if r.attr is null and r.children=0 then raise sqlstate 'F0812'; end if;
  foreach v in array array[r.attr,r.child] loop
   if v is not null then
    if v !~ '^[0-9]{1,10}$' or v::bigint not between 1 and 2147483647 then raise sqlstate 'F0813'; end if;
   end if;
  end loop;
  if r.attr::int<>r.child::int then raise sqlstate 'F0815'; end if;
  item:=coalesce(r.attr,r.child)::int;
  if item is null then raise sqlstate 'F0813'; end if;
  if item=any(seen) then raise sqlstate 'F0814'; end if;
  seen:=array_append(seen,item);
  encoding:=case when r.attr is null then 'child' when r.children=0 then 'attribute' else 'mixed' end;
  if r.products<>1 or nullif(btrim(r.sku),'') is null or nullif(btrim(r.label),'') is null
   or nullif(btrim(r.u),'') is null or r.q is null or r.p is null or r.a is null then raise sqlstate 'F0806'; end if;
  if not (r.q>0 and r.q<1e16 and r.q=round(r.q,4) and r.p>=0 and r.p<1e14 and r.p=round(r.p,10)
    and r.a>=0 and r.a<1e18 and r.a=round(r.a,2)) then raise sqlstate 'F0805'; end if;
  code:=r.sku; description:=r.label; gtin:=r.barcode; unit:=r.u; quantity:=r.q; price:=r.p; amount:=r.a;
  return next;
 end loop;
 if cardinality(seen)=0 then raise sqlstate 'F0806'; end if;
 if cardinality(seen)<>cardinality(xpath('//*[local-name()="det"]',doc)) then raise sqlstate 'F0805'; end if;
end $$;

create function sefaz_private.import_checked(source text,target_company uuid,target_access_key text,origin text)
returns uuid language plpgsql security definer set search_path='' as $$
declare doc xml; h record; k text; digit integer; supplier_key uuid; invoice_key uuid; lines jsonb; inserted integer;
begin
 if origin='sefaz' then
  if auth.role() is distinct from 'service_role' then raise sqlstate '42501'; end if;
  if not exists(select from public.companies where id=target_company and is_active) then raise sqlstate 'F0801'; end if;
 elsif coalesce(public.current_profile_role(),'') not in ('conferente','administrador')
    or not public.has_company_access(target_company) or not exists(select from public.companies where id=target_company and is_active)
 then raise sqlstate '42501'; end if;
 if source is null or octet_length(source)>10485760 or source ~* '<![[:space:]]*(doctype|entity)' then raise sqlstate 'F0805'; end if;
 doc:=xmlparse(document source);
 select * into strict h from xmltable(xmlnamespaces('http://www.portalfiscal.inf.br/nfe' as n),
  '/n:nfeProc/n:NFe/n:infNFe | /n:NFe/n:infNFe' passing doc columns
  id text path '@Id',number text path 'n:ide/n:nNF',series text path 'n:ide/n:serie',issuer text path 'n:emit/n:CNPJ',
  recipient text path 'n:dest/n:CNPJ',issued text path 'n:ide/n:dhEmi',
  protocol text path '../../n:protNFe/n:infProt/n:chNFe',status text path '../../n:protNFe/n:infProt/n:cStat');
 if h.id is null or h.id !~ '^NFe[0-9]{44}$' then raise sqlstate 'F0807'; end if;
 k:=substring(h.id from 4);
 if origin in ('declared','edge') then
  if h.protocol is null or h.status is null then raise sqlstate 'F0806'; end if;
  if k is distinct from target_access_key or k<>h.protocol or substring(k,21,2)<>'55' then raise sqlstate 'F0807'; end if;
  if h.status not in ('100','150') then raise sqlstate 'F0808'; end if;
 end if;
 select (11-sum(substring(k from n for 1)::integer*(2+(43-n)%8))%11)::integer into digit from generate_series(1,43) n;
 if right(k,1)::int<>(case when digit>=10 then 0 else digit end) then raise sqlstate 'F0807'; end if;
 if substring(k from 7 for 14) is distinct from h.issuer then raise sqlstate 'F0804'; end if;
 if h.recipient is null or nullif(h.number,'') is null or nullif(h.series,'') is null or h.issued is null then raise sqlstate 'F0806'; end if;
 if h.recipient is distinct from (select cnpj from public.companies where id=target_company and is_active) then raise sqlstate 'F0801'; end if;
 select id into supplier_key from public.suppliers where cnpj=h.issuer;
 if not found then raise sqlstate 'F0802'; end if;
 if not exists(select from public.suppliers where id=supplier_key and is_active) then raise sqlstate 'F0803'; end if;
 perform pg_advisory_xact_lock(hashtextextended(k,8));
 select id into invoice_key from public.invoices where access_key=k;
 if found then
  if (select company_id from public.invoices where id=invoice_key) is distinct from target_company then raise sqlstate '42501'; end if;
  return invoice_key;
 end if;
 select jsonb_agg(l) into lines from sefaz_private.invoice_lines(doc) l;
 insert into public.invoices(access_key,invoice_number,series,supplier_id,issuer_cnpj,recipient_cnpj,issued_at,
  xml_storage_path,xml_import_method,validation_status,company_id)
 values(k,h.number,h.series,supplier_key,h.issuer,h.recipient,h.issued::timestamptz,
  k||'.xml',case when origin='sefaz' then 'sefaz' else 'upload' end,'validated',target_company) returning id into invoice_key;
 insert into public.invoice_items(invoice_id,item_number,supplier_product_code,description,gtin,unit,invoiced_quantity,unit_price,total_amount,product_id,matching_status)
 select invoice_key,l.item,l.code,l.description,l.gtin,l.unit,l.quantity,l.price,l.amount,p.id,
  case when p.id is null then 'unmatched' else 'matched' end
 from jsonb_to_recordset(lines) l(item int,code text,description text,gtin text,unit text,quantity numeric,price numeric,amount numeric)
 left join lateral (
  select pr.id from public.product_equivalences e join public.products pr on pr.id=e.product_id
  where e.supplier_id=supplier_key and e.supplier_product_code=l.code and e.source_unit=l.unit
   and e.validation_status='validated' and e.conversion_factor=1 and pr.is_active
   and upper(btrim(pr.unit))=upper(btrim(l.unit)) and (e.gtin is null or e.gtin=l.gtin)) p on true;
 get diagnostics inserted=row_count;
 if inserted<>jsonb_array_length(lines) then raise sqlstate 'F0805'; end if;
 insert into public.invoice_xml_sources(invoice_id,source,origin,item_format,signature_state)
 values(invoice_key,source,origin,
  (select case when count(distinct x->>'encoding')>1 then 'mixed' else min(x->>'encoding') end from jsonb_array_elements(lines) x),
  case when xpath_exists('//*[local-name()="Signature" and namespace-uri()="http://www.w3.org/2000/09/xmldsig#"]',doc)
    then 'present_unverified' else 'absent' end);
 return invoice_key;
exception
 when no_data_found then raise sqlstate 'F0806';
 when too_many_rows or data_exception then raise sqlstate 'F0805';
end $$;

revoke all on function sefaz_private.import_checked(text,uuid,text,text),sefaz_private.invoice_lines(xml) from public,anon,authenticated;

create or replace function public.import_sefaz_invoice_xml(source text,target_company uuid) returns uuid
language sql security definer set search_path='' as $$
 select sefaz_private.import_checked(source,target_company,null,'sefaz')
$$;
revoke all on function public.import_sefaz_invoice_xml(text,uuid) from public,anon,authenticated;
grant execute on function public.import_sefaz_invoice_xml(text,uuid) to service_role;

create or replace function public.import_invoice_xml(source text,target_company uuid) returns uuid
language sql security definer set search_path='' as $$
 select sefaz_private.import_checked(source,target_company,null,'upload')
$$;
create or replace function public.import_meudanfe_xml(source text,target_company uuid,target_access_key text) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 return sefaz_private.import_checked(source,target_company,target_access_key,'declared');
exception when sqlstate 'F0806' then
 -- Existing direct callers expect this message for an absent protocol.
 if not xpath_exists('/n:nfeProc/n:protNFe/n:infProt',xmlparse(document source),
    array[array['n','http://www.portalfiscal.inf.br/nfe']]) then
  raise exception 'XML completo com protocolo de autorizacao e chave correspondente exigido';
 end if;
 raise;
end $$;
