-- The RGA dashboard and order-based RGA request form run through the server-side
-- service role client. Grant only the relations needed by this first RGA workflow.
grant select on table public.rga_available_sales_order_lines to service_role;
grant select, insert on table public.rga to service_role;
grant select, insert on table public.rga_line to service_role;
