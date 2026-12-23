-- Restrict normalization to the Brother TN prefix. Keep every existing guard.
alter function public.compatible_purchase(text,text,text) rename to compatible_purchase_v09;
revoke all on function public.compatible_purchase_v09(text,text,text) from public,anon,authenticated;
create function public.compatible_purchase(source_text text, requested text, supplier_code text default null)
returns boolean language sql immutable set search_path='' as $$
 select public.compatible_purchase_v09(
 regexp_replace(source_text,'\mTN[ -]+([0-9]{3,5}[A-Z0-9]*)\M','TN\1','gi'),
 regexp_replace(requested,'\mTN[ -]+([0-9]{3,5}[A-Z0-9]*)\M','TN\1','gi'),supplier_code)
$$;
revoke all on function public.compatible_purchase(text,text,text) from public,anon,authenticated;
