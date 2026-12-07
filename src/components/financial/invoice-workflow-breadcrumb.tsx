import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";

import { pendingInvoiceListHref } from "@/lib/invoice-setup-draft";

export function InvoiceWorkflowBreadcrumb({
  currentPage,
  listPage,
}: {
  currentPage: "Create Invoice" | "Confirm Invoices" | "Brand-specific Invoices Created";
  listPage?: string;
}) {
  return (
    <ErpBreadcrumb>
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href="/?module=invoices">Financial Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href={pendingInvoiceListHref(listPage)}>Pending for Invoicing List</Link></li>
      <li><span aria-hidden="true">›</span><span aria-current="page">{currentPage}</span></li>
    </ErpBreadcrumb>
  );
}
