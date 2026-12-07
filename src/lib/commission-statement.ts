import "server-only";

import { commissionStatementDate } from "@/lib/formatters";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export function commissionStatementPdfFilename(statementNumber: string) {
  const safeNumber = statementNumber.replace(/[^a-zA-Z0-9_-]+/g, "-");
  return `commission-statement-${safeNumber || "download"}.pdf`;
}

type CommissionPaymentLine = {
  amount_paid: number;
  commission_snapshot_id: string;
  statement_base?: number | null;
  statement_rate?: number | null;
};
type CommissionSnapshot = {
  commission_base_amount: number;
  commission_percent: number;
  customer_invoice_id: string;
  id: string;
  sales_order_id: string;
};
type Invoice = {
  customer_name_snapshot: string;
  id: string;
  invoice_number: string;
  total_amount: number | null;
};
type SalesOrder = { customer_po_number: string; id: string };
type CreditApplication = {
  amount_applied: number;
  credit_memo_id: string;
  customer_invoice_id: string;
};
type CreditMemo = { credit_memo_number: string; id: string };

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export async function loadCommissionStatement(paymentId: string) {
  const supabase = createSupabaseUntypedAdminClient();
  const [statementResult, linesResult] = await Promise.all([
    supabase
      .from("commission_payment")
      .select("id, commission_payment_number, sales_rep_agency_id, created_at, payment_date, payment_type, payment_reference, status, void_reason")
      .eq("id", paymentId)
      .maybeSingle(),
    supabase
      .from("commission_payment_line")
      .select("*")
      .eq("commission_payment_id", paymentId),
  ]);
  if (statementResult.error || linesResult.error) {
    throw new Error(
      statementResult.error?.message ??
        linesResult.error?.message ??
        "Unable to load commission statement.",
    );
  }
  if (!statementResult.data) return null;

  const statement = statementResult.data;
  const lines = (linesResult.data ?? []) as CommissionPaymentLine[];
  const snapshotIds = lines.map((line) => line.commission_snapshot_id);
  const [agencyResult, snapshotsResult] = await Promise.all([
    supabase
      .from("sales_rep_agency")
      .select("id, name, email")
      .eq("id", statement.sales_rep_agency_id)
      .maybeSingle(),
    snapshotIds.length
      ? supabase
          .from("commission_snapshot")
          .select("id, customer_invoice_id, sales_order_id, commission_base_amount, commission_percent")
          .in("id", snapshotIds)
      : Promise.resolve({ data: [] as CommissionSnapshot[], error: null }),
  ]);
  if (agencyResult.error || snapshotsResult.error) {
    throw new Error(
      agencyResult.error?.message ??
        snapshotsResult.error?.message ??
        "Unable to load commission statement details.",
    );
  }

  const snapshots = (snapshotsResult.data ?? []) as CommissionSnapshot[];
  const invoiceIds = [...new Set(snapshots.map((snapshot) => snapshot.customer_invoice_id))];
  const salesOrderIds = [...new Set(snapshots.map((snapshot) => snapshot.sales_order_id))];
  const [invoicesResult, salesOrdersResult, creditApplicationsResult] = await Promise.all([
    invoiceIds.length
      ? supabase
          .from("customer_invoice")
          .select("id, invoice_number, customer_name_snapshot, total_amount")
          .in("id", invoiceIds)
      : Promise.resolve({ data: [] as Invoice[], error: null }),
    salesOrderIds.length
      ? supabase
          .from("sales_order")
          .select("id, customer_po_number")
          .in("id", salesOrderIds)
      : Promise.resolve({ data: [] as SalesOrder[], error: null }),
    invoiceIds.length
      ? supabase
          .from("credit_memo_application")
          .select("customer_invoice_id, credit_memo_id, amount_applied")
          .in("customer_invoice_id", invoiceIds)
          .eq("application_status", "posted")
      : Promise.resolve({ data: [] as CreditApplication[], error: null }),
  ]);
  if (invoicesResult.error || salesOrdersResult.error || creditApplicationsResult.error) {
    throw new Error(
      invoicesResult.error?.message ??
        salesOrdersResult.error?.message ??
        creditApplicationsResult.error?.message ??
        "Unable to load commission statement invoice details.",
    );
  }

  const invoiceById = new Map(
    ((invoicesResult.data ?? []) as Invoice[]).map((invoice) => [invoice.id, invoice]),
  );
  const salesOrderById = new Map(
    ((salesOrdersResult.data ?? []) as SalesOrder[]).map((order) => [order.id, order]),
  );
  const snapshotById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const appliedCreditApplications = (creditApplicationsResult.data ?? []) as CreditApplication[];
  const creditMemoIds = [...new Set(appliedCreditApplications.map((application) => application.credit_memo_id))];
  const { data: creditMemos, error: creditMemosError } = creditMemoIds.length
    ? await supabase
        .from("credit_memo")
        .select("id, credit_memo_number")
        .in("id", creditMemoIds)
    : { data: [] as CreditMemo[], error: null };
  if (creditMemosError) throw new Error(creditMemosError.message);
  const creditMemoNumberById = new Map(
    ((creditMemos ?? []) as CreditMemo[]).map((creditMemo) => [
      creditMemo.id,
      creditMemo.credit_memo_number,
    ]),
  );
  const creditAppliedTextByInvoiceId = new Map<string, string>();
  for (const application of appliedCreditApplications) {
    const applicationText = `${creditMemoNumberById.get(application.credit_memo_id) ?? "Credit memo"} | ${currency.format(Number(application.amount_applied ?? 0))}`;
    creditAppliedTextByInvoiceId.set(application.customer_invoice_id, [
      creditAppliedTextByInvoiceId.get(application.customer_invoice_id),
      applicationText,
    ].filter(Boolean).join(", "));
  }

  const rowsByInvoiceId = new Map<string, {
    adjustedBase: number;
    commission: number;
    invoice: Invoice | undefined;
    purchaseOrder: string;
    rates: Set<number>;
  }>();
  for (const line of lines) {
    const snapshot = snapshotById.get(line.commission_snapshot_id);
    if (!snapshot) continue;

    const adjustedBase = Number(line.statement_base ?? snapshot.commission_base_amount ?? 0);
    const rate = Number(line.statement_rate ?? snapshot.commission_percent ?? 0);
    const existing = rowsByInvoiceId.get(snapshot.customer_invoice_id);
    if (existing) {
      existing.adjustedBase += adjustedBase;
      existing.commission += Number(line.amount_paid ?? 0);
      existing.rates.add(rate);
      continue;
    }

    rowsByInvoiceId.set(snapshot.customer_invoice_id, {
      adjustedBase,
      commission: Number(line.amount_paid ?? 0),
      invoice: invoiceById.get(snapshot.customer_invoice_id),
      purchaseOrder:
        salesOrderById.get(snapshot.sales_order_id)?.customer_po_number ??
        "Not set",
      rates: new Set([rate]),
    });
  }
  const rows = [...rowsByInvoiceId.entries()];
  const total = rows.reduce((sum, [, row]) => sum + row.commission, 0);
  const isPaid = statement.status === "posted";
  // Posting replaces payment_date. Use the creation date in the database's
  // UTC calendar for posted statements, matching the original SQL date default.
  const statementDate = commissionStatementDate(statement.created_at);
  return { statement, agency: agencyResult.data, rows, total, isPaid, statementDate, creditAppliedTextByInvoiceId };
}
