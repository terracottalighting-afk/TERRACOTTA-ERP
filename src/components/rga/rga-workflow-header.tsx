import { ErpBreadcrumb } from "@/app/erp-header";
import type { ReactNode } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { rgaWorkflowHref, rgaWorkflowOrderHref, type RgaWorkflowContext } from "@/lib/rga-workflow-navigation";

type RgaRecord = {
  id: string;
  rga_number: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  original_customer_po_number_snapshot: string | null;
  sales_order_id: string | null;
  status: string;
};

export function RgaWorkflowFields({ context }: { context: RgaWorkflowContext }) {
  return Object.entries(context).map(([name, value]) => value
    ? <input key={name} name={name} type="hidden" value={value} /> : null);
}

export function RgaWorkflowPage({ title, context, rga, status, actions, children }: {
  title: "RGA Details" | "Credit Memo Creation" | "Select an Order for RGA";
  context: RgaWorkflowContext;
  rga?: RgaRecord;
  status?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const fromOrder = context.rga_return ? undefined : context.from_order;
  const dashboardHref = `/?${context.rga_return ?? "module=rga"}`;
  const backHref = fromOrder ? rgaWorkflowOrderHref(fromOrder, context) : dashboardHref;
  const backLabel = fromOrder ? "Back to Order" : "Back to RGA Dashboard";
  const isDetails = title === "RGA Details";
  const detailsHref = rgaWorkflowHref("rga-detail", rga?.id, context);
  const statusValue = status ?? rga?.status ?? "";
  const tone = statusValue === "pending_review" ? "warn"
    : ["rejected", "cancelled"].includes(statusValue) ? "danger"
    : ["authorized", "awaiting_return", "received", "awaiting_credit_memo"].includes(statusValue) ? "primary"
    : "neutral";
  return (
    <>
      <header className="workspace-header module-dashboard-header rga-workflow-header">
        <ErpBreadcrumb>
          <li><Link href="/">ERP Dashboard</Link></li>
          <li><span aria-hidden="true">›</span><Link href={isDetails ? dashboardHref : backHref}>{!isDetails && fromOrder ? "Order" : "RGA Dashboard"}</Link></li>
          {rga && !isDetails ? <li><span aria-hidden="true">›</span><Link href={detailsHref}>RGA Details</Link></li> : null}
          <li><span aria-hidden="true">›</span><span aria-current="page">{title}</span></li>
        </ErpBreadcrumb>
        <div className="rga-workflow-heading">
          <h1>{title}</h1>
          <div className="rga-workflow-actions">
            {!isDetails || fromOrder ? <Link className="context-parent-link" href={backHref}>{backLabel}</Link> : null}
            {actions}
          </div>
        </div>
        {rga ? (
          <div className="rga-workflow-record" aria-label="RGA information" role="group">
            {isDetails ? <strong>{rga.rga_number}</strong> : <Link className="table-link" href={detailsHref}>{rga.rga_number}</Link>}
            <StatusBadge tone={tone} value={statusValue} />
            <Link className="table-link" href={`/?customer=${rga.customer_account_id}`}>{rga.customer_name_snapshot}</Link>
            {rga.sales_order_id ? (
              <span>{rga.original_customer_po_number_snapshot ? "Original PO " : null}<Link className="table-link" href={rgaWorkflowOrderHref(rga.sales_order_id, context)}>{rga.original_customer_po_number_snapshot ?? "Original sales order"}</Link></span>
            ) : rga.original_customer_po_number_snapshot ? <span>Original PO {rga.original_customer_po_number_snapshot}</span> : null}
          </div>
        ) : null}
      </header>
      <section className="dashboard-panel">{children}</section>
    </>
  );
}
