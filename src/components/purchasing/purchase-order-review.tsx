import Link from "next/link";
import { withPurchasingReturn } from "@/lib/purchasing-navigation";
import { PoHistory, PoNotice, poStage,type PoActivity } from "./po-history";
import {timestampLabel, numberFormatter } from "@/lib/formatters";
import { formatVendorPrice } from "@/lib/vendor-price-currency";
import { PurchaseOrderAmounts, type PurchaseOrderAmountsData } from "./purchase-order-amounts";
import { PurchaseOrderStatus, type PurchaseOrderWorkflow } from "./purchase-order-status";
import { Revision, PurchaseOrderReviewDecision } from "./purchase-order-review-decision";
import { SubmitPurchaseOrderForReviewButton } from "./submit-purchase-order-for-review-button";
import { VendorConfirmationForm } from "./vendor-confirmation-form";

type Order = PurchaseOrderAmountsData & { updated_at:string; id: string; vendor_id: string; vendor_po_number: string; vendor_name: string; vendor_email: string | null; status: string; po_date: string; expected_ready_date: string | null; expected_ship_date: string | null; expected_arrival_date: string | null; expected_available_date: string | null; notes: string | null; review_notes: string | null };
type Line = {internal_line_notes?:string|null; notes:string|null; expected_ready_date:string|null; id: string; sku: string; name: string; vendor_item_number: string; quantity_ordered: number; quantity_exited_factory: number; production_status: string; cancellation_reason: string | null; unit_cost: number; line_total: number };

const dateValue = (value: string | null) => value || "Not set";
const productionStatusLabel = (status: string) => ({ pending_approval: "Pending Approval", pending_vendor_confirmation: "Awaiting Vendor Confirmation", in_production: "In Production", complete: "Complete", qa_pass: "QA Pass", qa_failed: "QA Failed", exit_factory: "Exit Factory", cancelled: "Cancelled" }[status] ?? status);
const productionStatusTone = (status: string) => status === "qa_failed" ? "danger" : status === "qa_pass" || status === "complete" || status === "exit_factory" ? "good" : status === "pending_approval" || status === "pending_vendor_confirmation" ? "neutral" : "primary";

