begin;

-- Void and Cancelled represented the same terminal, unshipped order outcome.
-- Keep the legacy enum value for PostgreSQL compatibility, but migrate all data
-- and prevent the application from creating any new Void orders.
update public.sales_order
set status = 'cancelled'::public.sales_order_status,
    updated_at = now()
where status = 'void'::public.sales_order_status;

commit;
