begin;

create function public.create_commission_statement_with_rates(
  p_sales_rep_agency_id uuid,
  p_customer_invoice_ids uuid[],
  p_rate_overrides jsonb
)
returns table (commission_payment_id uuid, commission_payment_number text)
language plpgsql
security definer
set search_path = public
as $$
declare
  created record;
  statement_version timestamptz;
  statement_lines jsonb;
begin
  if p_rate_overrides is null or jsonb_typeof(p_rate_overrides) <> 'object' then
    raise exception 'Provide commission rates by invoice';
  end if;
  if exists (
    select 1 from jsonb_each_text(p_rate_overrides) as entry(invoice_id, rate)
    where not exists (
      select 1 from unnest(p_customer_invoice_ids) as selected(id)
      where selected.id::text = entry.invoice_id
    ) or entry.rate is null or entry.rate !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$'
  ) then
    raise exception 'Enter a valid rate for each selected invoice with a rate adjustment';
  end if;

  select * into strict created
  from create_draft_commission_statement(p_sales_rep_agency_id, p_customer_invoice_ids);

  select cp.updated_at into statement_version
  from commission_payment cp where cp.id = created.commission_payment_id;

  select jsonb_agg(jsonb_build_object(
    'snapshot_id', candidate.snapshot_id,
    'base', candidate.commission_base,
    'rate', coalesce(p_rate_overrides ->> candidate.invoice_id::text, candidate.commission_rate::text)
  )) into statement_lines
  from commission_statement_candidates(p_sales_rep_agency_id, created.commission_payment_id) candidate
  where candidate.included;

  perform update_commission_statement(created.commission_payment_id, statement_version, statement_lines);
  return query select created.commission_payment_id, created.commission_payment_number;
end;
$$;

revoke execute on function public.create_commission_statement_with_rates(uuid, uuid[], jsonb)
  from public, anon, authenticated;
grant execute on function public.create_commission_statement_with_rates(uuid, uuid[], jsonb)
  to service_role;

notify pgrst, 'reload schema';
commit;
