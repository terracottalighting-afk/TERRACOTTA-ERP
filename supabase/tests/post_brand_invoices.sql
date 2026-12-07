begin;

-- Run the deployed posting guard using temporary records and a posting stub.
create temporary table freight_shipment (id uuid, status text);
create temporary table sales_order (id uuid, commission_payable boolean);
create temporary table packing_list (
  id uuid, freight_shipment_id uuid, sales_order_id uuid, invoice_required boolean,
  status text, invoice_generation_status_snapshot text, ship_date date,
  shipping_fee numeric, dropship_fee_amount numeric, commission_payable_snapshot boolean, test_mode text
);
create temporary table packing_list_line (
  packing_list_id uuid, brand_id_snapshot uuid, brand_name_snapshot text, line_total numeric
);
create temporary table customer_invoice (
  id uuid default gen_random_uuid(), packing_list_id uuid, brand_id uuid, invoice_status text,
  invoice_date date, due_date date, payment_terms_snapshot text, subtotal_amount numeric, freight_amount numeric,
  dropship_fee_amount numeric, tax_amount numeric, total_amount numeric, commission_payable boolean
);
create temporary table sales_rep_agency (id uuid, name text);
create temporary table commission_snapshot (
  customer_invoice_id uuid, sales_rep_agency_id uuid, commission_amount numeric, commission_percent numeric
);

create function pg_temp.create_invoices_with_freight_audit(
  uuid, date, jsonb, jsonb, jsonb, text, integer, numeric, jsonb, jsonb, text, uuid
)
returns setof uuid
language plpgsql
as $$
declare
  packed pg_temp.packing_list%rowtype;
  brand record;
  new_invoice uuid;
  rate numeric;
begin
  select * into packed from pg_temp.packing_list where id = $1;
  for brand in
    select brand_id_snapshot as id, sum(line_total) as subtotal
    from pg_temp.packing_list_line where packing_list_id = $1
    group by brand_id_snapshot order by brand_id_snapshot
  loop
    insert into pg_temp.customer_invoice (
      packing_list_id, brand_id, invoice_status, invoice_date, due_date, payment_terms_snapshot, subtotal_amount,
      freight_amount, dropship_fee_amount, tax_amount, total_amount, commission_payable
    ) values (
      $1, brand.id, 'open', $2, coalesce(packed.ship_date, $2) + $7, $6, brand.subtotal,
      ($3 ->> brand.id::text)::numeric, 0, 0, brand.subtotal + ($3 ->> brand.id::text)::numeric, true
    ) returning id into new_invoice;
    rate := case when packed.test_mode = 'changed_commission' then 20 else 10 end;
    insert into pg_temp.commission_snapshot
    select new_invoice, id, round(brand.subtotal * rate / 100, 2), rate from pg_temp.sales_rep_agency;
    return next new_invoice;
    exit when packed.test_mode = 'partial';
  end loop;
  update pg_temp.packing_list set invoice_generation_status_snapshot = 'fully_invoiced_by_brand', shipping_fee = $8 where id = $1;
end;
$$;

do $test$
declare
  packing_id uuid := gen_random_uuid();
  shipment_id uuid := gen_random_uuid();
  order_id uuid := gen_random_uuid();
  brand_one uuid := gen_random_uuid();
  brand_two uuid := gen_random_uuid();
  freight jsonb := jsonb_build_object(brand_one, 80, brand_two, 20);
  reviewed jsonb;
  scenario record;
  created_ids uuid[];
  retried_ids uuid[];
