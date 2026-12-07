begin;

-- Keep line writes out until the triggers and initial totals are in place.
lock table public.vendor_purchase_order_line in share row exclusive mode;

create or replace function public.sync_vendor_purchase_order_subtotals()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  affected_orders uuid[];
begin
  if tg_op = 'INSERT' then
    select array_agg(distinct vendor_purchase_order_id) into affected_orders from new_po_lines;
  elsif tg_op = 'DELETE' then
    select array_agg(distinct vendor_purchase_order_id) into affected_orders from old_po_lines;
  else
    select array_agg(distinct orders.order_id) into affected_orders
    from old_po_lines old_line
    full join new_po_lines new_line using (id)
    cross join lateral (values (old_line.vendor_purchase_order_id), (new_line.vendor_purchase_order_id)) orders(order_id)
    where orders.order_id is not null
      and (
        old_line.vendor_purchase_order_id is distinct from new_line.vendor_purchase_order_id
        or old_line.line_total is distinct from new_line.line_total
        or (old_line.production_status = 'cancelled' or old_line.line_status = 'cancelled')
          is distinct from (new_line.production_status = 'cancelled' or new_line.line_status = 'cancelled')
      );
  end if;

  if affected_orders is null then
    return null;
  end if;

  -- Serialize recalculation for overlapping orders before reading their lines.
  perform id from public.vendor_purchase_order
  where id = any (affected_orders)
  order by id
  for no key update;

  update public.vendor_purchase_order po
  set subtotal_amount = totals.subtotal
  from (
    select header.id, coalesce(sum(line.line_total), 0) as subtotal
    from public.vendor_purchase_order header
    left join public.vendor_purchase_order_line line
      on line.vendor_purchase_order_id = header.id
      and line.production_status <> 'cancelled'
      and line.line_status <> 'cancelled'
    where header.id = any (affected_orders)
    group by header.id
  ) totals
  where po.id = totals.id and po.subtotal_amount is distinct from totals.subtotal;

  return null;
end;
$$;

create trigger sync_vendor_purchase_order_subtotals_insert
after insert on public.vendor_purchase_order_line
referencing new table as new_po_lines
for each statement execute function public.sync_vendor_purchase_order_subtotals();

create trigger sync_vendor_purchase_order_subtotals_update
after update on public.vendor_purchase_order_line
referencing old table as old_po_lines new table as new_po_lines
for each statement execute function public.sync_vendor_purchase_order_subtotals();

create trigger sync_vendor_purchase_order_subtotals_delete
after delete on public.vendor_purchase_order_line
referencing old table as old_po_lines
for each statement execute function public.sync_vendor_purchase_order_subtotals();

-- Use the already-rounded, saved line totals. The generated header total adds
-- existing freight. Currency, freight, and workflow status are left intact.
update public.vendor_purchase_order po
set subtotal_amount = totals.subtotal
from (
  select header.id, coalesce(sum(line.line_total), 0) as subtotal
  from public.vendor_purchase_order header
  left join public.vendor_purchase_order_line line
    on line.vendor_purchase_order_id = header.id
    and line.production_status <> 'cancelled'
    and line.line_status <> 'cancelled'
  group by header.id
) totals
where po.id = totals.id and po.subtotal_amount is distinct from totals.subtotal;

commit;
