import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { EmptyState, ModulePlaceholder, StatusBadge } from "@/components/ui";
import {
  addressSnapshotLines,
  label,
  money,
  numberFormatter,
  timestampLabel,
} from "@/lib/formatters";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { ShipmentCarrierFields } from "./shipment-carrier-fields";
import { ShipmentCreateForm, ShipmentCreateSubmit, ShipmentDraftReview, ShipmentPickControl, type ShipmentCreationResult } from "./shipment-create-form";
import { summarizeShipmentPicks } from "./shipment-allocation-validation";
import { CancelShipmentButton } from "./cancel-shipment-button";
import { ConfirmPhysicalPicksButton, ConfirmShipmentButton } from "./confirm-shipment-button";
import { DraftPackingListTable } from "./draft-packing-list-table";
import { configuredCustomerShipmentCarriers, missingShipmentConfirmationDetails, pickupCarrier, shipmentFreightTypeLabels, shipmentTrackingFields, summarizeShippingPolicy } from "@/lib/order-shipping-policy";
import { canCreateShipmentForOrderStatus } from "@/lib/order-lifecycle";
import { getOrderLineWarehouseReservations, getOrderPickLocations } from "@/lib/warehouse-reservation-data";
import { allPackingLinesHaveWarehouseLocations, hasPackingBoxDetails, packingBoxLabel, summarizePreparationBoxPicks } from "@/lib/packing-list-allocation";
import { ShippingPreparationListLink } from "./shipping-preparation-list-link";
import { PendingShipmentPickEditor, type PendingShipmentEditorLine } from "./pending-shipment-pick-editor";
import { reviewPendingShipmentPicks, summarizeSavedShipmentPicks } from "@/lib/pending-shipment-picks";
import { ShipmentSectionEditForm } from "./shipment-section-edit-form";