begin
  execute replace(
    pg_get_functiondef('public.post_brand_invoices(uuid,date,jsonb,jsonb,jsonb,text,integer,numeric,jsonb,jsonb,text,jsonb,uuid)'::regprocedure),
    'public.', 'pg_temp.'
  );
  insert into pg_temp.freight_shipment values (shipment_id, 'shipped');
  insert into pg_temp.sales_order values (order_id, true);
  insert into pg_temp.packing_list values (
    packing_id, shipment_id, order_id, true, 'shipped', 'not_invoiced', date '2026-12-03', 0, 0, true, ''
  );
  insert into pg_temp.packing_list_line values (packing_id, brand_one, 'Brand One', 7396), (packing_id, brand_two, 'Brand Two', 1149);
  insert into pg_temp.sales_rep_agency values (gen_random_uuid(), 'Sample Payee');
  reviewed := jsonb_build_object(
    'invoiceDate', '2026-12-10', 'shipmentDate', '2026-12-03', 'dueDate', '2027-01-02',
    'brands', jsonb_build_object(
      brand_one, '{"subtotal":7396,"freight":80,"dropship":0,"tax":0,"invoiceTotal":7476,"commissionPayable":true,"commissionAmount":739.60,"commissionRate":10,"commissionPayee":"Sample Payee"}'::jsonb,
      brand_two, '{"subtotal":1149,"freight":20,"dropship":0,"tax":0,"invoiceTotal":1169,"commissionPayable":true,"commissionAmount":114.90,"commissionRate":10,"commissionPayee":"Sample Payee"}'::jsonb
    )
  );

  for scenario in select * from (values
    ('pending', '', reviewed, '{}'::jsonb, 'Confirm the shipment'),
    ('shipped', '', reviewed || '{"dueDate":"2027-01-09"}', '{}'::jsonb, 'The invoice or shipment dates changed'),
    ('shipped', '', reviewed, jsonb_build_object(brand_one, 1.001), 'Enter valid freight, drop-ship, and tax amounts'),
    ('shipped', '', reviewed, jsonb_build_object(brand_one, 20), 'The reviewed freight, drop-ship fee, or tax for'),
    ('shipped', '', jsonb_set(reviewed, array['brands', brand_one::text, 'subtotal'], '1'), '{}'::jsonb, 'The reviewed product subtotal or invoice total'),
    ('shipped', 'partial', reviewed, '{}'::jsonb, 'The full set of brand invoices could not be created'),
    ('shipped', 'changed_commission', reviewed, '{}'::jsonb, 'Commission settings changed')
  ) cases(shipment_status, test_mode, review, tax, expected_error)
  loop
    update pg_temp.freight_shipment set status = scenario.shipment_status;
    update pg_temp.packing_list set test_mode = scenario.test_mode;
    begin
      perform pg_temp.post_brand_invoices(
        packing_id, date '2026-12-10', freight, '{}', scenario.tax, 'Net 30', 30,
        100, '{}', '{}', 'Approved freight', scenario.review
      );
      raise exception 'Expected failure: %', scenario.expected_error;
    exception when raise_exception then
      if sqlerrm not like scenario.expected_error || '%' then raise; end if;
    end;
    if exists (select 1 from pg_temp.customer_invoice)
      or exists (select 1 from pg_temp.commission_snapshot)
      or (select invoice_generation_status_snapshot from pg_temp.packing_list) <> 'not_invoiced' then
      raise exception 'Posting left a partial set after %', scenario.expected_error;
    end if;
  end loop;
  insert into pg_temp.customer_invoice(packing_list_id, brand_id, invoice_status)
  values (packing_id, brand_one, 'open');
  begin
    perform pg_temp.post_brand_invoices(
      packing_id, date '2026-12-10', freight, '{}', '{}', 'Net 30', 30,
      100, '{}', '{}', 'Approved freight', reviewed
    );
    raise exception 'Expected a pre-existing partial set to be rejected';
  exception when raise_exception then
    if sqlerrm not like 'This packing list has an incomplete or inconsistent invoice set%' then raise; end if;
  end;
  if (select count(*) from pg_temp.customer_invoice) <> 1 then
    raise exception 'Posting modified a pre-existing partial invoice set';
  end if;
  delete from pg_temp.customer_invoice;

  update pg_temp.packing_list set test_mode = '';
  select array_agg(id order by id) into created_ids from pg_temp.post_brand_invoices(
    packing_id, date '2026-12-10', freight, '{}', '{}', 'Net 30', 30,
    100, '{}', '{}', 'Approved freight', reviewed
  ) as posted(id);
  select array_agg(id order by id) into retried_ids from pg_temp.post_brand_invoices(
    packing_id, date '2026-12-10', freight, '{}', '{}', 'Net 30', 30,
    100, '{}', '{}', 'Approved freight', reviewed
  ) as posted(id);
  if coalesce(cardinality(created_ids), 0) <> 2 or created_ids is distinct from retried_ids
    or (select count(*) from pg_temp.customer_invoice) <> 2
    or (select sum(total_amount) from pg_temp.customer_invoice) <> 8645
    or (select sum(commission_amount) from pg_temp.commission_snapshot) <> 854.50 then
    raise exception 'Expected two matching invoice IDs on the first request and retry';
  end if;

  -- An already invoiced packing list must not report success for incompatible freight.
  begin
    perform pg_temp.post_brand_invoices(
      packing_id, date '2026-12-10', jsonb_build_object(brand_one, 70, brand_two, 30),
      '{}', '{}', 'Net 30', 30, 100, '{}', '{}', 'Approved freight', reviewed
    );
    raise exception 'Expected a conflicting freight retry to be rejected';
  exception when raise_exception then
    if sqlerrm not like 'The saved invoices differ from this confirmation%' then raise; end if;
  end;
  if (select count(*) from pg_temp.customer_invoice) <> 2
    or (select freight_amount from pg_temp.customer_invoice where brand_id = brand_one) <> 80 then
    raise exception 'Conflicting retry changed the original invoice set';
  end if;
end;
$test$;

rollback;
