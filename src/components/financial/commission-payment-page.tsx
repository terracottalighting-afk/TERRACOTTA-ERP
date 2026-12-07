import Link from "next/link";

import { ModulePlaceholder } from "@/components/ui";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type FormAction = (formData: FormData) => void | Promise<void>;
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export async function CommissionPaymentPage({ error, paymentId, saveAction }: { error?: string; paymentId?: string; saveAction: FormAction }) {
  if (!paymentId) return <ModulePlaceholder moduleName="Commission Payment" />;

  const supabase = createSupabaseUntypedAdminClient();
  const { data: statement, error: statementError } = await supabase.from("commission_payment")
    .select("id, commission_payment_number, payment_type, payment_reference, status, updated_at, commission_payment_line(amount_paid), sales_rep_agency(name)")
    .eq("id", paymentId).maybeSingle();
  if (statementError) throw new Error(statementError.message);
  if (!statement) return <section className="dashboard-panel"><div className="placeholder-panel"><h2>Commission statement not found</h2><Link className="secondary-action" href="/?module=invoices&financial_section=commission&financial_commission_tab=draft">Back to Ready for Payment</Link></div></section>;

  const lines = (statement.commission_payment_line ?? []) as { amount_paid: number }[];
  const total = lines.reduce((sum, line) => sum + Number(line.amount_paid ?? 0), 0);
  const agencyName = (statement.sales_rep_agency as { name?: string } | null)?.name ?? "Sales Agency";
  const backUrl = "/?module=invoices&financial_section=commission&financial_commission_tab=draft";

  return <section className="dashboard-panel commission-payment-panel">
    <header className="account-header">
      <div>
        <h2>Make Commission Payment</h2>
        <p>{statement.commission_payment_number} | {agencyName}</p>
      </div>
    </header>
    <section className="data-section">
      <div className="section-title"><div>
        <h3>Payment Details</h3>
        <p className="fieldset-note">Posting this payment moves the statement to Paid Commission.</p>
      </div></div>
      <form action={saveAction} className="commission-payment-form">
        <input name="commission_payment_id" type="hidden" value={statement.id} />
        <input name="statement_version" type="hidden" value={statement.updated_at} />
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-grid">
          <label>Commission Statement<input disabled value={statement.commission_payment_number} /></label>
          <label>Commission Total<input disabled value={currency.format(total)} /></label>
          <label>Payment Date<input defaultValue={new Date().toISOString().slice(0, 10)} name="payment_date" required type="date" /></label>
          <label>Payment Method
            <select defaultValue={statement.payment_type ?? "ach"} name="payment_type">
              <option value="ach">ACH</option>
              <option value="check">Check</option>
              <option value="cash">Cash</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="form-grid-span">Payment Reference<input defaultValue={statement.payment_reference ?? ""} name="payment_reference" /></label>
        </div>
        <div className="form-actions">
          <button className="primary-action" disabled={statement.status !== "draft"} type="submit">Post Commission Payment</button>
          <Link className="secondary-action" href={backUrl}>Cancel</Link>
        </div>
        {statement.status !== "draft" ? <p className="fieldset-note">Only statements marked Ready for Payment can be paid.</p> : null}
      </form>
    </section>
  </section>;
}
