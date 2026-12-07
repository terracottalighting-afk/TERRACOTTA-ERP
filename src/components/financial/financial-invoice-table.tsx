import Link from "next/link";

import { FinancialInvoiceControls } from "@/components/financial/financial-invoice-controls";
import { FinancialListPagination, financialPage } from "@/components/financial/financial-list-pagination";
import { StatusBadge } from "@/components/ui";
import { financialInvoiceListHref, financialInvoicePreviewHref, paidInvoicePaymentActionHref, type FinancialInvoiceFilters } from "@/lib/financial-invoice-list";
import { financialRows } from "@/lib/financial-rows";
import { dateLabel, money } from "@/lib/formatters";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type FinancialInvoice = {
  balance_due: number | null;
  brand_name_snapshot: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  due_date: string | null;
  id: string;
  invoice_date: string;
  invoice_number: string;
  payment_status: string;
  sales_order?: { customer_po_number: string | null } | null;
  sales_order_id: string;
  total_amount: number | null;
};

export async function FinancialInvoiceTable({
  emptyText,
  filters,
  invoices,
  tab,
}: {
  emptyText: string;
  filters: FinancialInvoiceFilters;
  invoices: FinancialInvoice[];
  tab: "outstanding" | "overdue" | "paid" | "all";
}) {
  const today = new Date().toISOString().slice(0, 10);
  const pageSize = [10, 20, 30, 50, 100].includes(Number(filters.pageSize))
    ? Number(filters.pageSize)
    : 10;
  const pagination = financialPage(invoices, filters.page, pageSize);
  const pageRows = pagination.rows;
  const isPaidTab = tab === "paid";
  const paidDates = new Map<string, string>();
  const paymentIdsByInvoice = new Map<string, Set<string>>();
  if (isPaidTab && pageRows.length) {
    const supabase = createSupabaseAdminClient();
    const invoiceIds = pageRows.map((invoice) => invoice.id);
    const [payments, credits] = await Promise.all([
      financialRows((from, to) => supabase.from("customer_payment_application")
        .select("customer_invoice_id, customer_payment_id, applied_date, application_status")
        .in("customer_invoice_id", invoiceIds).order("id").range(from, to)),
      supabase.from("customer_invoice")
        .select("id, credits:credit_memo_application!customer_invoice_id(applied_date)")
        .in("id", invoiceIds)
        .eq("credits.application_status", "posted")
        .order("applied_date", { referencedTable: "credits", ascending: false })
        .limit(1, { referencedTable: "credits" }),
    ]);
    if (payments.error) throw new Error(payments.error.message);
    if (credits.error) throw new Error(credits.error.message);
    for (const invoice of credits.data ?? []) {
      const date = invoice.credits[0]?.applied_date;
      if (date) paidDates.set(invoice.id, date);
    }
    for (const payment of payments.data ?? []) {
      const invoiceId = payment.customer_invoice_id;
      const ids = paymentIdsByInvoice.get(invoiceId) ?? new Set<string>();
      ids.add(payment.customer_payment_id);
      paymentIdsByInvoice.set(invoiceId, ids);
      if (payment.application_status === "posted" && payment.applied_date > (paidDates.get(invoiceId) ?? "")) {
        paidDates.set(invoiceId, payment.applied_date);
      }
    }
  }
  const currentFilters = { ...filters, page: String(pagination.page), pageSize: String(pageSize) };
  const pageHref = (page: number) => financialInvoiceListHref(tab, { ...currentFilters, page: String(page) });
  const outstandingHref = financialInvoiceListHref("outstanding", currentFilters);
  const viewPayments = (invoiceId: string) => {
    const href = isPaidTab
      ? paidInvoicePaymentActionHref(invoiceId, currentFilters, paymentIdsByInvoice.get(invoiceId))
      : `${financialInvoicePreviewHref(invoiceId, currentFilters)}#payment-history`;
    return href
      ? <Link className="table-link" href={href}>View Payments</Link>
      : <span className="muted">No recorded payments</span>;
  };

  return (
    <>
      <FinancialInvoiceControls
        advanced={filters.advanced === "1"}
        customer={filters.customer ?? ""}
        dateFrom={filters.dateFrom ?? ""}
        dateTo={filters.dateTo ?? ""}
        pageSize={pageSize}
        query={filters.query ?? ""}
        skus={filters.skus ?? ""}
        status={filters.status ?? ""}
        tab={tab}
      />
      {invoices.length === 0 ? (
        <div className="empty-state">{filters.query?.trim() || filters.dateFrom || filters.dateTo || filters.status || filters.customer?.trim() || filters.skus?.trim() ? "No invoices match the current filters." : emptyText}</div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table financial-receivables-table">
              <thead>
                <tr>
                  <th>Invoice No.</th>
                  <th>Customer</th>
                  <th>Brand</th>
                  <th>Invoice Date</th>
                  <th>Due Date</th>
                  <th>Invoice Total</th>
                  {isPaidTab ? <th>Paid Date</th> : <><th>Balance Due</th><th>Payment Status</th></>}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <Link
                        className={`table-link${
                          tab === "outstanding" &&
                          Boolean(invoice.due_date) &&
                          invoice.due_date! < today
                            ? " financial-invoice-number--overdue"
                            : ""
                        }`}
                        href={financialInvoicePreviewHref(invoice.id, currentFilters)}
                      >
                        {invoice.invoice_number}
                      </Link>
                      {invoice.sales_order?.customer_po_number ? (
                        <span className="invoice-po-reference">
                          PO{" "}
                          <Link
                            className="table-link"
                            href={`/?module=orders&order=${invoice.sales_order_id}`}
                          >
                            {invoice.sales_order.customer_po_number}
                          </Link>
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <Link
                        className="table-link"
                        href={`/?customer=${invoice.customer_account_id}&tab=invoices`}
                      >
                        {invoice.customer_name_snapshot}
                      </Link>
                    </td>
                    <td>{invoice.brand_name_snapshot}</td>
                    <td>{dateLabel(invoice.invoice_date)}</td>
                    <td>{dateLabel(invoice.due_date)}</td>
                    <td>{money(Number(invoice.total_amount))}</td>
                    {isPaidTab ? (
                      <td>{dateLabel(paidDates.get(invoice.id))}</td>
                    ) : (
                      <>
                        <td>{money(Number(invoice.balance_due))}</td>
                        <td>
                          <StatusBadge tone={invoice.payment_status === "paid" ? "good" : "warn"} value={invoice.payment_status} />
                        </td>
                      </>
                    )}
                    <td>
                      {invoice.payment_status !== "paid" && Number(invoice.balance_due) > 0 ? (
                        <Link
                          className="financial-receivables-action"
                          href={`${outstandingHref}&invoice=${encodeURIComponent(invoice.id)}`}
                        >
                          Record Payment
                        </Link>
                      ) : viewPayments(invoice.id)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <FinancialListPagination {...pagination} noun="invoices" href={pageHref} />
    </>
  );
}
