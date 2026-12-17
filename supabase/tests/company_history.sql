begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); 
begin
 if public.purchase_origin(a,null,null) is distinct from a or public.purchase_origin(null,b,b) is distinct from b then raise exception 'HIST-01'; end if;
 if public.purchase_origin(null,null,a) is not null or public.purchase_origin(a,b,a) is not null or public.purchase_origin(a,a,b) is not null then raise exception 'HIST-06'; end if;
end $$;
rollback;
