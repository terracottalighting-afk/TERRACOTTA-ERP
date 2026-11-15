begin;

alter table public.sales_order
  add column if not exists status_reason text;

update public.sales_order
set status_reason = 'Legacy status - reason was not recorded.'
where status in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status)
  and nullif(btrim(status_reason), '') is null;

update public.sales_order
set status_reason = null
where status not in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status);

alter table public.sales_order
  drop constraint if exists sales_order_status_reason_check;

alter table public.sales_order
  add constraint sales_order_status_reason_check check (
    (status in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status)
      and nullif(btrim(status_reason), '') is not null)
    or
    (status not in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status)
      and status_reason is null)
  );

commit;
