-- distribution_items is security_invoker. Its customers policy must only
-- reference granted columns. purchase_requests_read_company already checks
-- both company membership and ownership for the logged-in seller.
alter policy customers_read_company on public.customers
 using (
  (customers.company_id is null and public.current_profile_role() in ('comprador','conferente','administrador'))
  or (public.current_profile_role() in ('comprador','administrador') and public.has_company_access(customers.company_id))
  or (
   public.current_profile_role()='vendedor'
   and (customers.company_id is null or public.has_company_access(customers.company_id))
   and exists (
    select 1 from public.purchase_requests r
    where r.customer_id=customers.id
   )
  )
 );
