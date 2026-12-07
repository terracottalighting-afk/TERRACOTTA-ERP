import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { numberFormatter } from "@/lib/formatters";
import { shippingPreparationPdfFilename } from "@/lib/shipping-preparation-pdf-filename";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { allPackingLinesHaveWarehouseLocations, hasPackingBoxDetails, preparationBoxLabel, preparationMeasurements, summarizePreparationBoxPicks, summarizePreparationMeasurements } from "@/lib/packing-list-allocation";

function missingMeasurementQuantity({ missingBoxes, missingItems }: { missingBoxes: number; missingItems: number }) {
  return [
    missingBoxes ? `${numberFormatter.format(missingBoxes)} ${missingBoxes === 1 ? "box" : "boxes"}` : null,
    missingItems ? `${numberFormatter.format(missingItems)} ${missingItems === 1 ? "item" : "items"}` : null,
  ].filter(Boolean).join(" and ");
}

export async function ShippingPreparationPackingListPage({
  packingListId,
}: {
  packingListId?: string;
}) {
  const unavailable = (
    <section className="dashboard-panel">
      <h1>Shipping Preparation List</h1>
      <p>This list is unavailable. The draft may have been cancelled.</p>
      <Link className="secondary-action" href="/?module=shipping">Back to Shipping</Link>
    </section>
  );
  if (!packingListId) return unavailable;
  const supabase = createSupabaseAdminClient();
  const [packingListResult, linesResult] = await Promise.all([
    supabase
      .from("packing_list")
      .select(
        "id, packing_list_number, freight_shipment_id, sales_order_id, customer_po_number_snapshot, sales_order_number_snapshot, freight_shipment(status, physical_picks_confirmed_at)",
      )
      .eq("id", packingListId)
      .maybeSingle(),
    supabase
      .from("packing_list_line")
      .select(
        "id, product_id, product_sku_snapshot, product_name_snapshot, brand_name_snapshot, quantity_shipped, quantity_ordered_snapshot, quantity_previously_shipped_snapshot, sales_order_line(quantity_ordered, quantity_shipped, quantity_cancelled, quantity_cleared), product(no_box_needed, product_packing_box(id, box_sequence, box_label, notes, is_active, is_required_for_sale, box_length, box_width, box_height, gross_weight))",
      )
      .eq("packing_list_id", packingListId)
      .order("product_sku_snapshot"),
  ]);
  const failure = [packingListResult, linesResult].find(
    (result) => result.error,
  );
  if (failure?.error) throw new Error(failure.error.message);
  const shipmentStatus = packingListResult.data?.freight_shipment?.status;
  if (!packingListResult.data || !shipmentStatus || shipmentStatus === "cancelled") return unavailable;
  const packingList = packingListResult.data;
  const shipmentReviewHref = `/?module=shipment-create&order=${packingList.sales_order_id}&shipment=${packingList.freight_shipment_id}`;
  const isPending = shipmentStatus === "pending" || shipmentStatus === "in_progress";
  const physicalPicksConfirmed = Boolean(packingList.freight_shipment?.physical_picks_confirmed_at);
  const pickQuantityLabel = !isPending ? "Qty Shipped" : physicalPicksConfirmed ? "Physically Confirmed Qty" : "Planned Pick Qty";
  const pickStatus = !isPending ? "shipped" : physicalPicksConfirmed ? "confirmed" : "planned";
  const reviewLabel = isPending ? "Pending Shipment Review" : "Shipment Review";
  const title = "Shipping Preparation List";
  const breadcrumb = (
    <ErpBreadcrumb className="print-hidden">
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href="/?module=shipping">Shipping</Link></li>
      <li><span aria-hidden="true">›</span><Link href={shipmentReviewHref}>{reviewLabel}</Link></li>
      <li><span aria-hidden="true">›</span><span aria-current="page">{title}</span></li>
    </ErpBreadcrumb>
  );
  const pageHeader = (showActions = false) => (
    <header className="workspace-header module-dashboard-header shipping-preparation-header print-hidden">
      <div className="shipping-preparation-toolbar">
        <h1>{title}</h1>
        {showActions && (
          <div className="quote-document-controls">
            {isPending && (
              <Link className="secondary-action secondary-action--light" href={shipmentReviewHref}>
                Back to Pending Shipment Review
              </Link>
            )}
            <PdfDownloadButton
              direct
              filename={shippingPreparationPdfFilename(packingList.packing_list_number)}
              href={`/api/shipping-preparation/pdf?packing_list=${encodeURIComponent(packingList.id)}`}
              label="Download Shipping Preparation List PDF"
            />
          </div>
        )}
      </div>
    </header>
  );
  const lines = linesResult.data ?? [];
  const lineIds = lines.map((line) => line.id);
  const { data: boxAllocations, error: boxAllocationsError } = lineIds.length
    ? await supabase
        .from("packing_list_line_box")
        .select(
          "packing_list_line_id, product_packing_box_id, box_sequence_snapshot, box_label_snapshot, box_length_snapshot, box_width_snapshot, box_height_snapshot, gross_weight_snapshot, warehouse_id, warehouse_location_id, box_quantity_shipped",
        )
        .in("packing_list_line_id", lineIds)
        .order("box_sequence_snapshot")
    : { data: [], error: null };
  if (boxAllocationsError) throw new Error(boxAllocationsError.message);
  const allItemsHaveLocations = allPackingLinesHaveWarehouseLocations(
    lines,
    (boxAllocations ?? []).map((allocation) => ({
      boxQuantityShipped: Number(allocation.box_quantity_shipped),
      packingListLineId: allocation.packing_list_line_id,
      warehouseId: allocation.warehouse_id,
      warehouseLocationId: allocation.warehouse_location_id,
    })),
  );
  const selectedBoxes = (boxAllocations ?? []).filter((allocation) => Number(allocation.box_quantity_shipped) > 0);
  const warehouseIds = [
    ...new Set(
      selectedBoxes.map((allocation) => allocation.warehouse_id),
    ),
  ];
  const locationIds = [
    ...new Set(
      selectedBoxes.map(
        (allocation) => allocation.warehouse_location_id,
      ),
    ),
  ];
  const [warehousesResult, locationsResult] = await Promise.all([
    warehouseIds.length
      ? supabase.from("warehouse").select("id, name").in("id", warehouseIds)
      : Promise.resolve({ data: [], error: null }),
    locationIds.length
      ? supabase
          .from("warehouse_location")
          .select("id, location_code, location_name")
          .in("id", locationIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const locationFailure = [warehousesResult, locationsResult].find(
    (result) => result.error,
  );
  if (locationFailure?.error) throw new Error(locationFailure.error.message);
  const warehouseById = new Map(
    (warehousesResult.data ?? []).map((warehouse) => [
      warehouse.id,
      warehouse.name,
    ]),
  );
  const locationById = new Map(
    (locationsResult.data ?? []).map((location) => [location.id, location]),
  );
  const picksByLine = new Map<string, typeof selectedBoxes>();
  for (const allocation of selectedBoxes) {
    const picks = picksByLine.get(allocation.packing_list_line_id) ?? [];
    picks.push(allocation);
    picksByLine.set(allocation.packing_list_line_id, picks);
  }
  const preparationBoxes = [...picksByLine.values()].flat();
  const lineSelections = lines.map((line) => {
    const orderLine = line.sales_order_line;
    const remaining = isPending && orderLine
      ? orderLine.quantity_ordered - orderLine.quantity_shipped - orderLine.quantity_cancelled - orderLine.quantity_cleared
      : line.quantity_ordered_snapshot - line.quantity_previously_shipped_snapshot;
    const selected = Number(line.quantity_shipped);
    const picks = picksByLine.get(line.id) ?? [];
    const noBoxNeeded = isPending ? line.product?.no_box_needed === true : picks.every((pick) => !pick.product_packing_box_id);
    // Posted shipments use the box types captured in their saved picks.
    const requiredBoxes = isPending
      ? (line.product?.product_packing_box ?? []).filter((box) => !noBoxNeeded && box.is_active && box.is_required_for_sale)
          .sort((a, b) => a.box_sequence - b.box_sequence)
          .map((box) => ({
            id: box.id,
            label: preparationBoxLabel(box.box_sequence, box.box_label),
            sequence: box.box_sequence,
            hasDetails: hasPackingBoxDetails(box),
          }))
      : [...new Map(picks.flatMap((pick) => pick.product_packing_box_id
          ? [[pick.product_packing_box_id, {
              id: pick.product_packing_box_id,
              label: preparationBoxLabel(pick.box_sequence_snapshot, pick.box_label_snapshot),
              sequence: pick.box_sequence_snapshot,
            }] as const]
          : [])).values()];
    const progress = summarizePreparationBoxPicks(selected, requiredBoxes, picks.map((pick) => ({
      boxId: pick.product_packing_box_id,
      quantity: Number(pick.box_quantity_shipped),
    })), noBoxNeeded);
    const boxNote = noBoxNeeded ? "Box details not recorded" : progress.missingBoxSetup ? "Required packing box is not configured"
      : progress.missingBoxDetails.length ? `Required box details missing: ${progress.missingBoxDetails.join(", ")}` : null;
    return { line, picks, requiredBoxes, selected, remaining: Math.max(0, remaining), noBoxNeeded, boxNote, ...progress };
  });
  if (!allItemsHaveLocations) {
    return <>
      {breadcrumb}
      {pageHeader()}
      <section className="dashboard-panel">
        <p className="form-alert">Allocate warehouse locations for all shipment items before downloading the Shipping Preparation List.</p>
        {lineSelections.map(({ line, boxNote }) => {
          return boxNote ? <p key={line.id}><strong>{line.product_sku_snapshot}</strong> · {boxNote}</p> : null;
        })}
        <Link
          className="primary-action"
          href={`/?module=shipment-create&order=${packingList.sales_order_id}&shipment=${packingList.freight_shipment_id}&shipment_edit=lines`}
        >
          Allocate Warehouse Locations
        </Link>
      </section>
    </>;
  }
  const products = new Map<string, typeof lineSelections>();
  for (const selection of lineSelections) {
    const sku = selection.line.product_sku_snapshot;
    const group = products.get(sku) ?? [];
    group.push(selection);
    products.set(sku, group);
  }
  const { weight, volume } = summarizePreparationMeasurements(preparationBoxes);
  const missingWeight = missingMeasurementQuantity(weight);
  const missingVolume = missingMeasurementQuantity(volume);
  const knownCbm = volume.known / 61023.744;
  const shipmentMetric = (value: number) =>
    value.toLocaleString("en-US", { maximumFractionDigits: 2 });

  return <>
    {breadcrumb}
    <section className="quote-document-page shipping-preparation-page">
      {pageHeader(true)}
      <article className="quote-document shipping-preparation-document" data-shipping-preparation-number={packingList.packing_list_number}>
        <header className="quote-document-header">
          <div>
            <span className="eyebrow">Warehouse Use Only</span>
            <h2>{title}</h2>
          </div>
          <dl>
            <div>
              <dt>{isPending ? "Saved Draft Packing List No." : "Packing List No."}</dt>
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
          </dl>
        </header>
        <p className="warehouse-prep-note">
          <strong>{!isPending ? "Shipment posted." : physicalPicksConfirmed ? "Physical picks confirmed." : "Planned picks."}</strong>{" "}
          {isPending && !physicalPicksConfirmed ? "Use these quantities and bins for picking. Confirm physical picks on Pending Shipment Review after picking."
            : "The table shows the recorded quantities and bins."}
        </p>
        <table className="quote-document-table warehouse-preparation-table">
          <thead>
            <tr>
              <th scope="col">Box</th>
              <th scope="col">Warehouse / Bin</th>
              <th scope="col">{pickQuantityLabel}</th>
              <th scope="col">Box Dimensions</th>
              <th scope="col">Gross Weight per Box</th>
            </tr>
          </thead>
          {[...products].map(([sku, selections]) => {
            const { line } = selections[0];
            const noBoxNeeded = selections.every((selection) => selection.noBoxNeeded);
            const quantity = selections.reduce((total, selection) => total + (selection.noBoxNeeded ? selection.selected : selection.completeSets), 0);
            const remaining = selections.reduce((total, selection) => total + selection.remaining, 0);
            const unit = noBoxNeeded ? "unit" : "complete set";
            const boxProgress = new Map<string, boolean>();
            const boxRows = new Map<string, { label: string; sequence: number; picks: typeof selectedBoxes }>();
            const pickedBoxIds = new Set<string>();
            const boxNotes = new Set<string>();
            for (const selection of selections) {
              if (selection.boxNote && !selection.noBoxNeeded) boxNotes.add(selection.boxNote);
              for (const box of selection.boxes) {
                const complete = box.selected === box.required && !selection.missingBoxDetails.includes(box.label);
                boxProgress.set(box.id, (boxProgress.get(box.id) ?? true) && complete);
              }
              for (const pick of selection.picks) {
                const boxId = pick.product_packing_box_id;
                const label = boxId
                  ? preparationBoxLabel(pick.box_sequence_snapshot, pick.box_label_snapshot)
                  : selection.noBoxNeeded ? "Box details not recorded" : "Required box not assigned";
                if (boxId) pickedBoxIds.add(boxId);
                const key = JSON.stringify([boxId, label]);
                const box = boxRows.get(key) ?? { label, sequence: pick.box_sequence_snapshot, picks: [] };
                box.picks.push(pick);
                boxRows.set(key, box);
              }
            }
            for (const { id, label, sequence } of selections.flatMap((selection) => selection.requiredBoxes)) {
              if (!pickedBoxIds.has(id)) boxRows.set(id, { label, sequence, picks: [] });
            }
            if (boxNotes.size === 0 && selections.some((selection) => selection.incomplete)) {
              boxNotes.add("Incomplete or mismatched required box picks");
            }
            const plannedBoxes = [...boxProgress.values()].filter(Boolean).length;

            return (
              <tbody className="warehouse-preparation-product" key={sku}>
                <tr className="warehouse-preparation-product-heading">
                  <th colSpan={5} scope="rowgroup">
                    <div className="warehouse-preparation-product-summary">
                      <span><strong>{sku}</strong> · {line.product_name_snapshot}</span>
                      <span>{line.brand_name_snapshot}</span>
                      <span>{numberFormatter.format(quantity)} of {numberFormatter.format(remaining)} {unit}{remaining === 1 ? "" : "s"} {pickStatus}</span>
                      {boxProgress.size > 0 && (
                        <span>{numberFormatter.format(plannedBoxes)} of {numberFormatter.format(boxProgress.size)} required {boxProgress.size === 1 ? "box" : "boxes"} {pickStatus}</span>
                      )}
                    </div>
                    {[...boxNotes].map((note) => <span key={note} className="warehouse-preparation-shortfall">{note}</span>)}
                  </th>
                </tr>
                {[...boxRows].sort(([, a], [, b]) => a.sequence - b.sequence).map(([key, box]) => (
                  box.picks.length ? box.picks.map((allocation, index) => {
                    const location = locationById.get(allocation.warehouse_location_id);
                    const measurements = preparationMeasurements(allocation);
                    return (
                      <tr key={`${key}-${index}`}>
                        {index === 0 && <td className="warehouse-preparation-box" rowSpan={box.picks.length}>{box.label}</td>}
                        <td className="warehouse-preparation-location">
                          <strong>{warehouseById.get(allocation.warehouse_id) ?? "Warehouse"}</strong>
                          <span>{location?.location_code ?? "Location"}{location?.location_name ? ` - ${location.location_name}` : ""}</span>
                        </td>
                        <td className="warehouse-preparation-number">{numberFormatter.format(Number(allocation.box_quantity_shipped))}</td>
                        <td>{measurements.dimensions ? `${measurements.dimensions.join(" x ")} in` : "Not recorded"}</td>
                        <td className="warehouse-preparation-number">{measurements.weight === null ? "Not recorded" : `${measurements.weight} lb`}</td>
                      </tr>
                    );
                  }) : (
                    <tr key={key}>
                      <td className="warehouse-preparation-box">{box.label}</td>
                      <td>No saved pick</td>
                      <td className="warehouse-preparation-number">0</td>
                      <td>Not recorded</td>
                      <td className="warehouse-preparation-number">Not recorded</td>
                    </tr>
                  )
                ))}
              </tbody>
            );
          })}
          {preparationBoxes.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={5}>
                  No warehouse/bin picks have been selected for this draft
                  packing list.
                </td>
              </tr>
            </tbody>
          )}
        </table>
        <div className="quote-document-total preparation-list-totals">
          <div>
            {missingWeight ? "Known gross weight" : "Total gross weight"}{" "}
            <strong>{weight.known > 0 ? `${shipmentMetric(weight.known)} lb` : "—"}</strong>
            {missingWeight && <small>{missingWeight} missing weight</small>}
          </div>
          <div>
            {missingVolume ? "Known volume" : "Total volume"}{" "}
            <strong>
              {volume.known > 0 ? `${shipmentMetric(volume.known)} cu in (${shipmentMetric(knownCbm)} CBM)` : "—"}
            </strong>
            {missingVolume && <small>{missingVolume} missing volume</small>}
          </div>
        </div>
      </article>
    </section>
  </>;
}