export async function ShipmentCreatePage({
  error,
  notice,
  orderId,
  orderReturnHref,
  shipmentId,
  shipmentEdit,
  shipmentErrorLine,
  addPendingPackingListLinesAction,
  cancelPendingShipmentAction,
  confirmPhysicalShipmentPicksAction,
  confirmPendingShipmentAction,
  createPendingShipmentAction,
  updatePendingPackingListLinesAction,
  updateShipmentDetailsAction,
  uploadShipmentDocumentAction,
}: {
  error?: string;
  notice?: string;
  orderId?: string;
  orderReturnHref?: string;
  shipmentId?: string;
  shipmentEdit?: string;
  shipmentErrorLine?: string;
  addPendingPackingListLinesAction: (formData: FormData) => Promise<ShipmentCreationResult>;
  cancelPendingShipmentAction: (formData: FormData) => Promise<{ error: string } | { redirectTo: string }>;
  confirmPhysicalShipmentPicksAction: (formData: FormData) => Promise<void>;
  confirmPendingShipmentAction: (formData: FormData) => Promise<void>;
  createPendingShipmentAction: (formData: FormData) => Promise<ShipmentCreationResult>;
  updatePendingPackingListLinesAction: (formData: FormData) => Promise<ShipmentCreationResult>;
  updateShipmentDetailsAction: (formData: FormData) => Promise<ShipmentCreationResult>;
  uploadShipmentDocumentAction: (formData: FormData) => Promise<ShipmentCreationResult>;
}) {
  if (!orderId)
    return (
      <ModulePlaceholder moduleName="Choose an order to create a shipment" />
    );
  const supabase = createSupabaseAdminClient();
  const [orderResult, orderLinesResult, carriersResult, documentsResult, packingListResult] = await Promise.all([
    supabase.from("sales_order").select(
      "id, customer_account_id, customer_name_snapshot, customer_po_number, sales_order_number, order_type, status, credit_hold_status, allow_partial_shipping, shipping_priority, ship_to_snapshot_json, ship_to_display_name_snapshot, ground_freight_terms_snapshot, ground_carrier_snapshot, ground_carrier_account_number_snapshot, ltl_carrier_snapshot, ltl_carrier_account_number_snapshot",
    ).eq("id", orderId).maybeSingle(),
    supabase.from("sales_order_line").select(
      "id, product_id, product_sku_snapshot, product_name_snapshot, quantity_ordered, quantity_shipped, quantity_cancelled, quantity_cleared, product(no_box_needed)",
    ).eq("sales_order_id", orderId).order("line_number"),
    !shipmentId || shipmentEdit === "header"
      ? createSupabaseUntypedAdminClient().from("freight_carrier")
          .select("id, carrier_name, freight_type").eq("is_active", true).order("carrier_name")
      : { data: [], error: null },
    shipmentId
      ? supabase.from("attachment").select("id, original_file_name, category, uploaded_at")
          .eq("entity_type", "freight_shipment").eq("entity_id", shipmentId)
          .eq("is_active", true).order("uploaded_at", { ascending: false })
      : { data: [], error: null },
    shipmentId
      ? supabase.from("packing_list").select(
          `id, packing_list_number, shipping_fee, status,
          freight_shipment(id, customer_account_id, freight_shipment_number, status, carrier, carrier_account_number_snapshot, shipping_type, master_tracking_number, pro_number, bol_number, freight_cost, notes, pick_plan_revision, physical_picks_confirmed_at),
          packing_list_line(id, sales_order_line_id, product_id, product_sku_snapshot, product_name_snapshot, brand_name_snapshot, quantity_shipped, product(no_box_needed),
            packing_list_line_box(id, packing_list_line_id, inventory_balance_id, warehouse_id, warehouse_location_id, product_packing_box_id, box_sequence_snapshot, box_label_snapshot, box_quantity_shipped))`,
        ).eq("freight_shipment_id", shipmentId).eq("sales_order_id", orderId)
          .order("product_sku_snapshot", { referencedTable: "packing_list_line" }).maybeSingle()
      : { data: null, error: null },
  ]);
  const shipmentFailure = [orderResult, orderLinesResult, carriersResult, documentsResult, packingListResult]
    .find((result) => result.error);
  if (shipmentFailure?.error) throw new Error(shipmentFailure.error.message);
  if (!orderResult.data) return <ModulePlaceholder moduleName="Order not found" />;
  const order = { ...orderResult.data, lines: orderLinesResult.data ?? [] };
  const carriers = carriersResult.data ?? [];
  const shipment = packingListResult.data?.freight_shipment;
  if (shipmentId && (!shipment || shipment.customer_account_id !== order.customer_account_id)) {
    return <section className="dashboard-panel">
      <Link className="context-parent-link" href={`/?module=orders&order=${order.id}`}>Back to Order</Link>
      <EmptyState text="This shipment is unavailable. It may have been cancelled." />
    </section>;
  }
  const pendingShipment = shipment?.status === "pending" || shipment?.status === "in_progress";
  const physicalPicksConfirmed = Boolean(shipment?.physical_picks_confirmed_at);
  const missingDetails = shipment && pendingShipment ? missingShipmentConfirmationDetails(shipment) : [];
  const lineConfirmationError = pendingShipment && order.lines.some((line) => line.id === shipmentErrorLine) ? error : null;
  const customerCarriers = configuredCustomerShipmentCarriers(order);
  const packingList = packingListResult.data;
  const packingLines = packingList?.packing_list_line ?? [];
  const packingLineBoxAllocations = packingLines.flatMap((line) => line.packing_list_line_box);
  const editHeader = pendingShipment && shipmentEdit === "header";
  const editDocuments = pendingShipment && shipmentEdit === "documents";
  const editLines = pendingShipment && shipmentEdit === "lines";
  const editingSection = editHeader || editDocuments || editLines;
  const confirmationHref = `/?module=shipment-create&order=${orderId}&shipment=${shipmentId}`;
  const editHref = (section: "header" | "documents" | "lines") =>
    `${confirmationHref}&shipment_edit=${section}`;
  const detailsHref = `${editHref("header")}#shipment-details`;
  const documentsHref = `${editHref("documents")}#shipment-documents`;
  const picksHref = `${editHref("lines")}#shipment-picks`;

  const eligibleLines = order.lines
    .map((line) => ({
      ...line,
      remainingQuantity: Math.max(
        0,
        line.quantity_ordered -
          line.quantity_shipped -
          line.quantity_cancelled -
          line.quantity_cleared,
      ),
    }))
    .filter((line) => line.remainingQuantity > 0);
  const shipmentProductIds = [
    ...new Set([...eligibleLines, ...packingLines].map((line) => line.product_id)),
  ];
  const [reservations, availableBalancesResult, requiredBoxesResult] =
    shipmentProductIds.length
      ? await Promise.all([
          getOrderLineWarehouseReservations(eligibleLines.map((line) => line.id)),
          supabase
            .from("inventory_balance")
            .select(
              "id, product_id, product_packing_box_id, warehouse_id, warehouse_location_id, quantity_available",
            )
            .in("product_id", shipmentProductIds)
            .eq("inventory_condition", "regular"),
          supabase
            .from("product_packing_box")
            .select("id, product_id, box_sequence, box_label, notes, box_length, box_width, box_height, gross_weight")
            .in("product_id", shipmentProductIds)
            .eq("is_active", true)
            .eq("is_required_for_sale", true)
            .order("box_sequence"),
        ])
      : [
          null,
          { data: [], error: null },
          { data: [], error: null },
        ];
  const locationIds = [
    ...new Set(
      [...(availableBalancesResult.data ?? []), ...packingLineBoxAllocations]
        .map((row) => row.warehouse_location_id).filter((id): id is string => Boolean(id)),
    ),
  ];
  const warehouseIds = [
    ...new Set(
      [...(availableBalancesResult.data ?? []), ...packingLineBoxAllocations]
        .map((row) => row.warehouse_id).filter((id): id is string => Boolean(id)),
    ),
  ];
  const [warehousesResult, locationsResult, eligiblePendingBins] = await Promise.all([
    warehouseIds.length
      ? supabase.from("warehouse").select("id, name").in("id", warehouseIds)
      : Promise.resolve({ data: [], error: null }),
    locationIds.length
      ? supabase
          .from("warehouse_location")
          .select("id, location_code, location_name, is_active, is_pickable")
          .in("id", locationIds)
      : Promise.resolve({ data: [], error: null }),
    pendingShipment ? getOrderPickLocations(shipmentProductIds, warehouseIds) : null,
  ]);
  const pendingBinOnHand = new Map(
    [...(eligiblePendingBins?.values() ?? [])].flat().map((bin) => [bin.id, bin.onHand]),
  );
  const shipmentDataFailure = [
    availableBalancesResult,
    requiredBoxesResult,
    warehousesResult,
    locationsResult,
  ].find((result) => result.error);
  if (shipmentDataFailure?.error)
    throw new Error(shipmentDataFailure.error.message);
  const warehouseNameById = new Map(
    (warehousesResult.data ?? []).map((warehouse) => [
      warehouse.id,
      warehouse.name,
    ]),
  );
  const locationById = new Map(
    (locationsResult.data ?? []).map((location) => [location.id, location]),
  );
  const boxesByShipmentProduct = new Map<
    string,
    typeof requiredBoxesResult.data
  >();
  for (const box of requiredBoxesResult.data ?? []) {
    const boxes = boxesByShipmentProduct.get(box.product_id) ?? [];
    boxes.push(box);
    boxesByShipmentProduct.set(box.product_id, boxes);
  }
  const balancesByShipmentProduct = new Map<
    string,
    typeof availableBalancesResult.data
  >();
  for (const balance of availableBalancesResult.data ?? []) {
    const balances = balancesByShipmentProduct.get(balance.product_id) ?? [];
    balances.push(balance);
    balancesByShipmentProduct.set(balance.product_id, balances);
  }
  const shipmentLines = eligibleLines.map((line) => {
    const requiredBoxes = boxesByShipmentProduct.get(line.product_id) ?? [];
    const reservation = reservations?.get(line.id);
    const balances = (balancesByShipmentProduct.get(line.product_id) ?? []).filter((balance) => {
      const location = locationById.get(balance.warehouse_location_id);
      return !reservations || (balance.warehouse_id === reservation?.warehouseId && location?.is_active && location.is_pickable);
    });
    const locationBalances = !line.product?.no_box_needed
      ? requiredBoxes.map((box) => ({
          ...box,
          balances: balances
            .filter((balance) => balance.product_packing_box_id === box.id)
            .map((balance) => ({
              ...balance,
              warehouseName:
                warehouseNameById.get(balance.warehouse_id) ?? "Warehouse",
              location: locationById.get(balance.warehouse_location_id),
            })),
        }))
      : [
          {
            id: `sku-${line.product_id}`,
            box_label: "No packing box",
            box_sequence: 1,
            balances: balances
              .filter((balance) => !balance.product_packing_box_id)
              .map((balance) => ({
                ...balance,
                warehouseName:
                  warehouseNameById.get(balance.warehouse_id) ?? "Warehouse",
                location: locationById.get(balance.warehouse_location_id),
              })),
          },
        ];
    const readyQuantity = !locationBalances.length ? 0 : reservations ? reservation?.sets ?? 0
      : Math.min(
          ...locationBalances.map((box) =>
            box.balances.reduce(
              (sum, balance) => sum + Number(balance.quantity_available),
              0,
            ),
          ),
        );
    return { ...line, locationBalances, readyQuantity };
  });
  const packedOrderLineIds = new Set(
    packingLines.map((line) => line.sales_order_line_id),
  );
  const additionalShipmentLines = shipmentLines.filter(
    (line) => !packedOrderLineIds.has(line.id),
  );
  const shipmentLineByOrderLineId = new Map(
    shipmentLines.map((line) => [line.id, line]),
  );
  const shipmentPolicy = summarizeShippingPolicy(
    eligibleLines.map((line) => ({
      id: line.id,
      productId: reservations ? line.id : line.product_id,
      quantityCancelled: line.quantity_cancelled,
      quantityCleared: line.quantity_cleared,
      quantityOrdered: line.quantity_ordered,
      quantityShipped: line.quantity_shipped,
    })),
    new Map(
      shipmentLines.map((line) => [reservations ? line.id : line.product_id, line.readyQuantity]),
    ),
    order.allow_partial_shipping,
  );
  const pickedQuantityByPackingLineAndBalance = new Map<string, number>();
  for (const allocation of packingLineBoxAllocations) {
    if (allocation.inventory_balance_id) {
      const key = `${allocation.packing_list_line_id}:${allocation.inventory_balance_id}`;
      pickedQuantityByPackingLineAndBalance.set(
        key,
        (pickedQuantityByPackingLineAndBalance.get(key) ?? 0) +
          Number(allocation.box_quantity_shipped),
      );
    }
  }
  const packingBoxById = new Map(
    (requiredBoxesResult.data ?? []).map((box) => [box.id, box]),
  );
  const draftPackingListLines = packingLines.map((line) => {
    const savedPicks = packingLineBoxAllocations.filter((pick) =>
      pick.packing_list_line_id === line.id && Number(pick.box_quantity_shipped) > 0);
    const noBoxNeeded = line.product?.no_box_needed === true;
    const requiredBoxes = noBoxNeeded ? [] : boxesByShipmentProduct.get(line.product_id) ?? [];
    const packing = summarizePreparationBoxPicks(Number(line.quantity_shipped), requiredBoxes.map((box) => ({
      id: box.id,
      label: packingBoxLabel(box.box_sequence, box.box_label),
      hasDetails: hasPackingBoxDetails(box),
    })), savedPicks.map((pick) => ({
      boxId: pick.product_packing_box_id,
      quantity: Number(pick.box_quantity_shipped),
    })), noBoxNeeded);
    const boxProgress = new Map<string | null, { label: string; quantity: number }>(requiredBoxes.map((box) =>
      [box.id, { label: `Box ${box.box_sequence}`, quantity: 0 }]));
    for (const pick of savedPicks) {
      if (!pick.warehouse_location_id) continue;
      const boxId = pick.product_packing_box_id;
      const progress = boxProgress.get(boxId);
      if (progress) progress.quantity += Number(pick.box_quantity_shipped);
      else if (noBoxNeeded && boxId === null) boxProgress.set(boxId, {
        label: "Item units",
        quantity: Number(pick.box_quantity_shipped),
      });
    }
    const details = savedPicks.map((allocation) => {
      const box = allocation.product_packing_box_id ? packingBoxById.get(allocation.product_packing_box_id) : null;
      const location = allocation.warehouse_location_id ? locationById.get(allocation.warehouse_location_id) : null;
      return {
        boxLabel: allocation.product_packing_box_id
          ? packingBoxLabel(allocation.box_sequence_snapshot, box?.box_label ?? allocation.box_label_snapshot)
          : noBoxNeeded ? "Box details not recorded" : "Required box not assigned",
        id: allocation.id,
        locationKey: allocation.warehouse_location_id
          ? `${allocation.warehouse_id}:${allocation.warehouse_location_id}`
          : `unassigned:${allocation.id}`,
        locationLabel: location
          ? `${location.location_code}${location.location_name ? ` - ${location.location_name}` : ""}`
          : "Location not assigned",
        quantity: Number(allocation.box_quantity_shipped),
        warehouseName: allocation.warehouse_id
          ? (warehouseNameById.get(allocation.warehouse_id) ?? "Warehouse")
          : "Warehouse not assigned",
      };
    });
    return {
      boxCount: savedPicks.reduce((sum, pick) => sum + (pick.product_packing_box_id ? Number(pick.box_quantity_shipped) : 0), 0),
      packing,
      packingNote: noBoxNeeded ? "Box details not recorded" : packing.missingBoxSetup ? "Required packing box is not configured"
        : packing.missingBoxDetails.length ? `Required box details missing: ${packing.missingBoxDetails.join(", ")}`
        : packing.incomplete ? "Required box picks incomplete" : null,
      details,
      picking: summarizeShipmentPicks([...boxProgress.values()]),
      id: line.id,
      itemName: line.product_name_snapshot,
      locationCount: new Set(
        details
          .filter((detail) => !detail.locationKey.startsWith("unassigned:"))
          .map((detail) => detail.locationKey),
      ).size,
      quantityToShip: Number(line.quantity_shipped),
      sku: line.product_sku_snapshot,
    };
  });
  const locatedPicks = packingLineBoxAllocations.map((allocation) => ({
    boxQuantityShipped: Number(allocation.box_quantity_shipped),
    packingListLineId: allocation.packing_list_line_id,
    warehouseId: allocation.warehouse_id,
    warehouseLocationId: allocation.warehouse_location_id,
  }));
  const canDownloadShippingPreparationList = allPackingLinesHaveWarehouseLocations(packingLines, locatedPicks);
  const pendingEditorLines: PendingShipmentEditorLine[] = packingLines.map((line) => {
    const shipmentLine = shipmentLineByOrderLineId.get(line.sales_order_line_id);
    const orderLine = order.lines.find((item) => item.id === line.sales_order_line_id);
    const boxes: PendingShipmentEditorLine["boxes"] = (shipmentLine?.locationBalances ?? []).map((box) => ({
      label: box.id.startsWith("sku-") ? "Unboxed item" : `Box ${box.box_sequence}${box.box_label ? `: ${box.box_label}` : ""}`,
      bins: box.balances.filter((balance) => pendingBinOnHand.has(balance.id)).map((balance) => ({
        id: balance.id,
        label: [balance.warehouseName, balance.location?.location_code, balance.location?.location_name].filter(Boolean).join(" · "),
        available: Math.min(Number(balance.quantity_available), pendingBinOnHand.get(balance.id) ?? 0),
        quantity: pickedQuantityByPackingLineAndBalance.get(`${line.id}:${balance.id}`) ?? 0,
      })),
    }));
    const availableBinIds = new Set(boxes.flatMap((box) => box.bins.map((bin) => bin.id)));
    const oldBins = new Map<string, PendingShipmentEditorLine["boxes"][number]["bins"][number]>();
    for (const pick of packingLineBoxAllocations) {
      if (pick.packing_list_line_id !== line.id) continue;
      const id = pick.inventory_balance_id ?? pick.id;
      if (availableBinIds.has(id)) continue;
      const oldBin = oldBins.get(id);
      if (oldBin) {
        oldBin.quantity += Number(pick.box_quantity_shipped);
        continue;
      }
      const location = locationById.get(pick.warehouse_location_id);
      oldBins.set(id, {
        id,
        label: [pick.box_label_snapshot, warehouseNameById.get(pick.warehouse_id), location?.location_code, location?.location_name].filter(Boolean).join(" · ") || "Unknown bin",
        available: 0,
        quantity: Number(pick.box_quantity_shipped),
      });
    }
    if (oldBins.size) boxes.push({ label: "Saved picks at unavailable bins", required: false, bins: [...oldBins.values()] });
    return {
      id: line.id,
      sku: line.product_sku_snapshot,
      product: line.product_name_snapshot,
      ordered: Number(orderLine?.quantity_ordered ?? 0),
      previouslyShipped: Number(orderLine?.quantity_shipped ?? 0),
      remaining: shipmentLine?.remainingQuantity ?? 0,
      reserved: reservations ? shipmentLine?.readyQuantity ?? 0 : undefined,
      boxes,
    };
  });
  const savedPickProgress = reviewPendingShipmentPicks(pendingEditorLines);
  const savedPicks = summarizeSavedShipmentPicks(packingLines.map((line, index) => ({
    sku: line.product_sku_snapshot,
    expectedSets: Number(line.quantity_shipped),
    hasLocatedPicks: allPackingLinesHaveWarehouseLocations([line], locatedPicks),
    progress: savedPickProgress[index],
  })));
  const picksStatus = !packingLines.length
    ? "No items with planned picks"
    : [
        savedPicks.missing.length ? `Missing bin picks for ${savedPicks.missing.join(", ")}` : null,
        savedPicks.invalid.length ? `Check saved bin quantities and reservations for ${savedPicks.invalid.join(", ")}` : null,
      ].filter(Boolean).join(" · ") || "Plan saved and valid";
  const missingBoxSkus = draftPackingListLines.filter((line) => line.packing.missingBoxSetup || line.packing.missingBoxDetails.length).map((line) => line.sku);
  const incompleteBoxSkus = draftPackingListLines.filter((line) => line.packing.incomplete).map((line) => line.sku);
  const hasBoxOptionalLines = packingLines.some((line) => line.product?.no_box_needed);
  const setsStatus = missingBoxSkus.length ? `Required box details missing for ${missingBoxSkus.join(", ")}. Review Packing / Boxes for these products.`
    : incompleteBoxSkus.length ? `Incomplete or mismatched box picks for ${incompleteBoxSkus.join(", ")}.`
    : !packingLines.length ? "Complete the pick plan first."
    : hasBoxOptionalLines ? "Required boxes accounted for where applicable. Box details not recorded for box-optional items."
    : "All required box types accounted for.";
  const documentsCount = documentsResult.data?.length ?? 0;
  // Shipment release has no document requirement. Uploads are tracked separately.
  const documentsStatus = documentsCount === 1 ? "Optional · 1 attached" : `Optional · ${documentsCount} attached`;
  const savedSetsByOrderLine = new Map<string, number>();
  for (const line of packingLines) {
    savedSetsByOrderLine.set(line.sales_order_line_id, (savedSetsByOrderLine.get(line.sales_order_line_id) ?? 0) + Number(line.quantity_shipped));
  }
  const orderBlocksConfirmation = order.order_type === "quote" ||
    !canCreateShipmentForOrderStatus(order.status) || order.credit_hold_status === "on_credit_hold";
  const incompleteFullShipment = !order.allow_partial_shipping && order.lines.some((line) =>
    (savedSetsByOrderLine.get(line.id) ?? 0) !== Math.max(0, line.quantity_ordered - line.quantity_shipped - line.quantity_cancelled - line.quantity_cleared));
  const canConfirmPhysicalPicks = pendingShipment && !editingSection &&
    savedPicks.allPicksSaved && savedPicks.allSetsComplete && !incompleteBoxSkus.length &&
    !orderBlocksConfirmation && !incompleteFullShipment &&
    Boolean(packingList && ["draft", "released"].includes(packingList.status));
  const confirmationBlockers = [
    !pendingShipment ? "Only a pending shipment can be confirmed." : null,
    editLines ? "Save Draft Picks or Cancel Edit before confirming." : editingSection ? "Save or cancel your current edit." : null,
    missingDetails.length ? `Complete ${missingDetails.join(" and ")}.` : null,
    !savedPicks.allPicksSaved ? `${picksStatus}.` : null,
    incompleteBoxSkus.length ? setsStatus : null,
    !incompleteBoxSkus.length && savedPicks.incomplete.length ? "Review incomplete or mismatched picks." : null,
    orderBlocksConfirmation ? "Check the order status and credit hold." : null,
    incompleteFullShipment ? "This order requires every remaining set in one shipment." : null,
    packingList && !["draft", "released"].includes(packingList.status) ? "The packing list is no longer pending release." : null,
    pendingShipment && !physicalPicksConfirmed ? "Confirm physical picks before confirming the shipment." : null,
  ].filter(Boolean);
  const canCreateShipment =
    order.order_type !== "quote" &&
    canCreateShipmentForOrderStatus(order.status) &&
    order.credit_hold_status !== "on_credit_hold" &&
    shipmentLines.length > 0 &&
    shipmentPolicy.canShip;
  const shippingQueueHref = "/?module=shipping&shipping_tab=ready";
  const salesOrderHref = (!shipment ? orderReturnHref : undefined) ?? `/?module=orders&order=${order.id}`;
  const shipToSnapshot = order.ship_to_snapshot_json;
  const shipToAddress = addressSnapshotLines(
    shipToSnapshot && typeof shipToSnapshot === "object" && !Array.isArray(shipToSnapshot) ? shipToSnapshot : null,
    order.ship_to_display_name_snapshot,
  ).map((line, index) => (
    <p className="address-line" key={`${line}-${index}`}>{line}</p>
  ));
  const shippingRequirements = <>
    <p><strong>{order.shipping_priority === "highest" ? "Highest Priority" : "Normal Priority"}</strong></p>
    <p>
      {order.credit_hold_status === "on_credit_hold"
        ? "Credit hold must be resolved before shipping."
        : order.allow_partial_shipping
          ? "Partial shipping is allowed. Draft shipment creation does not reduce inventory."
          : "Complete shipment required. Every remaining item must be in stock before shipping."}
    </p>
  </>;

  return <>
    {!shipment && (
      <ErpBreadcrumb className="shipment-create-breadcrumb">
        <li><Link href="/">ERP Dashboard</Link></li>
        <li><span aria-hidden="true">›</span><Link href={shippingQueueHref}>Shipping Queue</Link></li>
        <li><span aria-hidden="true">›</span><Link href={salesOrderHref}>Sales Order {order.sales_order_number}</Link></li>
        <li><span aria-hidden="true">›</span><span aria-current="page">Create Shipment</span></li>
      </ErpBreadcrumb>
    )}
    <section className={shipment ? "dashboard-panel shipment-review-panel" : "dashboard-panel shipment-create-panel"}>
      {shipment ? (
        <header className="record-hero shipment-review-header">
          <ErpBreadcrumb>
            <li><Link href="/">ERP Dashboard</Link></li>
            <li><span aria-hidden="true">›</span><Link href={shippingQueueHref}>Shipping Queue</Link></li>
            <li><span aria-hidden="true">›</span><Link href={salesOrderHref}>Sales Order {order.sales_order_number}</Link></li>
            <li><span aria-hidden="true">›</span><span aria-current="page">{pendingShipment ? "Pending Shipment Review" : "Shipment Review"}</span></li>
          </ErpBreadcrumb>
          <div className="shipment-review-identity">
            <h1>{pendingShipment ? "Pending Shipment" : "Shipment"} {shipment.freight_shipment_number}</h1>
            <div className="shipment-review-facts">
              <StatusBadge tone="neutral" value={shipment.status} />
              <span>Sales Order {order.sales_order_number}</span>
              <Link className="context-parent-link" href={`/?customer=${order.customer_account_id}`}>{order.customer_name_snapshot}</Link>
              <span>Customer PO {order.customer_po_number || "Not set"}</span>
            </div>
          </div>
        </header>
      ) : <header className="shipment-create-header">
        <h1>Create Shipment</h1>
        <div className="shipment-create-facts">
          <span>Sales Order {order.sales_order_number}</span>
          <Link className="context-parent-link" href={`/?customer=${order.customer_account_id}`}>{order.customer_name_snapshot}</Link>
          <span>Customer PO {order.customer_po_number || "Not set"}</span>
        </div>
      </header>}
      {error && !lineConfirmationError ? <p className="form-alert" role="alert">{error}</p> : null}
      {notice ? <p className="form-notice">{notice}</p> : null}
      {!shipment && canCreateShipment && <p className="fieldset-note">
        Save a pending shipment to plan warehouse picks. Before confirming it, select a carrier or Customer Pickup and enter any tracking reference required by the freight method.
      </p>}
      {missingDetails.length > 0 && (
        <section className="shipment-confirmation-note form-alert" id="shipment-confirmation-details" aria-labelledby="shipment-confirmation-details-heading">
          <div>
            <strong id="shipment-confirmation-details-heading">Required before confirming</strong>
            <ul>{missingDetails.map((field) => <li key={field}>{field}</li>)}</ul>
          </div>
          {editHeader ? (
            <Link className="secondary-action secondary-action--light" href="#shipment-details-editor">Complete Shipment Details</Link>
          ) : !editingSection ? (
            <Link className="secondary-action secondary-action--light" href={detailsHref}>Complete Shipment Details</Link>
          ) : <p className="fieldset-note">Save or cancel your current edit to open Shipment Details.</p>}
        </section>
      )}
      {!shipment && <section className="detail-section order-address-section shipment-create-summary">
        <article className="info-panel">
          <h3>Ship-to Address</h3>
          {shipToAddress}
        </article>
        <article className="info-panel">
          <h3>Shipment Status</h3>
          {shippingRequirements}
        </article>
      </section>}
      {shipment ? (
        <section className="detail-section shipment-workspace-section">
          <article className="data-section shipment-review-address">
            <div className="section-title"><h3>Ship-to Address</h3></div>
            <div className="shipment-review-address-body">
              {shipToAddress}
            </div>
          </article>
          <article className="data-section" id="shipment-details">
            <div className="section-title">
              <h3>Shipment Details</h3>
              <div className="section-title-actions">
                {!editingSection && pendingShipment ? (
                  <Link className="text-action" href={detailsHref}>
                    Edit Shipment Details
                  </Link>
                ) : null}
              </div>
            </div>
            {editHeader && pendingShipment ? (
              <ShipmentSectionEditForm
                action={updateShipmentDetailsAction}
                className="customer-form compact-form"
                id="shipment-details-editor"
              >
                <input name="order_id" type="hidden" value={order.id} />
                <input name="shipment_id" type="hidden" value={shipment.id} />
                <div className="form-grid">
                  <ShipmentCarrierFields
                    carriers={carriers ?? []}
                    currentCarrier={shipment.carrier ?? ""}
                    currentCarrierAccountNumber={shipment.carrier_account_number_snapshot ?? ""}
                    currentShippingType={shipment.shipping_type ?? ""}
                    customerCarriers={customerCarriers}
                    actualCost={shipment.freight_cost ?? 0}
                    masterTrackingNumber={shipment.master_tracking_number ?? ""}
                    proNumber={shipment.pro_number ?? ""}
                    bolNumber={shipment.bol_number ?? ""}
                  />
                  <label className="full-width-field">
                    Internal Shipment Notes
                    <textarea
                      defaultValue={shipment.notes ?? ""}
                      name="shipment_notes"
                      rows={2}
                    />
                  </label>
                </div>
                <div className="form-actions">
                  <button className="primary-action" type="submit">
                    Save Shipment Details
                  </button>
                  <Link className="secondary-action" href={`${confirmationHref}#shipment-details`}>
                    Cancel
                  </Link>
                </div>
              </ShipmentSectionEditForm>
            ) : (
              <dl className="shipment-review-details">
                <div>
                  <dt>Carrier</dt>
                  <dd>{shipment.carrier || (shipment.shipping_type === "will_call" ? pickupCarrier : "Not set")}</dd>
                </div>
                <div>
                  <dt>Freight Type</dt>
                  <dd>
                    {shipment.shipping_type
                      ? shipmentFreightTypeLabels[shipment.shipping_type]
                      : "Not set"}
                  </dd>
                </div>
                <div>
                  <dt>Internal Freight Cost</dt>
                  <dd>{money(shipment.freight_cost)}</dd>
                </div>
                {order.ground_freight_terms_snapshot === "prepaid" ? (
                  <div>
                    <dt>Customer Freight Charge</dt>
                    <dd>
                      {Number(packingList?.shipping_fee ?? 0) === 0
                        ? "Free Freight"
                        : money(packingList?.shipping_fee)}
                    </dd>
                  </div>
                ) : null}
                {shipment.shipping_type === "will_call" ? (
                  <div><dt>Tracking</dt><dd>Not required for Customer Pickup</dd></div>
                ) : shipmentTrackingFields(shipment.shipping_type).map(({ key, label: fieldLabel }) => (
                  <div key={key}>
                    <dt>{fieldLabel}</dt><dd>{shipment[key] || "Not set"}</dd>
                  </div>
                ))}
                {shipment.carrier_account_number_snapshot ? (
                  <div>
                    <dt>Carrier Billing</dt>
                    <dd>
                      Customer carrier account: {shipment.carrier_account_number_snapshot}
                    </dd>
                  </div>
                ) : null}
                <div className="shipment-review-notes">
                  <dt>Internal Notes</dt>
                  <dd>{shipment.notes || "None"}</dd>
                </div>
              </dl>
            )}
          </article>
          <section className="shipment-review-requirements full-width-field" aria-label="Shipping Requirements">
            {shippingRequirements}
          </section>
          <article className="data-section full-width-field" id="shipment-documents">
            <div className="section-title">
              <h3>Shipping Documents</h3>
              <div className="section-title-actions">
                {!editingSection && pendingShipment ? (
                  <Link className="text-action" href={documentsHref}>
                    Edit Documents
                  </Link>
                ) : null}
                <span>{documentsResult.data?.length ?? 0}</span>
              </div>
            </div>
            {editDocuments ? (
              <ShipmentSectionEditForm
                action={uploadShipmentDocumentAction}
                className="attachment-upload-form"
              >
                <input name="order_id" type="hidden" value={order.id} />
                <input name="shipment_id" type="hidden" value={shipment.id} />
                <label>
                  Document
                  <input
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png"
                    name="shipping_document_file"
                    type="file"
                  />
                </label>
                <label>
                  Document Type
                  <select defaultValue="other" name="shipping_document_type">
                    <option value="bol">Bill of Lading (BOL)</option>
                    <option value="shipping_label">Shipping Label</option>
                    <option value="other">Other Shipping Document</option>
                  </select>
                </label>
                <button className="primary-action" type="submit">
                  Add Document
                </button>
                <Link className="secondary-action" href={`${confirmationHref}#shipment-documents`}>
                  Cancel
                </Link>
              </ShipmentSectionEditForm>
            ) : null}
            <div className="compact-list">
              {(documentsResult.data ?? []).length === 0 ? (
                <EmptyState text="No shipping documents were attached." />
              ) : (
                (documentsResult.data ?? []).map((document) => (
                  <div className="compact-row" key={document.id}>
                    <div>
                      <strong>{document.original_file_name}</strong>
                      <span>
                        {label(document.category ?? "shipping document")} |{" "}
                        {timestampLabel(document.uploaded_at)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </article>
          <article className="data-section full-width-field shipment-review-picks" id="shipment-picks">
            <div className="section-title">
              <h3>
                {packingList ? (
                  <ShippingPreparationListLink
                    canDownload={canDownloadShippingPreparationList}
                    previewHref={`/?module=shipping-preparation-packing-list&preparation_packing_list=${packingList.id}`}
                  />
                ) : (
                  "Shipping Preparation List"
                )}
              </h3>
              {packingList && <span>Packing List {packingList.packing_list_number}</span>}
              {!editingSection && pendingShipment ? (
                <Link className="text-action" href={picksHref}>
                  Edit Picks
                </Link>
              ) : null}
            </div>
            {editLines && packingList && pendingShipment ? (
              <>
                <PendingShipmentPickEditor
                  action={updatePendingPackingListLinesAction}
                  ids={{ order: order.id, shipment: shipment.id, packingList: packingList.id }}
                  lines={pendingEditorLines}
                  backHref={`${confirmationHref}#shipment-picks`}
                />
                {additionalShipmentLines.length ? (
                  <ShipmentSectionEditForm
                    action={addPendingPackingListLinesAction}
                    className="customer-form compact-form shipment-add-items-form"
                  >
                    <input name="order_id" type="hidden" value={order.id} />
                    <input
                      name="shipment_id"
                      type="hidden"
                      value={shipment.id}
                    />
                    <input
                      name="packing_list_id"
                      type="hidden"
                      value={packingList.id}
                    />
                    <fieldset>
                      <legend>Add Available Order Items</legend>
                      <p className="fieldset-note">
                        Open Available to choose the warehouse/bin and quantity
                        for an additional order item. Plan unboxed parts using their SKU inventory location.
                      </p>
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>SKU</th>
                              <th>Item</th>
                              <th>Remaining</th>
                              <th>Available</th>
                            </tr>
                          </thead>
                          <tbody>
                            {additionalShipmentLines.map((line) => (
                              <tr key={line.id}>
                                <td>{line.product_sku_snapshot}</td>
                                <td>{line.product_name_snapshot}</td>
                                <td>
                                  {numberFormatter.format(
                                    line.remainingQuantity,
                                  )}
                                </td>
                                <td>
                                  <details className="shipment-location-picker">
                                    <summary>
                                      <strong>
                                        {numberFormatter.format(
                                          line.readyQuantity,
                                        )}{" "}
                                        available
                                      </strong>
                                      <span>Allocate Qty and Locations</span>
                                    </summary>
                                    {line.locationBalances.map((box) => (
                                      <section
                                        className="shipment-box-picks"
                                        key={box.id}
                                      >
                                        <strong>
                                          {box.box_label === "No packing box"
                                            ? "SKU Inventory (No packing box)"
                                            : `Box ${box.box_sequence}${box.box_label ? `: ${box.box_label}` : ""}`}
                                        </strong>
                                        {box.balances.length ? (
                                          <table>
                                            <thead>
                                              <tr>
                                                <th>Warehouse</th>
                                                <th>Bin</th>
                                                <th>Available</th>
                                                <th>Planned Pick Qty</th>
                                              </tr>
                                            </thead>
                                            <tbody>
                                              {box.balances.map((balance) => (
                                                <tr key={balance.id}>
                                                  <td>
                                                    {balance.warehouseName}
                                                  </td>
                                                  <td>
                                                    {balance.location
                                                      ?.location_code ??
                                                      "Location"}
                                                    {balance.location
                                                      ?.location_name
                                                      ? ` - ${balance.location.location_name}`
                                                      : ""}
                                                  </td>
                                                  <td>
                                                    {numberFormatter.format(
                                                      Number(
                                                        balance.quantity_available,
                                                      ),
                                                    )}
                                                  </td>
                                                  <td>
                                                    <input
                                                      defaultValue="0"
                                                      max={Number(
                                                        balance.quantity_available,
                                                      )}
                                                      min="0"
                                                      name={`additional_shipment_balance_${line.id}_${balance.id}`}
                                                      step="1"
                                                      type="number"
                                                    />
                                                  </td>
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        ) : (
                                          <span className="muted-copy">
                                            No inventory location is set up for
                                            this item.
                                          </span>
                                        )}
                                      </section>
                                    ))}
                                  </details>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </fieldset>
                    <div className="form-actions">
                      <button className="primary-action" type="submit">
                        Add Selected Items
                      </button>
                    </div>
                  </ShipmentSectionEditForm>
                ) : (
                  <p className="fieldset-note">
                    All currently available order items are already included in
                    this draft packing list.
                  </p>
                )}
              </>
            ) : (
              <DraftPackingListTable lines={draftPackingListLines} confirmed={physicalPicksConfirmed} />
            )}
            {pendingShipment && !editingSection && (
              <div className="shipment-physical-picks">
                <StatusBadge tone={physicalPicksConfirmed ? "good" : "neutral"}
                  value={physicalPicksConfirmed ? "Physical picks confirmed" : "Planned picks"} />
                {!physicalPicksConfirmed && (
                  <p className="fieldset-note">
                    {canConfirmPhysicalPicks
                      ? "Confirm after physically picking the saved quantities from the listed bins. Inventory changes when the shipment is confirmed."
                      : "Save a valid pick plan for every required box before confirming physical picks."}
                  </p>
                )}
                {!physicalPicksConfirmed && canConfirmPhysicalPicks && (
                  <form action={confirmPhysicalShipmentPicksAction}>
                    <input name="order_id" type="hidden" value={order.id} />
                    <input name="shipment_id" type="hidden" value={shipment.id} />
                    <input name="pick_plan_revision" type="hidden" value={shipment.pick_plan_revision} />
                    <ConfirmPhysicalPicksButton />
                  </form>
                )}
              </div>
            )}
            {lineConfirmationError ? <p className="form-alert" id="shipment-confirmation-error" role="alert">
              {lineConfirmationError}
            </p> : null}
            {pendingShipment && (
              <section className="shipment-readiness" aria-labelledby="shipment-readiness-heading">
                <h4 id="shipment-readiness-heading">Shipment readiness</h4>
                <dl>
                  <div><dt>Shipment details</dt><dd>{missingDetails.length ? `Missing ${missingDetails.join(" and ")}` : "Complete"}</dd></div>
                  <div><dt>Pick plan</dt><dd>{picksStatus}</dd></div>
                  <div><dt>Physical picks</dt><dd>{physicalPicksConfirmed ? "Confirmed" : "Awaiting confirmation"}</dd></div>
                  <div><dt>Packing readiness</dt><dd>{setsStatus}</dd></div>
                  <div><dt>Documents</dt><dd>{documentsStatus}</dd></div>
                </dl>
              </section>
            )}
            <div aria-label="Final shipment actions" className="form-actions shipment-final-actions" role="group">
              <form action={confirmPendingShipmentAction}>
                <input name="order_id" type="hidden" value={order.id} />
                <input name="shipment_id" type="hidden" value={shipment.id} />
                <ConfirmShipmentButton describedBy={confirmationBlockers.length ? "shipment-confirmation-reason" : undefined}
                  disabled={confirmationBlockers.length > 0 || !savedPicks.allSetsComplete} />
              </form>
              <Link
                className="secondary-action"
                href={shippingQueueHref}
              >
                Back to Shipping Queue
              </Link>
              {shipment.status === "pending" || shipment.status === "in_progress" ? (
                <CancelShipmentButton
                  cancelAction={cancelPendingShipmentAction}
                  orderId={order.id}
                  shipmentId={shipment.id}
                  shipmentNumber={shipment.freight_shipment_number}
                />
              ) : null}
              {confirmationBlockers.length > 0 && (
                <p id="shipment-confirmation-reason" className="fieldset-note">{confirmationBlockers.join(" ")}</p>
              )}
            </div>
          </article>
        </section>
      ) : null}
      {!shipment && !canCreateShipment ? (
        <EmptyState
          text={
            !order.allow_partial_shipping && shipmentLines.some((line) => line.readyQuantity > 0)
              ? "Partial shipping is set to No. This order cannot ship until every remaining item is in stock."
              : "This order does not currently have items available to ship."
          }
        />
      ) : null}
      {!shipment && canCreateShipment ? (
        <ShipmentCreateForm action={createPendingShipmentAction} allowPartialShipping={order.allow_partial_shipping}>
          <input name="order_id" type="hidden" value={order.id} />
          <fieldset>
            <legend>Items to Ship</legend>
            <p className="fieldset-note">
              {order.allow_partial_shipping
                ? "Plan the quantities and bins for each box type. Warehouse staff confirm the physical picks on Pending Shipment Review."
                : "Plan the quantities and bins for every remaining item and required box type. Warehouse staff confirm the physical picks on Pending Shipment Review."}
            </p>
            <div className="table-wrap">
              <table className="data-table shipment-pick-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Item</th>
                    <th>Ordered</th>
                    <th>Previously Shipped</th>
                    <th>Remaining</th>
                    <th>Picking</th>
                  </tr>
                </thead>
                {shipmentLines.map((line) => (
                  <tbody className="shipment-pick-line" key={line.id} data-shipment-pick-line={line.id}
                    data-pick-sku={line.product_sku_snapshot} data-ready-quantity={line.readyQuantity} data-remaining-quantity={line.remainingQuantity}>
                    <tr className="shipment-pick-summary">
                      <td>{line.product_sku_snapshot}</td>
                      <td>{line.product_name_snapshot}</td>
                      <td>{numberFormatter.format(line.quantity_ordered)}</td>
                      <td>{numberFormatter.format(line.quantity_shipped)}</td>
                      <td>{numberFormatter.format(line.remainingQuantity)}</td>
                      <td>
                        <ShipmentPickControl lineId={line.id} available={line.readyQuantity} hasLocations={line.locationBalances.length > 0}
                          initialProgress={summarizeShipmentPicks(line.locationBalances.map((box) => ({
                            label: `Box ${box.box_sequence}`,
                            quantity: 0,
                          })))} />
                      </td>
                    </tr>
                    {line.locationBalances.length ? <tr className="shipment-pick-details-row">
                      <td colSpan={6}>
                        <section className="order-pick-locations shipment-pick-panel" id={"shipment-pick-panel-" + line.id}
                          aria-labelledby={"shipment-pick-heading-" + line.id}>
                          <header className="order-pick-locations-header">
                            <h4 id={"shipment-pick-heading-" + line.id}>Qty and Locations · {line.product_sku_snapshot}</h4>
                          </header>
                          <div className="order-pick-locations-body">
                            {line.locationBalances.map((box) => (
                              <section
                                className="shipment-box-picks"
                                data-pick-box-type={box.id}
                                data-pick-box-label={`Box ${box.box_sequence}`}
                                key={box.id}
                              >
                                <strong>
                                  Box {box.box_sequence}
                                  {box.box_label ? `: ${box.box_label}` : ""}
                                </strong>
                                {box.balances.length ? (
                                  <table>
                                    <thead>
                                      <tr>
                                        <th>Warehouse</th>
                                        <th>Bin</th>
                                        <th>Available</th>
                                        <th>Planned Pick Qty</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {box.balances.map((balance) => (
                                        <tr key={balance.id}>
                                          <td>{balance.warehouseName}</td>
                                          <td>
                                            {balance.location?.location_code ??
                                              "Location"}
                                            {balance.location?.location_name
                                              ? ` - ${balance.location.location_name}`
                                              : ""}
                                          </td>
                                          <td>
                                            {numberFormatter.format(
                                              Number(
                                                balance.quantity_available,
                                              ),
                                            )}
                                          </td>
                                          <td>
                                            <input
                                              defaultValue={0}
                                              aria-label={"Planned pick quantity at " + (balance.location?.location_code ?? "this location")}
                                              aria-describedby={`shipment-pick-error-${line.id}`}
                                              data-packing-box-id={box.id}
                                              data-pick-box={box.id.startsWith("sku-") ? "Unboxed" : `Box ${box.box_sequence}${box.box_label ? `: ${box.box_label}` : ""}`}
                                              data-pick-location={[balance.warehouseName, balance.location?.location_code, balance.location?.location_name].filter(Boolean).join(" · ")}
                                              max={Math.min(
                                                Number(
                                                  balance.quantity_available,
                                                ),
                                                line.remainingQuantity,
                                              )}
                                              min="0"
                                              name={`shipment_balance_${line.id}_${balance.id}`}
                                              step="1"
                                              type="number"
                                            />
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                ) : (
                                  <span className="muted-copy">
                                    No inventory location is set up for this
                                    box.
                                  </span>
                                )}
                              </section>
                            ))}
                          </div>
                        </section>
                      </td>
                    </tr> : null}
                  </tbody>
                ))}
              </table>
            </div>
          </fieldset>
          <fieldset>
            <legend>Freight Carrier and Tracking</legend>
            <div className="form-grid">
              <ShipmentCarrierFields carriers={carriers ?? []} customerCarriers={customerCarriers} actualCost="" />
              <label className="full-width-field">
                Internal Shipment Notes
                <textarea
                  name="shipment_notes"
                  rows={2}
                />
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend>Shipping Documents</legend>
            <div className="form-grid">
              <label>
                Documents
                <input
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png"
                  multiple
                  name="shipping_document_files"
                  type="file"
                />
              </label>
              <label>
                Document Type
                <select defaultValue="other" name="shipping_document_type">
                  <option value="bol">Bill of Lading (BOL)</option>
                  <option value="shipping_label">Shipping Label</option>
                  <option value="other">Other Shipping Document</option>
                </select>
              </label>
            </div>
          </fieldset>
          <ShipmentDraftReview />
          <p className="fieldset-note" id="shipment-save-destination">
            Save this form to open Pending Shipment Review, where you can view the Shipping Preparation List.
          </p>
          <div className="form-actions">
            <ShipmentCreateSubmit />
            <Link
              className="secondary-action"
              href={salesOrderHref}
            >
              Cancel
            </Link>
          </div>
        </ShipmentCreateForm>
      ) : null}
    </section>
  </>;
}
