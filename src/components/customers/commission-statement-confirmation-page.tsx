import Link from "next/link";

import { AgencyBreadcrumb } from "@/components/customers/agency-header";
import { ModulePlaceholder } from "@/components/ui";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { CommissionStatementInvoiceReview, type CommissionReviewInvoice } from "./commission-statement-invoice-review";

type FormAction = (previousError: string, formData: FormData) => Promise<string>;
type StatementStatus = { status: string };
type Snapshot = {
  commission_amount: number;
  commission_base_amount: number;
  original_commission_base_amount: number;
  commission_percent: number;
  commission_status: string;
  customer_invoice_id: string;
  paid_amount: number;
  sales_order_id: string;
  commission_payment_line: { commission_payment: StatementStatus | StatementStatus[] | null }[];
};
type CreditApplication = { amount_applied: number; credit_memo_id: string; customer_invoice_id: string };
type CreditMemo = { credit_memo_number: string; id: string };
type SalesOrder = { customer_po_number: string; id: string };

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export async function CommissionStatementConfirmationPage({ agencyId, confirmAction, error, invoiceIds }: { agencyId?: string; confirmAction: FormAction; error?: string; invoiceIds?: string }) {
  if (!agencyId) return <ModulePlaceholder moduleName="Commission Statement" />;

  const selectedInvoiceIds = [...new Set((invoiceIds ?? "").split(",").filter(Boolean))];
  const hasSelection = selectedInvoiceIds.length > 0;
  const emptyResult = { data: [], error: null };

  const supabase = createSupabaseUntypedAdminClient();
  const [{ data: agency, error: agencyError }, { data: snapshots, error: snapshotsError }, { data: invoices, error: invoicesError }, { data: creditApplications, error: creditApplicationsError }] = await Promise.all([
    supabase.from("sales_rep_agency").select("name").eq("id", agencyId).maybeSingle(),
    hasSelection ? supabase.from("commission_snapshot").select("customer_invoice_id, sales_order_id, commission_base_amount, original_commission_base_amount, commission_percent, commission_amount, commission_status, paid_amount, commission_payment_line(commission_payment(status))").eq("sales_rep_agency_id", agencyId).in("customer_invoice_id", selectedInvoiceIds) : emptyResult,
    hasSelection ? supabase.from("customer_invoice").select("id, invoice_number, invoice_date, customer_name_snapshot, brand_name_snapshot, total_amount, subtotal_amount, freight_amount, dropship_fee_amount, tax_amount, credit_applied_amount").eq("payment_status", "paid").eq("commission_payable", true).neq("invoice_status", "void").in("id", selectedInvoiceIds).order("invoice_date", { ascending: false }).order("invoice_number", { ascending: false }) : emptyResult,
    hasSelection ? supabase.from("credit_memo_application").select("customer_invoice_id, credit_memo_id, amount_applied").in("customer_invoice_id", selectedInvoiceIds).eq("application_status", "posted") : emptyResult,
  ]);
  if (agencyError || snapshotsError || invoicesError || creditApplicationsError) throw new Error(agencyError?.message ?? snapshotsError?.message ?? invoicesError?.message ?? creditApplicationsError?.message ?? "Unable to load commission statement details.");

  const agencySnapshots: Snapshot[] = snapshots ?? [];
  const reservedInvoiceIds = new Set<string>();
  const eligibleAllocations = new Map<string, Snapshot[]>();
  for (const snapshot of agencySnapshots) {
    const reserved = snapshot.commission_payment_line.some(({ commission_payment: relation }) => {
      const statement = Array.isArray(relation) ? relation[0] : relation;
      return statement?.status !== "voided";
    });
    if (reserved) reservedInvoiceIds.add(snapshot.customer_invoice_id);
    if (snapshot.commission_status !== "commission_ready" || Number(snapshot.commission_amount) <= Number(snapshot.paid_amount)) continue;
    const allocations = eligibleAllocations.get(snapshot.customer_invoice_id) ?? [];
    allocations.push(snapshot);
    eligibleAllocations.set(snapshot.customer_invoice_id, allocations);
  }
  const appliedCreditApplications = (creditApplications ?? []) as CreditApplication[];
  const creditMemoIds = [...new Set(appliedCreditApplications.map((application) => application.credit_memo_id))];
  const salesOrderIds = [...new Set(agencySnapshots.map((snapshot) => snapshot.sales_order_id))];
  const [{ data: salesOrders, error: salesOrdersError }, { data: creditMemos, error: creditMemosError }] = await Promise.all([
    salesOrderIds.length
      ? supabase.from("sales_order").select("id, customer_po_number").in("id", salesOrderIds)
      : Promise.resolve({ data: [] as SalesOrder[], error: null }),
    creditMemoIds.length
      ? supabase.from("credit_memo").select("id, credit_memo_number").in("id", creditMemoIds)
      : Promise.resolve({ data: [] as CreditMemo[], error: null }),
  ]);
  if (salesOrdersError || creditMemosError) throw new Error(salesOrdersError?.message ?? creditMemosError?.message ?? "Unable to load commission statement references.");
  const salesOrderById = new Map((salesOrders ?? []).map((salesOrder: SalesOrder) => [salesOrder.id, salesOrder]));
  const creditMemoNumberById = new Map((creditMemos ?? []).map((creditMemo: CreditMemo) => [creditMemo.id, creditMemo.credit_memo_number]));
  const creditApplicationTextByInvoiceId = new Map<string, string>();
  for (const application of appliedCreditApplications) {
    const value = `${creditMemoNumberById.get(application.credit_memo_id) ?? "Credit memo"} | ${currency.format(Number(application.amount_applied ?? 0))}`;
    creditApplicationTextByInvoiceId.set(application.customer_invoice_id, [
      creditApplicationTextByInvoiceId.get(application.customer_invoice_id),
      value,
    ].filter(Boolean).join(", "));
  }
  const readyInvoices: CommissionReviewInvoice[] = [];
  for (const invoice of invoices ?? []) {
    const allocations = eligibleAllocations.get(invoice.id);
    if (!allocations?.length || reservedInvoiceIds.has(invoice.id)) continue;
    readyInvoices.push({
      id: invoice.id,
      number: invoice.invoice_number,
      purchaseOrder: salesOrderById.get(allocations[0].sales_order_id)?.customer_po_number ?? "Not set",
      customer: invoice.customer_name_snapshot,
      date: invoice.invoice_date,
      brand: invoice.brand_name_snapshot,
      invoiceAmount: Number(invoice.total_amount ?? 0),
      subtotal: Number(invoice.subtotal_amount ?? 0),
      freight: Number(invoice.freight_amount ?? 0),
      dropship: Number(invoice.dropship_fee_amount ?? 0),
      tax: Number(invoice.tax_amount ?? 0),
      creditApplied: Number(invoice.credit_applied_amount),
      creditReferences: creditApplicationTextByInvoiceId.get(invoice.id) ?? "",
      allocations: allocations.map((snapshot) => ({
        originalBase: Number(snapshot.original_commission_base_amount ?? snapshot.commission_base_amount),
        base: Number(snapshot.commission_base_amount),
        rate: Number(snapshot.commission_percent),
        commission: Number(snapshot.commission_amount) - Number(snapshot.paid_amount),
        paid: Number(snapshot.paid_amount),
      })),
    });
  }
  const backUrl = `/?module=sales-rep-agency&agency=${agencyId}&agency_tab=commissions&commission_tab=ready`;
  const agencyName = agency?.name ?? "Sales Rep Agency";

  return <>
    <header className="module-dashboard-header commission-statement-heading">
      <AgencyBreadcrumb
        agency={{ id: agencyId, name: agencyName }}
        section={{ href: backUrl, label: "Commissions" }}
        title="Confirm Commission Statement"
      />
    </header>
    <section className="dashboard-panel commission-confirmation-panel">
      <header className="account-header">
        <div><h1>Confirm Commission Statement</h1><p>{agencyName}</p></div>
      </header>
      <section className="data-section">
        <div className="section-title"><h2>Selected Ready Invoices</h2></div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {readyInvoices.length
          ? <CommissionStatementInvoiceReview agencyId={agencyId} backUrl={backUrl} confirmAction={confirmAction} invoices={readyInvoices} />
          : <div className="commission-review-actions">
            <p className="fieldset-note">{hasSelection ? "None of the selected invoices are currently ready for commission." : "Select at least one ready invoice before creating a commission statement."}</p>
            <Link className="secondary-action" href={backUrl}>Back to Paid Invoices</Link>
          </div>}
      </section>
    </section>
  </>;
}
