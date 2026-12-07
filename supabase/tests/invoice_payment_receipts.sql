begin;

do $test$
declare
  seed public.customer_invoice%rowtype;
  test_actor uuid := gen_random_uuid();
  development_actor uuid := 'a39c67bf-c2e0-49e6-9fdf-8ca198e67a4e';
  test_invoice uuid := gen_random_uuid();
  test_list uuid := gen_random_uuid();
  partial_request uuid := gen_random_uuid();
  final_request uuid := gen_random_uuid();
  partial_payment uuid;
  final_payment uuid;
begin
  select * into seed from public.customer_invoice where invoice_status <> 'void' limit 1;
  if not found then raise exception 'This integration test requires one saved invoice for fixture references'; end if;

  insert into public.user_account (id, email, display_name)
  values (test_actor, test_actor::text || '@example.invalid', 'Payment integration test');
  insert into public.packing_list (
    id, sales_order_id, customer_account_id, ship_to_type, customer_po_number_snapshot, ship_to_snapshot_json
  ) values (test_list, seed.sales_order_id, seed.customer_account_id, seed.ship_to_type, 'Payment test', seed.ship_to_snapshot_json);
  insert into public.customer_invoice (
    id, invoice_number, packing_list_id, brand_id, sales_order_id, customer_account_id, ship_to_type,
    customer_name_snapshot, brand_name_snapshot, ship_to_snapshot_json, subtotal_amount, invoice_status
  ) values (
    test_invoice, 'PAYMENT-TEST-' || test_invoice, test_list, seed.brand_id, seed.sales_order_id,
    seed.customer_account_id, seed.ship_to_type, seed.customer_name_snapshot, seed.brand_name_snapshot,
    seed.ship_to_snapshot_json, 100, 'open'
  );

  partial_payment := public.post_invoice_payment_receipt(partial_request, test_invoice, current_date, 'check', 35.50, 'test partial', 'Receipt test', development_actor);
  if not exists (select 1 from public.customer_invoice where id = test_invoice and balance_due = 64.50 and payment_status = 'partially_paid') then
    raise exception 'Partial payment did not set the balance and status';
  end if;
  if not exists (select 1 from public.customer_payment where id = partial_payment and posted_by_user_id = development_actor
      and amount_received = 35.50 and payment_date = current_date and payment_method = 'check'
      and reference_number = 'test partial' and memo = 'Receipt test') then
    raise exception 'The development receipt did not preserve the payment fields and attribution';
  end if;
  if partial_payment is distinct from public.post_invoice_payment_receipt(partial_request, test_invoice, current_date, 'check', 35.50, 'test partial', 'Receipt test', development_actor) then
    raise exception 'A duplicate partial request must return the original payment';
  end if;

  begin
    perform public.post_invoice_payment_receipt(gen_random_uuid(), test_invoice, current_date, 'ach', 64.51, 'overpayment', '', test_actor);
    raise exception 'Expected overpayment rejection';
  exception when raise_exception then
    if sqlerrm not like '%cannot exceed%balance due%' then raise; end if;
  end;
  begin
    perform public.post_invoice_payment_receipt(partial_request, test_invoice, current_date, 'check', 20, 'test partial', 'Receipt test', development_actor);
    raise exception 'Expected conflicting retry rejection';
  exception when raise_exception then
    if sqlerrm not like '%different details%' then raise; end if;
  end;

  final_payment := public.post_invoice_payment_receipt(final_request, test_invoice, current_date, 'ach', 64.50, 'test final', '', test_actor);
  if final_payment is distinct from public.post_invoice_payment_receipt(final_request, test_invoice, current_date, 'ach', 64.50, 'test final', '', test_actor)
    or not exists (select 1 from public.customer_invoice where id = test_invoice and balance_due = 0 and payment_status = 'paid') then
    raise exception 'Final payment or its retry left an incorrect balance or status';
  end if;
  if (select count(*) from public.customer_payment_application where customer_invoice_id = test_invoice and application_status = 'posted') <> 2
    or (select count(*) from public.audit_log where action = 'record_invoice_payment' and (
      (entity_id = partial_payment and changed_by_user_id = development_actor)
      or (entity_id = final_payment and changed_by_user_id = test_actor))) <> 2 then
    raise exception 'Expected one application and audit record per new payment';
  end if;

  begin
    perform public.reverse_invoice_payment_receipt(test_invoice, final_payment, 'Correction test', development_actor);
    raise exception 'Expected staff receipt reversal rejection';
  exception when raise_exception then
    if sqlerrm not like '%only reverse test receipts%' then raise; end if;
  end;
  perform public.reverse_invoice_payment_receipt(test_invoice, final_payment, 'Correction test', test_actor);
  perform public.reverse_invoice_payment_receipt(test_invoice, final_payment, 'Correction test', test_actor);
  if not exists (select 1 from public.customer_invoice where id = test_invoice and balance_due = 64.50 and payment_status = 'partially_paid')
    or not exists (select 1 from public.customer_payment where id = final_payment and status = 'voided' and void_reason = 'Correction test')
    or not exists (select 1 from public.customer_payment_application where customer_payment_id = final_payment and application_status = 'reversed' and reversed_by_user_id = test_actor)
    or (select count(*) from public.audit_log where entity_id = final_payment and action = 'reverse_invoice_payment') <> 1 then
    raise exception 'Reversal did not preserve history and restore the balance once';
  end if;
  perform public.reverse_invoice_payment_receipt(test_invoice, partial_payment, 'Development correction test', development_actor);
  if not exists (select 1 from public.customer_invoice where id = test_invoice and balance_due = 100 and payment_status = 'unpaid') then
    raise exception 'Reversing the development receipt did not restore the balance';
  end if;
end;
$test$;

rollback;
