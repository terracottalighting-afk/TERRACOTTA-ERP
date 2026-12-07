begin;

create or replace function public.confirm_reviewed_commission_statement(
  p_sales_rep_agency_id uuid,
  p_customer_invoice_ids uuid[],
  p_rate_overrides jsonb,
  p_reviewed_cents jsonb
)
returns table (commission_payment_id uuid, commission_payment_number text)
language plpgsql
security definer
set search_path = public
as $$
declare
  created record;
  saved_cents jsonb;
begin
  if p_reviewed_cents is null or jsonb_typeof(p_reviewed_cents) <> 'object' then
    raise exception 'Provide the reviewed commission amounts by invoice';
  end if;

  if p_rate_overrides = '{}'::jsonb then
    select * into strict created
    from create_draft_commission_statement(p_sales_rep_agency_id, p_customer_invoice_ids);
  else
    select * into strict created
    from create_commission_statement_with_rates(p_sales_rep_agency_id, p_customer_invoice_ids, p_rate_overrides);
  end if;

  select jsonb_object_agg(invoice_id, commission_cents) into saved_cents
  from (
    select cs.customer_invoice_id as invoice_id, sum(cpl.amount_paid) * 100 as commission_cents
    from commission_payment_line cpl
    join commission_snapshot cs on cs.id = cpl.commission_snapshot_id
    where cpl.commission_payment_id = created.commission_payment_id
    group by cs.customer_invoice_id
  ) saved;

  -- Raising an exception rolls back the draft and all of its allocations.
  if saved_cents is distinct from p_reviewed_cents then
    raise exception 'The commission amounts changed. Reopen the review from Paid Invoices and verify the latest amounts.';
  end if;

  return query select created.commission_payment_id, created.commission_payment_number;
end;
$$;

revoke execute on function public.confirm_reviewed_commission_statement(uuid, uuid[], jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.confirm_reviewed_commission_statement(uuid, uuid[], jsonb, jsonb)
  to service_role;

notify pgrst, 'reload schema';
commit;
