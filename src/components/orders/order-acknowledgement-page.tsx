import Link from "next/link";
import { BrandNames } from "@/components/brand-names";

import { ModulePlaceholder } from "@/components/ui";
import type { OrderStatusPackingList } from "@/lib/order-status-packing-lists";
import {
  addressSnapshotLines,
  dateLabel,
  money,
  numberFormatter,
} from "@/lib/formatters";
import { OrderAcknowledgementControls } from "./order-acknowledgement-controls";

type OrderAcknowledgement = {
  bill_to_snapshot_json: Record<string, unknown> | null;
  customer_name_snapshot: string;
  customer_po_number: string | null;
  dropship_fee_amount: number;
  freight_amount: number;
  ground_freight_terms_snapshot: string;
  id: string;
  is_dropship: boolean;
  lines: {
    brand_name_snapshot: string;
    discount_percent: number;
    id: string;
    line_total: number;
    product_name_snapshot: string;
    product_sku_snapshot: string;
    available_inventory: number;
    next_incoming_eta: string | null;
    quantity_cancelled: number;
    quantity_ordered: number;
    quantity_shipped: number;
    unit_price: number;
  }[];
  notes: string | null;
  order_date: string;
  order_type: string;
  posted_packing_lists: OrderStatusPackingList[];
  sales_order_number: string;
  ship_to_display_name_snapshot: string;
  ship_to_snapshot_json: Record<string, unknown> | null;
  total_amount: number;
};

function snapshotEmail(snapshot: Record<string, unknown> | null) {
  const email = snapshot?.shipping_contact_email ?? snapshot?.email;
  return typeof email === "string" && email.trim() ? email : null;
}