export function PurchaseOrderReview({ access,canEmail,canReview,decisionAction, error, lines, order, showVendorConfirmation, submitForReviewAction, tariffRatePercent, activity,today,writable, workflow, purchasingOrigin }: { access?:import("@/lib/po-visibility").PoAccess; canReview:boolean; canEmail:boolean;decisionAction: (formData: FormData) => Promise<{ destination?: string; error?: string }>; error?: string; lines: Line[]; order: Order | null; showVendorConfirmation: boolean; submitForReviewAction: (formData: FormData) => Promise<{ destination?: string; error?: string }>; tariffRatePercent?: number; activity:PoActivity|null; today:string; writable:boolean; workflow?: PurchaseOrderWorkflow; purchasingOrigin?: string }) {
  if (!order) return <section className="dashboard-panel"><div className="form-alert">Purchase order was not found.</div><Link className="secondary-action secondary-action--light" href="/?module=purchasing">Back to Purchasing</Link></section>;

  const workspaceHref = withPurchasingReturn(`/?module=vendor-purchase-order&purchase_order=${order.id}`, purchasingOrigin);
  const reviewHref = withPurchasingReturn(`/?module=vendor-purchase-order-review&purchase_order=${order.id}`, purchasingOrigin);

  const submitted=activity?.events.find(e=>e.action==="submit");
  const waiting=order.status==="for_vendor_confirmation";
  const downstream=!["draft","ready_for_review","for_vendor_confirmation"].includes(order.status);
  const official=activity?.valid && !order.financialMismatch;
  const confirm=waiting && showVendorConfirmation && (access?.confirm??writable) && official;
  const exportHref=withPurchasingReturn(`/?module=vendor-purchase-order-document&purchase_order=${order.id}&po_revision=${activity?.revision}&po_version=${encodeURIComponent(order.updated_at)}`,purchasingOrigin);
  const units=lines.reduce((sum,line)=>sum+Math.round(line.quantity_ordered*1000),0)/1000;
  return <section className="dashboard-panel po-review">
    <div className="po-review-actions">
      <Link className="text-action" href={workspaceHref}>Back to Purchase Order</Link>
      {waiting && (access?.confirm??writable) && !confirm && official && <Link className="primary-action" href={reviewHref+"&po_vendor_confirmation=1"}>Record Vendor Confirmation</Link>}
      {official && access?.download!==false && !confirm && <><Link className="secondary-action secondary-action--light" href={exportHref+"&po_delivery=download"}>Download PO</Link>
        {canEmail && <Link className="secondary-action secondary-action--light" href={exportHref+"&po_delivery=email"}>Email PO</Link>}</>}
      {waiting && (access?.revise??writable) && !confirm && <Revision action={decisionAction}/>}
      {order.status==="in_production" && <>
        {(access?.production??writable) && <Link className="primary-action" href={withPurchasingReturn(`/?module=vendor-purchase-order-production&purchase_order=${order.id}`,purchasingOrigin)}>Production Update</Link>}
        <Link className="secondary-action secondary-action--light" href={workspaceHref+"&po_tab=ex_factory_qa"}>Ex-Factory QA</Link>
      </>}
    </div>
    {error && <p role="alert">{error}</p>}
    <PoNotice activity={activity} status={order.status}/>
    {waiting && !official && <p role="alert" className="po-correction">Current approval could not be verified. Check financial amounts and revision history before distribution or confirmation.</p>}
    <article className="po-block"><h3>{order.vendor_po_number} · {order.vendor_name}</h3>
      <dl>
        <div><dt>Approval Status</dt><dd><span className={"po-stage "+order.status}>{poStage(order.status)}</span></dd></div>
        <div><dt>PO Currency</dt><dd>{order.currency}</dd></div>
        <div><dt>PO Date</dt><dd>{order.po_date}</dd></div>
        <div><dt>Ordered Qty</dt><dd>{units}</dd></div>
        <div><dt>Submitted By</dt><dd>{submitted?.staff??"—"}</dd></div>
        <div><dt>Submitted</dt><dd>{submitted?timestampLabel(submitted.at):"—"}</dd></div>
      </dl>
    </article>
    <PurchaseOrderAmounts order={order} tariffRatePercent={tariffRatePercent}/>
    {confirm ? <VendorConfirmationForm action={decisionAction} cancelHref={reviewHref} order={order} today={today}/> :
      <article className="po-block"><h3>Order Schedule</h3><dl>
        <div><dt>Expected Ready</dt><dd>{dateValue(order.expected_ready_date)}</dd></div>
        <div><dt>Expected Ship</dt><dd>{dateValue(order.expected_ship_date)}</dd></div>
        <div><dt>Expected Arrival</dt><dd>{dateValue(order.expected_arrival_date)}</dd></div>
        <div><dt>Expected Available</dt><dd>{dateValue(order.expected_available_date)}</dd></div>
      </dl>{order.notes && <p>Internal notes · {order.notes}</p>}</article>}
    {downstream && <PurchaseOrderStatus status={order.status} workflow={workflow}/>}
    <article className="data-section"><div className="section-title"><h3>Products</h3>{order.status === "draft" && (access?.prepare??writable) ? <Link className="text-action" href={workspaceHref}>Edit</Link> : null}</div>{lines.length ? <div className="table-wrap"><table><thead><tr><th>ERP SKU</th><th>Vendor SKU</th><th>Product</th><th>Quantity</th><th>Unit Cost</th><th>Line Total</th><th>Ready Date</th>{downstream && <><th>Qty of Exit Factory</th><th>Balance in Factory</th><th>Status</th></>}</tr></thead><tbody>{lines.map(line => { const balanceInFactory = line.production_status === "cancelled" ? 0 : Math.max(0, line.quantity_ordered - line.quantity_exited_factory); return <tr key={line.id}><td data-label="ERP SKU">{line.sku}</td><td data-label="Vendor SKU">{line.vendor_item_number}</td><td data-label="Product">{line.name}{line.internal_line_notes&&<small> · Internal Only · {line.internal_line_notes}</small>}{line.notes && <small> · Production instructions · {line.notes}</small>}</td><td data-label="Ordered Qty">{numberFormatter.format(line.quantity_ordered)}</td><td data-label="Unit Cost">{formatVendorPrice(line.unit_cost, order.currency)}</td><td data-label="Line Total">{formatVendorPrice(line.line_total, order.currency)}</td><td data-label="Ready Date">{dateValue(line.expected_ready_date)}</td>{downstream && <><td data-label="Qty of Exit Factory">{numberFormatter.format(line.quantity_exited_factory)}</td><td data-label="Balance in Factory">{numberFormatter.format(balanceInFactory)}</td><td data-label="Status"><span className={`status-badge status-badge--${productionStatusTone(line.production_status)}`}>{productionStatusLabel(line.production_status)}</span>{line.cancellation_reason ? <div className="fieldset-note">{line.cancellation_reason}</div> : null}</td></>}</tr>; })}</tbody></table></div> : <div className="form-alert">Add a product before submitting for approval.</div>}</article>
    {!!lines.length && <strong className="po-review-total">{lines.length} lines · {units} units · Merchandise subtotal {order.financialMismatch?"unverified":formatVendorPrice(order.subtotal_amount,order.currency)}</strong>}
    {(access?.submit??writable) && order.status==="draft" && !!lines.length && <div><SubmitPurchaseOrderForReviewButton label="Submit for Approval" purchaseOrderId={order.id} submitAction={submitForReviewAction}/></div>}
    {writable && canReview && order.status==="ready_for_review" && <PurchaseOrderReviewDecision action={decisionAction}/>}
    {activity?.instructions && <p>Vendor instructions · {activity.instructions}</p>}
    {activity?.commitment && <details className="po-timeline"><summary>Vendor Production Commitment</summary><p>{activity.commitment}</p></details>}
    {access?.history!==false&&<PoHistory activity={activity}/>}
  </section>;
}
