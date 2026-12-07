begin;

-- Exercise the deployed wrapper against temporary tables and a posting stub.
create temporary table packing_list (
  id uuid primary key,
  sales_order_id uuid,
  shipping_fee numeric
);
create temporary table packing_list_line (
  packing_list_id uuid,
  brand_id_snapshot uuid
);
create temporary table customer_invoice (
  id uuid default gen_random_uuid(),
  freight_amount numeric
);
create temporary table audit_log (
  entity_type text,
  entity_id uuid,
  action text,
  changed_by_user_id uuid,
  old_values_json jsonb,
  new_values_json jsonb check (new_values_json ->> 'reason' <> 'Reject this audit')
);

create function pg_temp.create_invoices_from_packing_list_with_terms(
  uuid, date, jsonb, jsonb, jsonb, text, integer, numeric, jsonb, jsonb
)
returns setof uuid
language plpgsql
as $$
begin
  update pg_temp.packing_list set shipping_fee = $8 where id = $1;
  return query
    insert into pg_temp.customer_invoice(freight_amount)
    select value::numeric from jsonb_each_text($3)
    returning id;
end;
$$;

do $test$
declare
  packing_id uuid := gen_random_uuid();
  brand_one uuid := gen_random_uuid();
  brand_two uuid := gen_random_uuid();
  staff_id uuid := gen_random_uuid();
  charges jsonb := jsonb_build_object(brand_one, 150, brand_two, 50);
  created_count integer;
begin
  execute replace(
    pg_get_functiondef('public.create_invoices_with_freight_audit(uuid,date,jsonb,jsonb,jsonb,text,integer,numeric,jsonb,jsonb,text,uuid)'::regprocedure),
    'public.', 'pg_temp.'
  );
  insert into pg_temp.packing_list values (packing_id, gen_random_uuid(), 0);
  insert into pg_temp.packing_list_line values (packing_id, brand_one), (packing_id, brand_two);

  begin
    perform pg_temp.create_invoices_with_freight_audit(
      packing_id, current_date, charges, '{}', '{}', 'Net 30', 30,
      200, '{}', '{}', '   ', staff_id
    );
    raise exception 'Expected blank override reason to be rejected';
  exception when raise_exception then
    if sqlerrm <> 'Enter a free freight override reason of up to 500 characters' then raise; end if;
  end;

  begin
    perform pg_temp.create_invoices_with_freight_audit(
      packing_id, current_date, jsonb_build_object(brand_one, 150), '{}', '{}', 'Net 30', 30,
      200, '{}', '{}', 'Customer approved freight', staff_id
    );
    raise exception 'Expected unmatched customer freight to be rejected';
  exception when raise_exception then
    if sqlerrm <> 'Brand freight allocations must equal the customer freight charge' then raise; end if;
  end;

  begin
    perform pg_temp.create_invoices_with_freight_audit(
      packing_id, current_date, charges, '{}', '{}', 'Net 30', 30,
      200, '{}', '{}', 'Reject this audit', staff_id
    );
    raise exception 'Expected audit insert to fail';
  exception when check_violation then null;
  end;
  if exists (select 1 from pg_temp.customer_invoice)
    or exists (select 1 from pg_temp.audit_log)
    or (select shipping_fee from pg_temp.packing_list where id = packing_id) <> 0 then
    raise exception 'Invoice creation or freight update survived the audit failure';
  end if;

  select count(*) into created_count
  from pg_temp.create_invoices_with_freight_audit(
    packing_id, current_date, charges, '{}', '{}', 'Net 30', 30,
    200, '{}', '{}', 'Customer approved freight', staff_id
  );
  if created_count <> 2 or (
    select count(*)
    from pg_temp.audit_log audit
    join pg_temp.customer_invoice invoice on invoice.id = audit.entity_id
    where audit.entity_type = 'customer_invoice'
      and audit.action = 'free_freight_override'
      and audit.changed_by_user_id = staff_id
      and audit.old_values_json ->> 'customer_freight_charge' = '0'
      and audit.new_values_json ->> 'reason' = 'Customer approved freight'
      and (audit.new_values_json ->> 'customer_freight_charge')::numeric = 200
      and (audit.new_values_json ->> 'brand_freight_charge')::numeric = invoice.freight_amount
  ) <> 2 then
    raise exception 'Expected an override audit linked to each created invoice';
  end if;
end;
$test$;

rollback;
