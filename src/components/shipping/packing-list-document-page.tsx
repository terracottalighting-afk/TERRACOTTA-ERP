import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { ModulePlaceholder } from "@/components/ui";
import { addressSnapshotLines, dateLabel, numberFormatter } from "@/lib/formatters";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PackingListDocumentControls } from "@/components/shipping/packing-list-document-controls";
import { pickupCarrier, shipmentTrackingReference } from "@/lib/order-shipping-policy";
import { summarizePackingListVolume, summarizePackingListWeight, summarizeSavedPackingBoxes } from "@/lib/packing-list-allocation";

type PackingListDocumentOrder = {
  customer_name_snapshot: string;
  ship_to_display_name_snapshot: string;
};

const cbmFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const poundsFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function formatVolume(cbm: number | null) {
  if (cbm === null) return "—";
  return cbm < 0.00005 ? "<0.0001" : cbmFormatter.format(cbm);
}

function formatWeight(pounds: number) {
  return pounds < 0.005 ? "<0.01" : poundsFormatter.format(pounds);
}

export async function PackingListDocumentPage({
  loadOrder,
  packingListId,
}: {
  loadOrder: (orderId: string) => Promise<PackingListDocumentOrder | null>;
  packingListId?: string;
}) {
  if (!packingListId)
    return <ModulePlaceholder moduleName="Packing list not found" />;
  const supabase = createSupabaseAdminClient();
  const [packingListResult, packingLinesResult] = await Promise.all([
    supabase
      .from("packing_list")
      .select(
        "id, packing_list_number, freight_shipment_id, sales_order_id, customer_po_number_snapshot, sales_order_number_snapshot, ship_to_snapshot_json",
      )
      .eq("id", packingListId)
      .maybeSingle(),
    supabase
      .from("packing_list_line")
      .select("id, brand_name_snapshot, product_sku_snapshot, product_name_snapshot, quantity_shipped")
      .eq("packing_list_id", packingListId)
      .order("product_sku_snapshot"),
  ]);
  const failure = [packingListResult, packingLinesResult].find(
    (result) => result.error,
  );
  if (failure?.error) throw new Error(failure.error.message);
  if (!packingListResult.data)
    return <ModulePlaceholder moduleName="Packing list not found" />;
  const packingList = packingListResult.data;
  const packingLines = packingLinesResult.data ?? [];
  const { data: packingBoxLines, error: packingBoxLinesError } =
    packingLines.length > 0
      ? await supabase
          .from("packing_list_line_box")
          .select(
            "packing_list_line_id, product_packing_box_id, box_sequence_snapshot, box_label_snapshot, box_quantity_shipped, box_length_snapshot, box_width_snapshot, box_height_snapshot, gross_weight_snapshot",
          )
          .in(
            "packing_list_line_id",
            packingLines.map((line) => line.id),
          )
          .order("box_sequence_snapshot")
      : { data: [], error: null };
  if (packingBoxLinesError) throw new Error(packingBoxLinesError.message);

  const boxesByPackingLine = new Map<string, NonNullable<typeof packingBoxLines>[number][]>();
  for (const box of packingBoxLines ?? []) {
    const lineBoxes = boxesByPackingLine.get(box.packing_list_line_id) ?? [];
    lineBoxes.push(box);
    boxesByPackingLine.set(box.packing_list_line_id, lineBoxes);
  }
  const packingSummary = packingLines.map((line) => summarizeSavedPackingBoxes(boxesByPackingLine.get(line.id) ?? []));
  const totalBoxes = packingSummary.reduce((total, line) => total + line.verifiedQuantity, 0);
  const hasUnavailableDetails = packingSummary.some((line) => line.hasUnavailableDetails);
  const boxRows = packingSummary.flatMap((line) => line.displayRows);
  const volume = summarizePackingListVolume(boxRows);
  const weight = summarizePackingListWeight(boxRows);
  const totalUnits = packingLines.reduce(
    (total, line) => total + Number(line.quantity_shipped),
    0,
  );

  const [order, shipmentResult] = await Promise.all([
    loadOrder(packingList.sales_order_id),
    packingList.freight_shipment_id
      ? supabase
          .from("freight_shipment")
          .select("id, freight_shipment_number, carrier, status, ship_date, shipping_type, master_tracking_number, pro_number, bol_number")
          .eq("id", packingList.freight_shipment_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (shipmentResult.error) throw new Error(shipmentResult.error.message);
  const shipment = shipmentResult.data;
  const shipmentLink = shipment ? {
    href: `/?module=shipment-detail&shipment=${shipment.id}`,
    label: `Shipment ${shipment.freight_shipment_number}`,
  } : null;
  const shippedDate = shipment?.status === "shipped" || shipment?.status === "delivered" ? shipment.ship_date : null;
  const tracking = shipment ? shipmentTrackingReference(shipment) : null;

  return <>
    <ErpBreadcrumb className="packing-list-preview-breadcrumb print-hidden">
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href="/?module=shipping&shipping_tab=ready">Shipping Queue</Link></li>
      {shipmentLink && (
        <li>
          <span aria-hidden="true">›</span>
          <Link href={shipmentLink.href}>{shipmentLink.label}</Link>
        </li>
      )}
      <li><span aria-hidden="true">›</span><span aria-current="page">Packing List Preview</span></li>
    </ErpBreadcrumb>
    <section className="quote-document-page packing-list-preview-page">
      <header className="workspace-header module-dashboard-header packing-list-preview-header print-hidden">
        <h1>Packing List Preview</h1>
        <div className="quote-document-controls">
          {shipmentLink && (
            <Link className="secondary-action secondary-action--light" href={shipmentLink.href}>
              Back to Shipment
            </Link>
          )}
          <PackingListDocumentControls packingListId={packingList.id} packingListNumber={packingList.packing_list_number} />
        </div>
      </header>
      <article className="quote-document packing-list-document" data-packing-list-number={packingList.packing_list_number}>
        <header className="quote-document-header">
          <div>
            <span className="eyebrow">KANOVA &amp; COMPANY AND TERRACOTTA DESIGNS</span>
            <h2>Packing List</h2>
          </div>
          <dl>
            <div>
              <dt>Packing List No.</dt>
              <dd>{packingList.packing_list_number}</dd>
            </div>
            <div>
              <dt>Sales Order No.</dt>
              <dd>{packingList.sales_order_number_snapshot}</dd>
            </div>
            <div>
              <dt>Customer PO</dt>
              <dd>{packingList.customer_po_number_snapshot}</dd>
            </div>
            <div>
              <dt>Shipped Date</dt>
              <dd>{shippedDate ? <time dateTime={shippedDate}>{dateLabel(shippedDate)}</time> : "Not recorded"}</dd>
            </div>
            <div>
              <dt>Carrier</dt>
              <dd>{shipment?.carrier || (shipment?.shipping_type === "will_call" ? pickupCarrier : "Not set")}</dd>
            </div>
            <div>
              <dt>{tracking?.label ?? "Tracking"}</dt>
              <dd>{tracking?.value ?? (shipment?.shipping_type === "will_call" ? "Not required" : "Not set")}</dd>
            </div>
          </dl>
        </header>
        <section className="quote-document-addresses">
          <div>
            <span className="packing-list-address-label">Customer</span>
            <span className="packing-list-address-line">{order?.customer_name_snapshot ?? "Not set"}</span>
          </div>
          <div>
            <span className="packing-list-address-label">Ship To</span>
            {addressSnapshotLines(
              packingList.ship_to_snapshot_json as Record<string, unknown>,
              order?.ship_to_display_name_snapshot,
            ).map((line, index) => (
              <span className="packing-list-address-line" key={`${line}-${index}`}>{line}</span>
            ))}
          </div>
        </section>
        <table className="quote-document-table packing-list-detail-table">
          <colgroup>
            <col />
            <col className="packing-list-quantity-column" />
            <col className="packing-list-box-column" />
            <col className="packing-list-quantity-column" />
            <col className="packing-list-measurement-column" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">SKU / Item</th>
              <th scope="col" className="packing-list-qty">Item Qty</th>
              <th scope="col">Box Details</th>
              <th scope="col" className="packing-list-qty">Box Qty</th>
              <th scope="col" className="packing-list-qty">Line Totals</th>
            </tr>
          </thead>
          {packingLines.map((line, lineIndex) => {
            const boxes = packingSummary[lineIndex].displayRows;
            const item = <>
              <strong>{line.product_sku_snapshot}</strong>
              <span className="packing-list-item-name">{line.product_name_snapshot}</span>
              <span className="packing-list-item-brand">{line.brand_name_snapshot}</span>
            </>;
            return (
              <tbody key={line.id}>
                {boxes.map((box, index) => (
                  <tr
                    className={index === 0 ? "" : "packing-list-box-row"}
                    key={`${line.id}-${index}`}
                  >
                    {index === 0 ? (
                      <>
                        <th className="packing-list-item-cell" rowSpan={boxes.length} scope="rowgroup">
                          {item}
                        </th>
                        <td className="packing-list-qty" rowSpan={boxes.length}>
                          {numberFormatter.format(Number(line.quantity_shipped))}
                        </td>
                      </>
                    ) : null}
                    <td className="packing-list-box-type">
                      {box.description}
                      <span className="packing-list-box-dimensions">
                        {box.dimensionsInches
                          ? `${box.dimensionsInches.map((dimension) => numberFormatter.format(dimension)).join(" × ")} in`
                          : box.missingDimensionsNote}
                      </span>
                      {box.volumePerBoxCbm !== null && (
                        <span className="packing-list-box-measurement">
                          <span>CBM per box</span>
                          <span className="packing-list-measurement-value">{formatVolume(box.volumePerBoxCbm)}</span>
                        </span>
                      )}
                      {box.grossWeightPerBoxLb !== null ? (
                        <span className="packing-list-box-measurement">
                          <span>Gross weight per box (lb)</span>
                          <span className="packing-list-measurement-value">{formatWeight(box.grossWeightPerBoxLb)}</span>
                        </span>
                      ) : box.missingGrossWeightNote && (
                        <span className="packing-list-box-dimensions">{box.missingGrossWeightNote}</span>
                      )}
                    </td>
                    <td className="packing-list-qty">
                      {box.quantity === null ? "—" : numberFormatter.format(box.quantity)}
                    </td>
                    <td className="packing-list-qty">
                      <div className="packing-list-line-measurement">
                        <span>Volume (CBM)</span>
                        <strong>{formatVolume(box.lineVolumeCbm)}</strong>
                      </div>
                      <div className="packing-list-line-measurement">
                        <span>Weight (lb)</span>
                        <strong>{box.lineWeightLb === null ? "—" : formatWeight(box.lineWeightLb)}</strong>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
        <div className="packing-list-summary">
          <dl aria-label="Packing list totals" className="packing-list-totals">
            <div>
              <dt>Total Units</dt>
              <dd>{numberFormatter.format(totalUnits)}</dd>
            </div>
            <div>
              <dt>Total Boxes</dt>
              <dd>
                {numberFormatter.format(totalBoxes)}
                {hasUnavailableDetails && <small>Verified boxes only</small>}
              </dd>
            </div>
            <div>
              <dt>{volume.isComplete ? "Total Shipment Volume (CBM)" : "Known Volume (CBM)"}</dt>
              <dd>{volume.volumeCbm === null ? "Not available" : formatVolume(volume.volumeCbm)}</dd>
            </div>
            <div>
              <dt>{weight.isComplete ? "Total Shipment Gross Weight (lb)" : "Known Gross Weight (lb)"}</dt>
              <dd>{weight.weightLb === null ? "Not available" : formatWeight(weight.weightLb)}</dd>
            </div>
          </dl>
          {!volume.isComplete && (
            <p className="packing-list-summary-note">{packingLines.length ? "See items with missing dimensions above" : "No shipment items recorded"}</p>
          )}
          {weight.hasMissingWeight && <p className="packing-list-summary-note">See items with missing gross weight above</p>}
        </div>
      </article>
    </section>
  </>;
}
