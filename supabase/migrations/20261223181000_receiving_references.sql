-- Restrict normalization to the Brother TN prefix. Keep every existing guard.
alter function public.compatible_purchase(text,text,text) rename to compatible_purchase_v09;
revoke all on function public.compatible_purchase_v09(text,text,text) from public,anon,authenticated;
create function public.compatible_purchase(source_text text, requested text, supplier_code text default null)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 a text:=regexp_replace(upper(source_text),'\mTN[ -]+([0-9]{3,5}[A-Z0-9]*)\M','TN\1','g');
 b text:=regexp_replace(upper(requested),'\mTN[ -]+([0-9]{3,5}[A-Z0-9]*)\M','TN\1','g');
 component constant text:='\m(CHIP|CILINDRO|DRUM|FUSOR|ROLO|ROLLER|L[ÂA]MINA|PEL[IÍ]CULA|ENGRENAGEM|UNIDADE DE IMAGEM|REFIL|P[ÓO] DE TONER|TINTA)\M';
 capacity constant text:='\m([0-9]+(?:[.,][0-9]+)?\s*(?:K|P[ÁA]G(?:INAS)?|PAGES|ML|KG|G|L))\M';
begin
 if not public.compatible_purchase_v09(a,b,supplier_code) then return false; end if;
 if a||' '||b ~ '\m(TONER|TN[0-9]+|CB54[0-3]|Q2612)\M' then
  if substring(a from component) is distinct from substring(b from component)
   or replace(replace(substring(a from capacity),' ',''),',','.') is distinct from
      replace(replace(substring(b from capacity),' ',''),',','.')
   or (select count(distinct m[1]) from regexp_matches(a||' '||b,'\m(TN[0-9]+[A-Z0-9]*)\M','g') m)>1
   then return false; end if;
 end if;
 return true;
end $$;
revoke all on function public.compatible_purchase(text,text,text) from public,anon,authenticated;
