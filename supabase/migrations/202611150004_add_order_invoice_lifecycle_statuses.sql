alter type public.sales_order_status add value if not exists 'pending_invoicing';
alter type public.sales_order_status add value if not exists 'partial_closed';
