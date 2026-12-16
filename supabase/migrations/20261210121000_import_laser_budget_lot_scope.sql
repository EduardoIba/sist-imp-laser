create function public.validate_supplier_budget_item_lot()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.matched_request_id is not null and not exists(
  select 1 from public.supplier_budgets b
  join public.purchase_requests r on r.id=new.matched_request_id
   and r.company_id=b.company_id and r.supplier_id=b.supplier_id
   and r.batch_id=b.batch_id and r.status<>'cancelled'
  where b.id=new.budget_id
 ) then
  raise exception 'Solicitacao nao pertence ao lote e fornecedor do orcamento';
 end if;
 return new;
end $$;

revoke all on function public.validate_supplier_budget_item_lot() from public,anon,authenticated;
create trigger supplier_budget_item_lot_guard
before insert or update of budget_id,matched_request_id on public.supplier_budget_items
for each row execute function public.validate_supplier_budget_item_lot();
