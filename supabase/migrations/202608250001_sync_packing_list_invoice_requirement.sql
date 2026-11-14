-- Keep packing-list invoice handling aligned with the source sales order.
-- RGA replacement orders are created with invoice_required = false.
create or replace function public.sync_packing_list_invoice_requirement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  source_invoice_required boolean;
begin
  select so.invoice_required
    into source_invoice_required
    from public.sales_order as so
   where so.id = new.sales_order_id;

  if found then
    new.invoice_required := source_invoice_required;

    if not source_invoice_required then
      new.invoice_generation_status_snapshot := 'not_required';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_zzz_sync_packing_list_invoice_requirement on public.packing_list;

create trigger trg_zzz_sync_packing_list_invoice_requirement
before insert on public.packing_list
for each row
execute function public.sync_packing_list_invoice_requirement();
