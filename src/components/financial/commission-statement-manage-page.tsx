import Link from "next/link";

import { money } from "@/lib/formatters";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

const queueUrl = "/?module=invoices&financial_section=commission&financial_commission_tab=draft";

type Allocation = {
  snapshot_id: string;
  invoice_id: string;
  invoice_number: string;
  customer_name: string;
  commission_base: number;
  commission_rate: number;
  commission_amount: number;
  included: boolean;
};

export async function CommissionStatementManagePage({
  error, paymentId, saveAction,
}: {
  error?: string;
  paymentId?: string;
  saveAction: (data: FormData) => Promise<void>;
}) {
  const supabase = createSupabaseUntypedAdminClient();
  const { data: statement, error: statementError } = paymentId
    ? await supabase.from("commission_payment")
        .select("id, commission_payment_number, sales_rep_agency_id, status, updated_at, sales_rep_agency(name)")
        .eq("id", paymentId).maybeSingle()
    : { data: null, error: null };
  if (statementError) throw new Error(statementError.message);

  if (!statement || statement.status !== "draft") {
    return <section className="dashboard-panel">
      <p>{error ?? "Only statements marked Ready for Payment can be edited."}</p>
      <Link className="text-action" href={queueUrl}>Back to Commission</Link>
    </section>;
  }

  const invoiceAllocations = new Map<string, Allocation[]>();
  const { data, error: candidatesError } = await supabase.rpc("commission_statement_candidates", {
    p_agency_id: statement.sales_rep_agency_id,
    p_statement_id: statement.id,
  });
  if (candidatesError) {
    return <section className="dashboard-panel">
      <p className="form-error">{candidatesError.code === "PGRST202"
        ? "Editing commission statements requires the latest ERP database migration."
        : candidatesError.message}</p>
      <Link className="text-action" href={queueUrl}>Back to Commission</Link>
    </section>;
  }
  for (const allocation of (data ?? []) as Allocation[]) {
    const invoice = invoiceAllocations.get(allocation.invoice_id) ?? [];
    invoice.push(allocation);
    invoiceAllocations.set(allocation.invoice_id, invoice);
  }
  const agencyResult = statement.sales_rep_agency as { name: string } | { name: string }[] | null;
  const agency = Array.isArray(agencyResult) ? agencyResult[0] : agencyResult;

  return <section className="dashboard-panel">
    <section className="account-header">
      <div>
        <h2>Edit Commission Statement</h2>
        <p>{statement.commission_payment_number} | {agency?.name ?? "Sales Agency"}</p>
      </div>
    </section>
    {error ? <p className="form-error">{error}</p> : null}
    <form action={saveAction} key={statement.updated_at}>
      <input name="commission_payment_id" type="hidden" value={statement.id} />
      <input name="statement_version" type="hidden" value={statement.updated_at} />
      <section className="data-section">
        <div className="section-title"><div>
          <h3>Statement Invoices</h3>
          <p>Check an invoice to include it or uncheck it to release it. This statement uses the commission base and rate entered for each included allocation.</p>
        </div></div>
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th scope="col">Include</th><th scope="col">Invoice</th><th scope="col">Customer</th><th scope="col">Commission Base</th><th scope="col">Commission Rate (%)</th><th scope="col">Current Commission</th></tr></thead>
          <tbody>
            {[...invoiceAllocations.entries()].sort(([, a], [, b]) => Number(b.some((line) => line.included)) - Number(a.some((line) => line.included))).map(([invoiceId, allocations]) =>
              allocations.map((line, index) => {
                const allocationName = allocations.length > 1 ? `, allocation ${index + 1}` : "";
                const fieldSuffix = `${invoiceId}:${line.snapshot_id}`;
                return <tr key={line.snapshot_id}>
                  {index === 0 ? <>
                    <td rowSpan={allocations.length}><input aria-label={`Include invoice ${line.invoice_number}`} defaultChecked={allocations.some((item) => item.included)} name="invoice_ids" type="checkbox" value={invoiceId} /></td>
                    <td rowSpan={allocations.length}>{line.invoice_number}</td>
                    <td rowSpan={allocations.length}>{line.customer_name}</td>
                  </> : null}
                  <td><input aria-label={`Commission base for ${line.invoice_number}${allocationName}`} defaultValue={line.commission_base} min="0" max="999999999999.99" name={`base:${fieldSuffix}`} step="0.01" type="number" /></td>
                  <td><input aria-label={`Commission rate for ${line.invoice_number}${allocationName}`} defaultValue={line.commission_rate} min="0" max="100" name={`rate:${fieldSuffix}`} step="0.01" type="number" /></td>
                  <td>{money(line.commission_amount)}</td>
                </tr>;
              }),
            )}
          </tbody>
        </table></div>
      </section>
      <div className="form-actions">
        <button className="primary-action" type="submit">Save Changes</button>
        <Link className="secondary-action" href={queueUrl}>Cancel</Link>
      </div>
    </form>
  </section>;
}
