create or replace function public.refresh_sales_order_after_shipping(target_sales_order_id uuid)
returns void
language plpgsql
as $$
declare
  required_quantity numeric := 0;
  shipped_quantity numeric := 0;
  invoiced_quantity numeric := 0;
  invoice_is_required boolean := false;
  next_status public.sales_order_status;
begin
  update public.sales_order_line sol
  set line_status = case
      when quantity_cancelled + quantity_cleared + quantity_shipped >= quantity_ordered then 'shipped'::public.sales_order_line_status
      when quantity_shipped > 0 then 'partial'::public.sales_order_line_status
      else line_status
    end,
    updated_at = now()
  where sol.sales_order_id = target_sales_order_id;

  select
    coalesce(sum(greatest(quantity_ordered - quantity_cancelled - quantity_cleared, 0)), 0),
    coalesce(sum(quantity_shipped), 0)
  into required_quantity, shipped_quantity
  from public.sales_order_line
  where sales_order_id = target_sales_order_id;

  select exists (
    select 1
    from public.packing_list
    where sales_order_id = target_sales_order_id
      and invoice_required
  ) into invoice_is_required;

  select coalesce(sum(cil.quantity_invoiced), 0)
  into invoiced_quantity
  from public.customer_invoice_line cil
  join public.customer_invoice ci on ci.id = cil.customer_invoice_id
  where ci.sales_order_id = target_sales_order_id
    and ci.invoice_status <> 'void'::public.customer_invoice_status;

  if shipped_quantity <= 0 then
    return;
  elsif shipped_quantity >= required_quantity then
    if not invoice_is_required or invoiced_quantity >= required_quantity then
      next_status := 'closed'::public.sales_order_status;
    else
      next_status := 'pending_invoicing'::public.sales_order_status;
    end if;
  elsif not invoice_is_required then
    next_status := 'partially_shipped'::public.sales_order_status;
  elsif invoiced_quantity >= shipped_quantity then
    next_status := 'partial_closed'::public.sales_order_status;
  else
    next_status := 'pending_invoicing'::public.sales_order_status;
  end if;

  update public.sales_order
  set status = next_status,
      closed_at = case when next_status = 'closed'::public.sales_order_status then coalesce(closed_at, now()) else null end,
      updated_at = now()
  where id = target_sales_order_id
    and status not in (
      'cancelled'::public.sales_order_status,
      'deleted'::public.sales_order_status,
      'converted'::public.sales_order_status
    );
end;
$$;

create or replace function public.refresh_sales_order_after_invoice_line_change()
returns trigger
language plpgsql
as $$
declare
  affected_order_id uuid;
begin
  if tg_op = 'DELETE' then
    select sales_order_id into affected_order_id
    from public.customer_invoice
    where id = old.customer_invoice_id;
    if affected_order_id is not null then
      perform public.refresh_sales_order_after_shipping(affected_order_id);
    end if;
    return old;
  end if;
  select sales_order_id into affected_order_id
  from public.customer_invoice
  where id = new.customer_invoice_id;
  if affected_order_id is not null then
    perform public.refresh_sales_order_after_shipping(affected_order_id);
  end if;
  return new;
end;
$$;

create or replace function public.refresh_sales_order_after_invoice_status_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_sales_order_after_shipping(old.sales_order_id);
    return old;
  end if;
  perform public.refresh_sales_order_after_shipping(new.sales_order_id);
  return new;
end;
$$;

drop trigger if exists refresh_sales_order_after_invoice_line_change on public.customer_invoice_line;
create trigger refresh_sales_order_after_invoice_line_change
  after insert or update or delete
  on public.customer_invoice_line
  for each row execute function public.refresh_sales_order_after_invoice_line_change();

drop trigger if exists refresh_sales_order_after_invoice_status_change on public.customer_invoice;
create trigger refresh_sales_order_after_invoice_status_change
  after update or delete
  on public.customer_invoice
  for each row execute function public.refresh_sales_order_after_invoice_status_change();

do $$
declare
  order_row record;
begin
  for order_row in
    select id
    from public.sales_order
    where status in (
      'open'::public.sales_order_status,
      'partially_shipped'::public.sales_order_status,
      'shipped'::public.sales_order_status,
      'closed'::public.sales_order_status,
      'pending_invoicing'::public.sales_order_status,
      'partial_closed'::public.sales_order_status
    )
  loop
    perform public.refresh_sales_order_after_shipping(order_row.id);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
