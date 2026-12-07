import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { EmptyState, ModulePlaceholder, StatusBadge } from "@/components/ui";
import { PackingListDocumentControls } from "@/components/shipping/packing-list-document-controls";
import {
  addressSnapshotLines,
  dateLabel,
  label,
  money,
  numberFormatter,
  timestampLabel,
} from "@/lib/formatters";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { pickupCarrier, shipmentFreightTypeLabels, shipmentTrackingReference } from "@/lib/order-shipping-policy";

type ShipmentResultOrder = {
  customer_account_id: string;
  customer_name_snapshot: string;
  ground_freight_terms_snapshot: string;
  id: string;
  ship_to_display_name_snapshot: string;
};

export async function ShipmentResultPage({
  loadOrder,
  returnCustomerId,
  orderReturnHref,
  shipmentId,
}: {
  loadOrder: (orderId: string) => Promise<ShipmentResultOrder | null>;
  returnCustomerId?: string;
  orderReturnHref?: string;
  shipmentId?: string;
}) {
  if (!shipmentId) return <ModulePlaceholder moduleName="Shipment not found" />;

  const supabase = createSupabaseAdminClient();
  const [shipmentResult, packingListResult, documentsResult] =
    await Promise.all([
      supabase
        .from("freight_shipment")
        .select(
          "id, freight_shipment_number, status, ship_date, carrier, carrier_account_number_snapshot, shipping_type, master_tracking_number, pro_number, bol_number, freight_cost, notes, ship_to_snapshot_json",
        )
        .eq("id", shipmentId)
        .maybeSingle(),
      supabase
        .from("packing_list")
        .select(
          "id, packing_list_number, sales_order_id, customer_po_number_snapshot, sales_order_number_snapshot, shipping_fee",
        )
        .eq("freight_shipment_id", shipmentId)
        .maybeSingle(),
      supabase
        .from("attachment")
        .select(
          "id, original_file_name, category, storage_bucket, storage_path, uploaded_at",
        )
        .eq("entity_type", "freight_shipment")
        .eq("entity_id", shipmentId)
        .eq("is_active", true)
        .order("uploaded_at", { ascending: false }),
    ]);
  const failure = [shipmentResult, packingListResult, documentsResult].find(
    (result) => result.error,
  );
  if (failure?.error) throw new Error(failure.error.message);
  if (!shipmentResult.data || !packingListResult.data)
    return <ModulePlaceholder moduleName="Shipment not found" />;

  const shipment = shipmentResult.data;
  const tracking = shipmentTrackingReference(shipment);
  const packingList = packingListResult.data;
  const [order, packingLinesResult, invoiceResult] = await Promise.all([
    loadOrder(packingList.sales_order_id),
    supabase
      .from("packing_list_line")
      .select("id, brand_name_snapshot, product_sku_snapshot, product_name_snapshot, quantity_shipped")
      .eq("packing_list_id", packingList.id)
      .order("product_sku_snapshot"),
    supabase
      .from("customer_invoice")
      .select("id, invoice_number, invoice_status")
      .eq("packing_list_id", packingList.id)
      .neq("invoice_status", "void")
      .order("invoice_date", { ascending: false })
      .limit(1),
  ]);
  if (packingLinesResult.error)
    throw new Error(packingLinesResult.error.message);
  if (invoiceResult.error) throw new Error(invoiceResult.error.message);
  const invoice = invoiceResult.data?.[0] ?? null;
  const documents = await Promise.all(
    (documentsResult.data ?? []).map(async (document) => {
      const { data, error } = await supabase.storage
        .from(document.storage_bucket)
        .createSignedUrl(document.storage_path, 60 * 60);
      return {
        ...document,
        downloadUrl: error ? null : (data?.signedUrl ?? null),
      };
    }),
  );

  const shippingQueueHref = "/?module=shipping&shipping_tab=ready";
  const shipmentTitle = `Shipment ${shipment.freight_shipment_number}`;
  const salesOrderHref = `/?module=orders&order=${packingList.sales_order_id}`;
  const freightType = shipment.shipping_type ? shipmentFreightTypeLabels[shipment.shipping_type] : "Not set";

  return <>
    <ErpBreadcrumb className="shipment-result-breadcrumb">
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href={shippingQueueHref}>Shipping Queue</Link></li>
      <li><span aria-hidden="true">›</span><span aria-current="page">{shipmentTitle}</span></li>
    </ErpBreadcrumb>
    <section className="dashboard-panel shipment-result-panel">
      <header className="record-hero shipment-result-header">
        <div className="shipment-result-heading-row">
          <div className="shipment-result-identity">
            <div className="record-title-row">
              <h1>{shipmentTitle}</h1>
              <StatusBadge tone={shipment.status === "shipped" || shipment.status === "delivered" ? "good" : "neutral"} value={shipment.status} />
            </div>
            <div className="shipment-result-facts">
              <span>{shipment.ship_date ? <>Shipped <time dateTime={shipment.ship_date}>{dateLabel(shipment.ship_date)}</time></> : "Ship date not recorded"}</span>
              <Link className="context-parent-link" href={salesOrderHref}>
                Sales Order {packingList.sales_order_number_snapshot}
              </Link>
              <span className="shipment-result-invoice-status">{invoice ? `Invoice · ${label(invoice.invoice_status)}` : "No active invoice"}</span>
            </div>
          </div>
          {returnCustomerId && !orderReturnHref && (
            <div className="record-hero-actions shipment-result-navigation">
              <Link className="context-parent-link" href={`/?customer=${returnCustomerId}&tab=shipments`}>Back to Packing Lists</Link>
            </div>
          )}
        </div>
        <div className="shipment-result-hero-content">
          <p className="shipment-result-context-row">
            <span>
              {order ? (
                <Link className="context-parent-link" href={`/?customer=${order.customer_account_id}`}>
                  {order.customer_name_snapshot}
                </Link>
              ) : (
                "Customer"
              )}{" "}
              | Customer PO {packingList.customer_po_number_snapshot}
            </span>
            <span className="shipment-result-context-actions">
              <Link
                className="text-action"
                href={`/?module=packing-list-document&packing_list=${packingList.id}`}
              >
                View Packing List
              </Link>
              <PackingListDocumentControls
                className="secondary-action"
                label="Download Packing List"
                packingListId={packingList.id}
                packingListNumber={packingList.packing_list_number}
              />
              <a
                className={invoice ? "text-action shipment-invoice-action" : "primary-action shipment-invoice-action"}
                href={
                  invoice
                    ? `/?module=invoice-document&invoice=${invoice.id}`
                    : `/?module=invoice-create&packing_list=${packingList.id}`
                }
              >
                {invoice ? "View Invoice" : "Start Invoice"}
              </a>
            </span>
          </p>
        </div>
      </header>
      <section className="detail-section shipment-result-summary">
        <article className="info-panel shipment-result-summary-panel">
          <h3>Ship-to Address</h3>
          {addressSnapshotLines(
            shipment.ship_to_snapshot_json as Record<string, unknown>,
            order?.ship_to_display_name_snapshot,
          ).map((line, index) => (
            <p className="address-line" key={`${line}-${index}`}>
              {line}
            </p>
          ))}
        </article>
        <article className="info-panel shipment-result-summary-panel">
          <h3>Shipment Details</h3>
          <dl className="shipment-result-details">
            <div><dt>Carrier</dt><dd>{shipment.carrier || (shipment.shipping_type === "will_call" ? pickupCarrier : "Not set")}</dd></div>
            <div><dt>Freight Type</dt><dd>{freightType}</dd></div>
            <div><dt>Actual Freight Cost</dt><dd>{money(shipment.freight_cost)}</dd></div>
            {shipment.carrier_account_number_snapshot && (
              <div><dt>Carrier Billing</dt><dd>Customer carrier account {shipment.carrier_account_number_snapshot}</dd></div>
            )}
            {order?.ground_freight_terms_snapshot === "prepaid" && (
              <div>
                <dt>Customer Freight Charge</dt>
                <dd>{Number(packingList.shipping_fee ?? 0) === 0 ? "Free Freight" : money(packingList.shipping_fee)}</dd>
              </div>
            )}
            <div><dt>{tracking?.label ?? "Tracking"}</dt><dd>{tracking?.value ?? (shipment.shipping_type === "will_call" ? "Not required" : "Not set")}</dd></div>
          </dl>
        </article>
      </section>
      <section className="detail-section shipment-workspace-section">
        <article className="data-section shipment-result-packing-list">
          <div className="section-title">
            <h3>Packing List {packingList.packing_list_number}</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">SKU</th>
                  <th scope="col">Product</th>
                  <th scope="col">Brand</th>
                  <th scope="col" className="shipment-result-shipped-qty">Qty Shipped</th>
                </tr>
              </thead>
              <tbody>
                {(packingLinesResult.data ?? []).map((line) => (
                  <tr key={line.id}>
                    <td>{line.product_sku_snapshot}</td>
                    <td>{line.product_name_snapshot}</td>
                    <td>{line.brand_name_snapshot}</td>
                    <td className="shipment-result-shipped-qty">
                      {numberFormatter.format(Number(line.quantity_shipped))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
        <article className="data-section">
          <div className="section-title">
            <h3>Shipping Documents</h3>
            <span>{documents.length}</span>
          </div>
          <div className="compact-list">
            {documents.length === 0 ? (
              <EmptyState text="No shipping documents were attached." />
            ) : (
              documents.map((document) => (
                <div className="compact-row" key={document.id}>
                  <div>
                    <strong>{document.original_file_name}</strong>
                    <span>
                      {label(document.category ?? "shipping document")} |{" "}
                      {timestampLabel(document.uploaded_at)}
                    </span>
                  </div>
                  {document.downloadUrl ? (
                    <a className="text-action" href={document.downloadUrl}>
                      Download
                    </a>
                  ) : (
                    <span>Unavailable</span>
                  )}
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </section>
  </>;
}