export async function OrderAcknowledgementPage({
  order,
  orderReturnHref,
}: {
  orderReturnHref?: string;
  order: OrderAcknowledgement | null;
}) {
  if (!order || order.order_type === "quote") {
    return <ModulePlaceholder moduleName="Order status not found" />;
  }
  const residentialSurcharge = Number(order.ship_to_snapshot_json?.residential_surcharge_amount ?? 0);
  const baseDropshipFee = Math.max(0, Number(order.dropship_fee_amount ?? 0) - residentialSurcharge);
  const isCollect = order.ground_freight_terms_snapshot === "collect";
  const orderSubtotal = order.lines.reduce((total, line) => total + Number(line.line_total), 0);

  const recipientEmail =
    snapshotEmail(order.ship_to_snapshot_json) ??
    snapshotEmail(order.bill_to_snapshot_json);
  const hasShippedItems = order.lines.some(
    (line) => Number(line.quantity_shipped) > 0,
  );
  const unshippedLines = order.lines.filter(
    (line) =>
      Number(line.quantity_ordered) -
        Number(line.quantity_shipped) -
        Number(line.quantity_cancelled) >
      0,
  );
  const shippingStatus = !unshippedLines.length
    ? "Complete"
    : unshippedLines.every(
          (line) =>
            Number(line.available_inventory) >=
            Number(line.quantity_ordered) -
              Number(line.quantity_shipped) -
              Number(line.quantity_cancelled),
        )
      ? "Ready to ship"
      : unshippedLines.some((line) => Number(line.available_inventory) > 0)
        ? "Partial Ready"
        : "On Backorder";

  return (
    <section className="quote-document-page order-status-page">
      <nav aria-label="Return to order" className="order-status-back print-hidden">
        <Link className="context-parent-link" href={orderReturnHref ?? `/?module=orders&order=${order.id}`}>
          Back to Order
        </Link>
      </nav>
      <div className="quote-document-controls order-status-actions">
        <OrderAcknowledgementControls
          orderNumber={order.sales_order_number}
          recipientEmail={recipientEmail}
        />
      </div>
      <article className="quote-document order-acknowledgement-document">
        <header className="quote-document-header">
          <div>
            <span className="eyebrow"><BrandNames /></span>
            <h2>Order Status</h2>
          </div>
          <dl>
            <div>
              <dt>Order No.</dt>
              <dd className="order-acknowledgement-header-value">{order.sales_order_number}</dd>
            </div>
            <div>
              <dt>Order Date</dt>
              <dd className="order-acknowledgement-header-value">{dateLabel(order.order_date)}</dd>
            </div>
            <div>
              <dt>Customer PO</dt>
              <dd className="order-acknowledgement-header-value">{order.customer_po_number ?? "Not provided"}</dd>
            </div>
            <div>
              <dt>Shipping Status</dt>
              <dd>{shippingStatus}</dd>
            </div>
          </dl>
        </header>
        <section className="quote-document-addresses">
          <div>
            <span>Bill To</span>
            {addressSnapshotLines(order.bill_to_snapshot_json, order.customer_name_snapshot).map(
              (line, index) => (
                <span key={`${line}-${index}`}>{line}</span>
              ),
            )}
          </div>
          <div>
            <span>Ship To</span>
            {addressSnapshotLines(
              order.ship_to_snapshot_json,
              order.ship_to_display_name_snapshot,
            ).map((line, index) => (
              <span key={`${line}-${index}`}>{line}</span>
            ))}
          </div>
        </section>
        <table className="quote-document-table order-status-table" data-fulfillment={hasShippedItems}>
          <thead>
            {hasShippedItems ? (
              <tr>
                <th>SKU</th>
                <th>Item</th>
                <th>Ordered</th>
                <th>Shipped Qty</th>
                <th>Status</th>
                <th>ETA</th>
              </tr>
            ) : (
              <tr>
                <th>SKU</th>
                <th>Item</th>
                <th>Brand</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Discount</th>
                <th>Line Total</th>
              </tr>
            )}
          </thead>
          <tbody>
            {order.lines.map((line) => {
              const remainingQuantity = Math.max(
                0,
                Number(line.quantity_ordered) -
                  Number(line.quantity_shipped) -
                  Number(line.quantity_cancelled),
              );
              const lineStatus =
                remainingQuantity === 0
                  ? "Complete"
                  : Number(line.available_inventory) >= remainingQuantity
                    ? "Available for Ship"
                    : Number(line.available_inventory) > 0
                      ? "Partial Ready"
                      : "On Backorder";

              return hasShippedItems ? (
                <tr key={line.id}>
                  <td>{line.product_sku_snapshot}</td>
                  <td>{line.product_name_snapshot}</td>
                  <td>{numberFormatter.format(line.quantity_ordered)}</td>
                  <td>{numberFormatter.format(line.quantity_shipped)}</td>
                  <td>{lineStatus}</td>
                  <td className="order-status-eta">
                    {remainingQuantity === 0 ? "Not applicable" : dateLabel(line.next_incoming_eta)}
                  </td>
                </tr>
              ) : (
                <tr key={line.id}>
                  <td>{line.product_sku_snapshot}</td>
                  <td>{line.product_name_snapshot}</td>
                  <td>{line.brand_name_snapshot}</td>
                  <td>{numberFormatter.format(line.quantity_ordered)}</td>
                  <td>{money(Number(line.unit_price))}</td>
                  <td>{line.discount_percent}%</td>
                  <td>{money(Number(line.line_total))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {order.posted_packing_lists.length ? (
          <section aria-labelledby="order-status-packing-title" className="order-status-packing-lists">
            <h3 id="order-status-packing-title">Shipped Packing Lists</h3>
            {order.posted_packing_lists.map((packingList) => (
              <table aria-label={"Packing list " + packingList.packingListNumber} className="quote-document-table order-status-packing-table" key={packingList.id}>
                <colgroup><col /><col /><col /></colgroup>
                <thead>
                  <tr>
                    <th className="order-status-packing-heading" colSpan={3}>
                      <strong>Packing List {packingList.packingListNumber}</strong>
                      <dl className="order-status-shipment">
                        <div><dt>Ship date</dt><dd>{dateLabel(packingList.shipDate)}</dd></div>
                        <div><dt>Carrier</dt><dd>{packingList.carrier?.trim() || "Not set"}</dd></div>
                        <div><dt>Tracking</dt><dd>{packingList.trackingNumber?.trim() || "Not set"}</dd></div>
                      </dl>
                    </th>
                  </tr>
                  <tr><th scope="col">SKU</th><th scope="col">Item</th><th scope="col">Shipped Qty</th></tr>
                </thead>
                <tbody>
                  {packingList.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.sku}</td>
                      <td>{item.name}</td>
                      <td>{numberFormatter.format(item.shippedQuantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </section>
        ) : null}
        <dl aria-label="Totals" className="order-status-totals">
          <div><dt>Subtotal</dt><dd>{money(orderSubtotal)}</dd></div>
          {!isCollect ? <div><dt>Estimated Freight Charge</dt><dd>{money(Number(order.freight_amount ?? 0))}</dd></div> : null}
          {!isCollect && residentialSurcharge > 0 ? <div><dt>Residential Surcharge</dt><dd>{money(residentialSurcharge)}</dd></div> : null}
          {order.is_dropship ? (
            <div><dt>Dropship Fee</dt><dd>{money(isCollect ? Number(order.dropship_fee_amount ?? 0) : baseDropshipFee)}</dd></div>
          ) : null}
          <div className="order-status-grand-total"><dt>Order Total</dt><dd>{money(Number(order.total_amount ?? 0))}</dd></div>
        </dl>
        {order.notes ? (
          <section className="quote-document-notes">
            <span>Order Notes</span>
            <p>{order.notes}</p>
          </section>
        ) : null}
      </article>
    </section>
  );
}
