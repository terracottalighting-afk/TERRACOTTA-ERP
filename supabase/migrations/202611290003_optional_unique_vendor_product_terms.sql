-- Unknown vendor terms are represented as NULL, independently of the ERP product.
alter table public.vendor_product
  alter column vendor_item_number drop not null,
  alter column unit_cost drop not null,
  alter column unit_cost drop default,
  alter column currency drop not null,
  alter column currency drop default,
  drop constraint vendor_product_moq_positive,
  add constraint vendor_product_moq_nonnegative
    check (minimum_order_quantity is null or minimum_order_quantity >= 0),
  add constraint vendor_product_price_requires_currency
    check (unit_cost is null or currency is not null),
  add constraint vendor_product_vendor_product_unique unique (vendor_id, product_id);
