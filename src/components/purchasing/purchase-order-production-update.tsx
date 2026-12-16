import { ProductionBatches } from "./production-batches";
import Link from "next/link";
import { withPurchasingReturn } from "@/lib/purchasing-navigation";
import { numberFormatter, timestampLabel } from "@/lib/formatters";
import { PurchaseOrderStatus } from "./purchase-order-status";
import { ProductionLineStatusEditor } from "./production-line-status-editor";

type Order = { id: string; vendor_id: string; vendor_po_number: string; vendor_name: string; currency: string; status: string };
type Line = { id: string; sku: string; name: string; vendor_item_number: string; quantity_ordered: number; quantity_exited_factory: number; production_status: string; production_status_changed_at: string | null; cancellation_reason: string | null };

const productionStatusLabel = (status: string) => ({ pending_approval: "Pending Approval", pending_vendor_confirmation: "Awaiting Vendor Confirmation", in_production: "In Production", complete: "Complete", qa_pass: "QA Pass", qa_failed: "QA Failed", exit_factory: "Exit Factory", cancelled: "Cancelled" }[status] ?? status);

export function PurchaseOrderProductionUpdate({ canCancel,error, lines, order, saveAction, purchasingOrigin }: { canCancel?:boolean; error?: string; lines: Line[]; order: Order | null; purchasingOrigin?: string; saveAction: (formData: FormData) => Promise<{ destination?: string; error?: string }> }) {
  if (!order) return <section className="dashboard-panel"><div className="form-alert">Purchase order was not found.</div><Link className="secondary-action secondary-action--light" href="/?module=purchasing">Back to Purchasing</Link></section>;

  const reviewHref = withPurchasingReturn(`/?module=vendor-purchase-order&purchase_order=${order.id}`, purchasingOrigin);
  return <section className="dashboard-panel">
    <section className="record-hero purchasing-record-hero"><div><h2>Production Update</h2><p><Link className="text-action" href={`/?module=vendor&vendor=${order.vendor_id}`}>{order.vendor_name}</Link> · {order.currency}</p></div><Link className="secondary-action secondary-action--light" href={reviewHref}>Back to Purchase Order</Link></section>
    <PurchaseOrderStatus status={order.status} />
    <ProductionBatches order={order} lines={lines} />
    {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}
    <article className="data-section"><div className="section-title"><div><h3>Production Lines</h3><p className="fieldset-note">Update each product’s current production status. Exit-factory quantities are set from the container-loading workflow.</p></div><span>{lines.length}</span></div>{lines.length ? <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Vendor Code</th><th>Product</th><th>Ordered Qty</th><th>Product Status</th><th>Status Change Date</th><th>Qty of Exit Factory</th><th>Remaining to Load</th><th>Action</th></tr></thead><tbody>{lines.map(line => { const remaining = line.production_status === "cancelled" ? 0 : Math.max(0, line.quantity_ordered - line.quantity_exited_factory); return <tr key={line.id}><td>{line.sku}</td><td>{line.vendor_item_number}</td><td>{line.name}</td><td>{numberFormatter.format(line.quantity_ordered)}</td><td>{productionStatusLabel(line.production_status)}{line.cancellation_reason ? <div className="fieldset-note">{line.cancellation_reason}</div> : null}</td><td>{line.production_status_changed_at ? timestampLabel(line.production_status_changed_at) : "Not set"}</td><td>{numberFormatter.format(line.quantity_exited_factory)}</td><td>{numberFormatter.format(remaining)}</td><td><ProductionLineStatusEditor canCancel={canCancel} line={line} purchaseOrderId={order.id} saveAction={saveAction} /></td></tr>; })}</tbody></table></div> : <p className="fieldset-note">There are no products on this purchase order.</p>}</article>
  </section>;
}
