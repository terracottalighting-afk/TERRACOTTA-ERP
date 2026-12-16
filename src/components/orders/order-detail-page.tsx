import { requireErpPermission } from "@/lib/erp-workspace-access";
import { OrderBreadcrumb } from "@/components/orders/order-navigation";
import { updateOrderLineAllocationHold } from "@/components/orders/order-allocation-actions";
import { ReservationReleaseForm } from "@/components/orders/reservation-release-form";
import { orderDetailHref, orderListHref, orderListState, withOrderNavigation } from "@/lib/order-navigation";
import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusBadge } from "@/components/ui";
import {
  addressSnapshotLines,
  dateLabel,
  label,
  money,
  numberFormatter,
  timestampLabel,
} from "@/lib/formatters";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { summarizeShippingPolicy } from "@/lib/order-shipping-policy";
import { canCreateShipmentForOrderStatus } from "@/lib/order-lifecycle";
import { getOrderLineWarehouseReservations, getOrderPickLocations, getOrderReservationHistory, getOrderWarehouseAvailability, type OrderPickLocation } from "@/lib/warehouse-reservation-data";
import { getOrderReservationAccess } from "@/lib/order-reservation-access";
import { reservationNotice } from "@/lib/order-allocation";

type SalesOrderDetail = {
  allow_partial_shipping: boolean;
  bill_to_snapshot_json: Record<string, unknown> | null;
  converted_order?: { id: string; sales_order_number: string } | null;
  credit_hold_status: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  customer_po_number: string;
  id: string;
  lines: {
    available_inventory: number;
    brand_name_snapshot: string;
    discount_percent: number;
    id: string;
    line_total: number;
    product_id: string;
    product_name_snapshot: string;
    product_sku_snapshot: string;
    quantity_cancelled: number;
    quantity_cleared: number;
    quantity_ordered: number;
    quantity_shipped: number;
    unit_price: number;
  }[];
  notes: string | null;
  order_date: string;
  order_type: string;
  sales_rep_agency_id_snapshot: string | null;
  sales_rep_id_snapshot: string | null;
  sales_order_number: string;
  ship_to_display_name_snapshot: string;
  ship_to_snapshot_json: Record<string, unknown>;
  shipping_priority: string;
  status: string;
  status_reason: string | null;
  territory_id_snapshot: string | null;
  total_amount: number;
};

type ConvertQuoteAction = (formData: FormData) => Promise<void>;

function OrderPickLocations({ id, sku, rows }: { id: string; sku: string; rows: OrderPickLocation[] | undefined | null }) {
  const columns = ["Warehouse", "Zone", "Aisle", "Section", "Box type", "Condition", "Physical on hand"];
  return <section className="order-pick-locations" id={id} aria-labelledby={`${id}-heading`}>
    <header className="order-pick-locations-header">
      <h4 id={`${id}-heading`}>Pickable stock locations</h4>
      <span className="order-pick-locations-sku">{sku}</span>
    </header>
    <div className="order-pick-locations-body">
      {rows?.length ? <>
        <p className="order-stock-note">Physical counts show boxes or unboxed units at each location. Available sets and reservations are tracked for the whole fulfillment warehouse.</p>
        <table className="order-pick-location-table" role="table" aria-labelledby={`${id}-heading`}>
          <thead role="rowgroup"><tr role="row">
            {columns.map((column) => <th key={column} scope="col" role="columnheader">{column}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{rows.map((row) => <tr key={row.id} role="row">
            {[row.warehouse, row.zone ?? "—", row.aisle ?? "—", row.section, row.box ?? "Unboxed", label(row.condition), numberFormatter.format(row.onHand)]
              .map((value, index) => <td key={columns[index]} role="cell">
                <span aria-hidden="true" className="order-pick-mobile-label">{columns[index]}</span>{value}
              </td>)}
          </tr>)}</tbody>
        </table>
      </> : <p className="order-stock-note">{rows === null
        ? "Stock locations could not be loaded. Refresh the order to try again."
        : "No pickable stock for this item in its fulfillment warehouse."}</p>}
    </div>
  </section>;
}

export async function OrderDetailPage({
  convertQuoteToOrderAction,
  createdRgaId,
  error: actionError,
  notice,
  order,
  orderList,
  orderTab,
  returnCustomerId,
}: {
  convertQuoteToOrderAction: ConvertQuoteAction;
  createdRgaId?: string;
  error?: string;
  notice?: string;
  orderList?: string;
  order: SalesOrderDetail;
  orderTab?: string;
  returnCustomerId?: string;
}) {
  const supabase = createSupabaseAdminClient();
  const [
    { data: packingLists, error: packingListsError },
    { data: invoices, error: invoicesError },
    { data: rgas, error: rgasError },
  ] = await Promise.all([
    supabase
      .from("packing_list")
      .select("id, packing_list_number, freight_shipment_id, invoice_generation_status_snapshot, invoice_required, ship_date, status")
      .eq("sales_order_id", order.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("customer_invoice")
      .select(
        "id, packing_list_id, invoice_number, brand_name_snapshot, invoice_date, due_date, invoice_status, payment_status, total_amount, balance_due",
      )
      .eq("sales_order_id", order.id)
      .neq("invoice_status", "void")
      .order("invoice_date", { ascending: false }),
    supabase
      .from("rga")
      .select("id, rga_number, request_date, requested_resolution_type, status")
      .eq("sales_order_id", order.id)
      .order("created_at", { ascending: false }),
  ]);
  if (packingListsError) throw new Error(packingListsError.message);
  if (invoicesError) throw new Error(invoicesError.message);
  if (rgasError) throw new Error(rgasError.message);

  const reservations = order.order_type !== "quote" && order.lines.length
    ? await getOrderLineWarehouseReservations(order.lines.map((line) => line.id))
    : null;
  const warehouseChoices = reservations && canCreateShipmentForOrderStatus(order.status)
    && order.lines.some((line) => !reservations.get(line.id)?.warehouseId
      && line.quantity_ordered > line.quantity_shipped + line.quantity_cancelled + line.quantity_cleared)
    ? await supabase.from("warehouse").select("id, name").eq("is_active", true).order("name")
    : null;
  if (warehouseChoices?.error) throw new Error(warehouseChoices.error.message);
  const canManageReservations = Boolean(reservations && canCreateShipmentForOrderStatus(order.status));
  const hasAllocationQuantities = Boolean(reservations && [...reservations.values()].some((entry) => entry.awaitingAllocation !== null));
  const assignedWarehouses = [...new Set([...reservations?.values() ?? []]
    .flatMap((entry) => entry.warehouseId ? [entry.warehouseId] : []))];
  const orderProductIds = [...new Set(order.lines.map((line) => line.product_id))];
  const [reservationHistory, warehouseAvailability, reservationAccess, pickLocations] = await Promise.all([
    hasAllocationQuantities ? getOrderReservationHistory(order.id) : null,
    getOrderWarehouseAvailability(orderProductIds, assignedWarehouses),
    canManageReservations && (Boolean(warehouseChoices?.data?.length) || hasAllocationQuantities)
      ? getOrderReservationAccess(supabase) : null,
    getOrderPickLocations(orderProductIds, assignedWarehouses).catch((error: unknown) => {
      console.error("Could not load order pick locations", error);
      return null;
    }),
  ]);
  const reservationAccessError = reservationAccess ? reservationAccess.error : "Reservation changes are unavailable for this order.";
  const warehouseAssignmentError = reservationAccess?.developmentTest
    ? "Assigning a fulfillment warehouse requires an authorized ERP staff session." : reservationAccessError;
  const latestReservationEvent = reservationHistory?.[0];
  const latestReservationState = latestReservationEvent ? reservations?.get(latestReservationEvent.lineId) : undefined;
  const visibleNotice = notice?.startsWith("reservation-event:")
    ? reservationNotice(notice.slice("reservation-event:".length), latestReservationEvent,
      latestReservationState && { reserved: latestReservationState.sets, awaiting: latestReservationState.awaitingAllocation })
    : /^(?:\d+ sets? released(?: from this reservation)?\.?|Automatic allocation resumed\.)$/.test(notice ?? "") ? undefined : notice;

  async function assignFulfillmentWarehouse(formData: FormData) {
    "use server";
    await requireErpPermission("orders.sales", "write", "order.edit");
    const lineId = String(formData.get("line_id") ?? "");
    const warehouseId = String(formData.get("warehouse_id") ?? "");
    const returnHref = orderDetailHref(order.id, orderList, "profile", returnCustomerId);
    const access = await getOrderReservationAccess(createSupabaseAdminClient());
    if (access.error) redirect(withOrderNavigation(returnHref, { error: access.error }));
    if (access.developmentTest) redirect(withOrderNavigation(returnHref, { error: "Assigning a fulfillment warehouse requires an authorized ERP staff session." }));
    if (!order.lines.some((line) => line.id === lineId)
      || !warehouseChoices?.data?.some((warehouse) => warehouse.id === warehouseId))
      redirect(`${returnHref}&error=Choose%20an%20active%20warehouse.`);
    const { error } = await createSupabaseUntypedAdminClient().from("sales_order_line")
      .update({ fulfillment_warehouse_id: warehouseId }).eq("id", lineId).eq("sales_order_id", order.id)
      .is("fulfillment_warehouse_id", null);
    if (error) redirect(`${returnHref}&error=${encodeURIComponent(error.message)}`);
    redirect(returnHref);
  }

  const rgaIds = (rgas ?? []).map((rga) => rga.id);
  const [{ data: replacementLinks, error: replacementLinksError }, { data: creditMemos, error: creditMemosError }] = await Promise.all([
    rgaIds.length ? supabase.from("rga_replacement_order").select("rga_id, sales_order_id, status").in("rga_id", rgaIds) : Promise.resolve({ data: [], error: null }),
    rgaIds.length ? supabase.from("credit_memo").select("rga_id").in("rga_id", rgaIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (replacementLinksError) throw new Error(replacementLinksError.message);
  if (creditMemosError) throw new Error(creditMemosError.message);
  const replacementOrderIds = (replacementLinks ?? []).map((link) => link.sales_order_id);
  const { data: replacementOrders, error: replacementOrdersError } = replacementOrderIds.length
    ? await supabase.from("sales_order").select("id, status").in("id", replacementOrderIds)
    : { data: [], error: null };
  if (replacementOrdersError) throw new Error(replacementOrdersError.message);
  const replacementByRgaId = new Map((replacementLinks ?? []).map((link) => [link.rga_id, replacementOrders?.find((order) => order.id === link.sales_order_id) ?? null]));
  const creditMemoRgaIds = new Set((creditMemos ?? []).map((memo) => memo.rga_id));

  const latestPackingList = (packingLists ?? []).find(
    (packingList) => packingList.freight_shipment_id,
  ) ?? null;

  const shipmentIds = [...new Set(
    (packingLists ?? [])
      .map((packingList) => packingList.freight_shipment_id)
      .filter((shipmentId): shipmentId is string => Boolean(shipmentId)),
  )];
  const { data: shipments, error: shipmentsError } = shipmentIds.length
    ? await supabase
        .from("freight_shipment")
        .select("id, freight_shipment_number, status")
        .in("id", shipmentIds)
    : { data: [], error: null };
  if (shipmentsError) throw new Error(shipmentsError.message);
  const shipmentById = new Map((shipments ?? []).map((shipment) => [shipment.id, shipment]));
  const invoicesByPackingList = new Map<string, NonNullable<typeof invoices>>();
  for (const invoice of invoices ?? []) {
    const relatedInvoices = invoicesByPackingList.get(invoice.packing_list_id) ?? [];
    relatedInvoices.push(invoice);
    invoicesByPackingList.set(invoice.packing_list_id, relatedInvoices);
  }

  const { data: latestShipment, error: latestShipmentError } =
    latestPackingList?.freight_shipment_id
      ? await supabase
          .from("freight_shipment")
          .select("id, status")
          .eq("id", latestPackingList.freight_shipment_id)
          .maybeSingle()
      : { data: null, error: null };
  if (latestShipmentError) throw new Error(latestShipmentError.message);

  const [territoryResult, agencyResult, salesRepResult] = await Promise.all([
    order.territory_id_snapshot
      ? supabase
          .from("territory")
          .select("territory_code, name")
          .eq("id", order.territory_id_snapshot)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    order.sales_rep_agency_id_snapshot
      ? supabase
          .from("sales_rep_agency")
          .select("name")
          .eq("id", order.sales_rep_agency_id_snapshot)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    order.sales_rep_id_snapshot
      ? supabase
          .from("sales_rep")
          .select("name")
          .eq("id", order.sales_rep_id_snapshot)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const coverageLookupError = [territoryResult, agencyResult, salesRepResult].find(
    (result) => result.error,
  );
  if (coverageLookupError?.error) throw new Error(coverageLookupError.error.message);

  const isQuote = order.order_type === "quote";
  const canEdit = ["open", "partially_shipped", "pending", "hold"].includes(order.status);
  const canEditHeader = !["closed", "cancelled", "deleted", "converted"].includes(order.status);
  const shippingPolicy = summarizeShippingPolicy(
    order.lines.map((line) => ({
      id: line.id,
      productId: reservations ? line.id : line.product_id,
      quantityCancelled: line.quantity_cancelled,
      quantityCleared: line.quantity_cleared,
      quantityOrdered: line.quantity_ordered,
      quantityShipped: line.quantity_shipped,
    })),
    new Map(
      order.lines.map((line) => reservations
        ? [line.id, reservations.get(line.id)?.sets ?? 0]
        : [line.product_id, line.available_inventory]),
    ),
    order.allow_partial_shipping,
  );
  const canShip =
    !isQuote &&
    canCreateShipmentForOrderStatus(order.status) &&
    order.credit_hold_status !== "on_credit_hold" &&
    shippingPolicy.canShip;
  const shippingStatus = shippingPolicy.remainingQuantity === 0
    ? "Complete"
    : !isQuote && order.credit_hold_status === "on_credit_hold"
      ? "On credit hold"
      : !isQuote && !canCreateShipmentForOrderStatus(order.status)
        ? label(order.status)
    : shippingPolicy.allRemainingItemsReady
      ? "Ready to ship"
      : order.allow_partial_shipping && shippingPolicy.readyQuantity > 0
        ? "Partial Ready"
        : "On Backorder";
  const listHref = orderListHref(orderList, isQuote);
  const detailHref = (tab?: string) => orderDetailHref(order.id, orderList, tab, returnCustomerId);
  const sectionEditHref = (section: "header" | "coverage" | "ship_to" | "bill_to" | "lines" | "notes") =>
    withOrderNavigation(detailHref("profile"), { order_action: "edit", order_edit_section: section });
  const pendingShipment = latestShipment?.status === "pending" || latestShipment?.status === "in_progress"
    ? latestShipment
    : null;
  const replacementRgaNumber =
    order.order_type === "rga_replacement" ? (order.notes?.match(/\b(RGA\d{8}-\d{4})\b/i)?.[1] ?? null) : null;
  const replacementReferenceRga = replacementRgaNumber
    ? await supabase
        .from("rga")
        .select("id, rga_number, sales_order_id, original_customer_po_number_snapshot")
        .eq("rga_number", replacementRgaNumber)
        .maybeSingle()
      : { data: null, error: null };
  const activeTab = isQuote
    ? "profile"
    : ["profile", "shipments", "rga"].includes(orderTab ?? "")
      ? orderTab!
      : "profile";
  const relatedHref = (href: string) => withOrderNavigation(href, {
    from_order: order.id,
    from_order_tab: activeTab,
    order_list: orderListState(orderList),
    return_customer: returnCustomerId,
  });
  const createdRga = (rgas ?? []).find((rga) => rga.id === createdRgaId);
  const rgaOperationalStatus = (rga: NonNullable<typeof rgas>[number]) => {
    if (rga.requested_resolution_type === "replacement" && rga.status === "authorized") {
      const replacementOrder = replacementByRgaId.get(rga.id);
      if (!replacementOrder) return "Waiting for Replacement Order";
      return ["partially_shipped", "shipped", "closed"].includes(replacementOrder.status) ? "Closed" : "Replacement Order Created";
    }
    if (rga.requested_resolution_type === "credit" && rga.status === "authorized") return creditMemoRgaIds.has(rga.id) ? "Closed" : "Waiting for Credit Memo";
    return label(rga.status);
  };

  return (
    <section className="dashboard-panel order-detail-panel">
      <OrderBreadcrumb listHref={listHref} orderNumber={order.sales_order_number} />
      <section className="record-hero">
        <div>
          {returnCustomerId ? <Link className="context-parent-link" href={"/?customer=" + returnCustomerId + "&tab=shipments"}>Back to Packing Lists</Link> : null}
          <div className="record-title-row">
            <h2>{order.sales_order_number}</h2>
            <StatusBadge tone={canEdit ? "good" : "neutral"} value={order.status} />
            {isQuote && order.status === "open" ? (
              <form action={convertQuoteToOrderAction} className="inline-status-action">
                <input name="order_id" type="hidden" value={order.id} />
                {orderList ? <input name="order_list" type="hidden" value={orderList} /> : null}
                <button className="status-badge status-badge--good status-badge--button" type="submit">
                  Convert to Order
                </button>
              </form>
            ) : null}
            {order.credit_hold_status === "on_credit_hold" ? <StatusBadge tone="warn" value="Credit Hold" /> : null}
          </div>
          <p>
            <Link className="context-parent-link" href={relatedHref(`/?customer=${order.customer_account_id}`)}>
              {order.customer_name_snapshot}
            </Link>{" "}
            | Customer PO {order.customer_po_number}
          </p>
          {isQuote && order.converted_order ? (
            <p>
              Converted PO:{" "}
              <Link className="table-link" href={`/?module=orders&order=${order.converted_order.id}`}>
                {order.converted_order.sales_order_number}
              </Link>
            </p>
          ) : null}
        </div>
        <div className="record-hero-actions">
          {!isQuote ? (
            <div className="order-document-action">
              <Link
                aria-describedby="order-document-options"
                className="secondary-action"
                href={relatedHref("/?module=order-acknowledgement&order=" + order.id)}
                target="_blank"
              >
                View Order Status
              </Link>
              <small id="order-document-options">Print / Save PDF or open an email draft</small>
            </div>
          ) : null}
          {!isQuote && (pendingShipment || canShip) ? (
            <Link
              className="primary-action ship-order-action"
              href={relatedHref(`/?module=shipment-create&order=${order.id}${pendingShipment ? `&shipment=${pendingShipment.id}` : ""}`)}
            >
              {pendingShipment ? "Continue Shipment" : "Ship Order"}
            </Link>
          ) : null}
          {isQuote ? (
            <Link className="secondary-action quote-export-link" href={relatedHref(`/?module=quote-document&quote=${order.id}`)} target="_blank">
              Export
            </Link>
          ) : null}
        </div>
      </section>

      {!isQuote ? <nav className="dashboard-tabs" aria-label="Order sections">
        <Link aria-current={activeTab === "profile" ? "page" : undefined} className={activeTab === "profile" ? "dashboard-tab dashboard-tab--active" : "dashboard-tab"} href={detailHref("profile")}>Order Profile</Link>
        <Link aria-current={activeTab === "shipments" ? "page" : undefined} className={activeTab === "shipments" ? "dashboard-tab dashboard-tab--active" : "dashboard-tab"} href={detailHref("shipments")}>Shipment &amp; Invoices</Link>
        <Link aria-current={activeTab === "rga" ? "page" : undefined} className={activeTab === "rga" ? "dashboard-tab dashboard-tab--active" : "dashboard-tab"} href={detailHref("rga")}>RGA</Link>
      </nav> : null}

      {visibleNotice || createdRga ? <p className="form-notice" role="status">
        {visibleNotice ?? "RGA created."}
        {createdRga ? <> <Link className="table-link" href={relatedHref("/?module=rga-detail&rga=" + createdRga.id)}>View {createdRga.rga_number}</Link></> : null}
      </p> : null}
      {actionError ? <p className="form-alert" role="alert">{actionError}</p> : null}
      {activeTab === "profile" ? <>
      {isQuote ? (
        <section className="data-section">
          <div className="section-title"><h3>Quote Profile</h3>{canEdit ? <Link className="text-action" href={sectionEditHref("header")}>Edit</Link> : null}</div>
          <dl className="quote-profile-summary">
            <div><dt>Quote Date</dt><dd>{dateLabel(order.order_date)}</dd></div>
            <div><dt>Status</dt><dd>{label(order.status)}</dd></div>
            <div><dt>Quoted Amount</dt><dd>{money(Number(order.total_amount ?? 0))}</dd></div>
          </dl>
        </section>
      ) : null}

      <section className={isQuote ? "detail-section" : "detail-section order-profile-summary-section"}>
        {!isQuote ? (
          <article className="info-panel">
            <div className="panel-title-row"><h3>Order Header</h3>{canEditHeader ? <Link className="text-action" href={sectionEditHref("header")}>Edit</Link> : null}</div>
            <dl className="order-detail-facts">
              <div><dt>Customer PO</dt><dd>{order.customer_po_number}</dd></div>
              <div><dt>Order Date</dt><dd>{dateLabel(order.order_date)}</dd></div>
              <div><dt>Order Type</dt><dd>{label(order.order_type)}</dd></div>
              <div><dt>Order Status</dt><dd>{label(order.status)}</dd></div>
              {order.status_reason ? <div><dt>{order.status === "pending" ? "Pending Reason" : "Hold Reason"}</dt><dd>{order.status_reason}</dd></div> : null}
              <div><dt>Order Total</dt><dd>{money(Number(order.total_amount ?? 0))}</dd></div>
              <div><dt>Partial shipments</dt><dd>{order.allow_partial_shipping ? "Allowed" : "Wait for all items"}</dd></div>
              <div><dt>Shipping Status</dt><dd>{shippingStatus}</dd></div>
              <div><dt>Ship to</dt><dd>{order.ship_to_display_name_snapshot || "Not set"}</dd></div>
            </dl>
          </article>
        ) : null}
        <article className="info-panel">
          <div className="panel-title-row"><h3>Sales Coverage</h3>{canEdit ? <Link className="text-action" href={sectionEditHref("coverage")}>Edit</Link> : null}</div>
          <dl className="order-detail-coverage">
            <div>
              <dt>Territory</dt>
              <dd>
                {territoryResult.data
                  ? `${territoryResult.data.territory_code} - ${territoryResult.data.name}`
                  : "Not assigned"}
              </dd>
            </div>
            <div>
              <dt>Sales Agency</dt>
              <dd>{agencyResult.data?.name ?? "Not assigned"}</dd>
            </div>
            <div>
              <dt>Sales Rep</dt>
              <dd>{salesRepResult.data?.name ?? "Not assigned"}</dd>
            </div>
          </dl>
        </article>
      </section>

      <section className="detail-section">
        <article className="data-section">
          <div className="section-title">
            <div>
              <h3 id="order-item-lines">Item Lines</h3>
              <p className="order-stock-note" id="order-stock-note">{reservations
                ? "Available counts complete sets still free to reserve in the fulfillment warehouse. Awaiting allocation is outstanding demand without a reservation."
                : "Companywide availability combines stock available for sale across warehouses."}</p>
            </div>
            {canEdit ? <Link className="text-action" href={sectionEditHref("lines")}>Edit</Link> : null}
          </div>
          <div aria-labelledby="order-item-lines" className="table-wrap" role="region" tabIndex={0}>
            <table className="data-table order-detail-item-table order-reservation-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">SKU</th><th role="columnheader" scope="col">Product</th>
                  <th role="columnheader" scope="col">Ordered</th><th role="columnheader" scope="col">Shipped</th>
                  {reservations ? <th className="order-item-reserved" role="columnheader" scope="col">Reserved</th> : null}
                  {hasAllocationQuantities ? <th className="order-item-awaiting" role="columnheader" scope="col">Awaiting allocation</th> : null}
                  <th aria-describedby="order-stock-note" role="columnheader" scope="col">{reservations ? "Available" : "Companywide availability"}</th>
                  <th className="order-item-price" role="columnheader" scope="col">Unit price</th>
                  <th className="order-item-discount" role="columnheader" scope="col">Discount</th>
                  <th className="order-item-price" role="columnheader" scope="col">Line total</th>
                </tr>
              </thead>
              {order.lines.map((line) => {
                const entry = reservations?.get(line.id);
                const events = reservationHistory?.filter((event) => event.lineId === line.id) ?? [];
                const hasOutstandingDemand = line.quantity_ordered > line.quantity_shipped + line.quantity_cancelled + line.quantity_cleared;
                const allocationSnapshot = reservationHistory && canManageReservations && entry?.warehouseId
                  && entry.awaitingAllocation !== null
                  && hasOutstandingDemand && (entry.sets > 0 || entry.allocationCeiling !== null) ? {
                    orderId: order.id,
                    lineId: line.id,
                    warehouseId: entry.warehouseId,
                    reservedSets: entry.sets,
                    awaitingAllocation: entry.awaitingAllocation,
                    allocationCeiling: entry.allocationCeiling,
                    orderList,
                    returnCustomerId,
                  } : null;
                const canAssign = Boolean(!entry?.warehouseId && warehouseChoices?.data?.length && hasOutstandingDemand);
                const showManagement = allocationSnapshot || canAssign || events.length > 0;
                const reservationPanelId = `reservation-${line.id}`;
                const locationPanelId = `pick-locations-${line.id}`;
                const warehouseSkuKey = entry?.warehouseId ? `${entry.warehouseId}:${line.product_id}` : null;
                const detailColSpan = 8 + Number(Boolean(reservations)) + Number(hasAllocationQuantities);
                const fullyShipped = Number(line.quantity_ordered) > 0 && Number(line.quantity_shipped) >= Number(line.quantity_ordered);
                return <tbody className="order-reservation-line" key={line.id} role="rowgroup">
                  <tr className={["order-item-summary", fullyShipped && "order-item-line--fully-shipped"].filter(Boolean).join(" ")} role="row">
                    <th className="order-item-sku" role="rowheader" scope="row"><Link className="table-link" href={line.product_sku_snapshot.startsWith("PT ")
                      ? `/?module=product-parts&part=${line.product_id}` : `/?module=products&product=${line.product_id}`}>
                      {line.product_sku_snapshot}
                    </Link></th>
                    <td className="order-item-product" role="cell">
                      {line.product_name_snapshot}
                      {line.brand_name_snapshot ? <span className="order-item-brand">{line.brand_name_snapshot}</span> : null}
                    </td>
                    <td role="cell"><span aria-hidden="true" className="order-item-mobile-label">Ordered</span>{line.quantity_ordered}</td>
                    <td role="cell"><span aria-hidden="true" className="order-item-mobile-label">Shipped</span>{line.quantity_shipped}{fullyShipped ? <small className="order-line-shipped-status">Fully shipped</small> : null}</td>
                    {reservations ? <td className="order-item-reserved" role="cell">
                      <span aria-hidden="true" className="order-item-mobile-label">Reserved</span>
                      {entry?.sets ?? 0}
                      {showManagement ? <details className="order-item-details">
                        <summary aria-controls={reservationPanelId}>Manage Reservation</summary>
                      </details> : null}
                    </td> : null}
                    {hasAllocationQuantities ? <td className="order-item-awaiting" role="cell">
                      <span aria-hidden="true" className="order-item-mobile-label">Awaiting allocation</span>
                      {entry?.awaitingAllocation ?? 0}
                      {canManageReservations && entry?.allocationCeiling != null && hasOutstandingDemand ? <small className="order-line-shipped-status order-line-allocation-hold">Manual allocation hold</small> : null}
                    </td> : null}
                    <td className="order-item-availability" role="cell">
                      <span aria-hidden="true" className="order-item-mobile-label">{reservations ? "Available" : "Companywide availability"}</span>
                      {reservations ? (warehouseSkuKey ? <>
                        <strong>{warehouseAvailability.get(warehouseSkuKey) ?? 0}</strong>
                        <details className="order-item-details">
                          <summary aria-controls={locationPanelId}>View locations</summary>
                        </details>
                      </> : <small>Warehouse unassigned</small>) : line.available_inventory}
                    </td>
                    <td className="order-item-price" role="cell"><span aria-hidden="true" className="order-item-mobile-label">Unit price</span>{money(Number(line.unit_price))}</td>
                    <td className="order-item-discount" role="cell"><span aria-hidden="true" className="order-item-mobile-label">Discount</span>{line.discount_percent}%</td>
                    <td className="order-item-price" role="cell"><span aria-hidden="true" className="order-item-mobile-label">Line total</span><strong>{money(line.line_total)}</strong></td>
                  </tr>
                  {warehouseSkuKey ? <tr className="order-item-details-row order-item-locations-row" role="row">
                    <td colSpan={detailColSpan} role="cell">
                      <OrderPickLocations id={locationPanelId} sku={line.product_sku_snapshot} rows={pickLocations === null ? null : pickLocations.get(warehouseSkuKey)} />
                    </td>
                  </tr> : null}
                  {showManagement ? <tr className="order-item-details-row order-item-reservation-row" role="row">
                    <td colSpan={detailColSpan} role="cell">
                      <div className="order-reservation-panel" id={reservationPanelId}>
                        {allocationSnapshot || canAssign ? <div className="order-reservation-controls">
                          <h4>{allocationSnapshot && allocationSnapshot.reservedSets > 0 ? "Release reserved sets" : "Reservation actions"}</h4>
                          {canAssign && warehouseAssignmentError ? <p className="order-reservation-help">{warehouseAssignmentError}</p> : null}
                          {allocationSnapshot && !allocationSnapshot.reservedSets && reservationAccessError ? <p className="order-reservation-help">{reservationAccessError}</p> : null}
                          {canAssign ? <form className="order-reservation-assign" action={assignFulfillmentWarehouse}>
                            <input type="hidden" name="line_id" value={line.id} />
                            <label>Fulfillment warehouse <select name="warehouse_id" defaultValue="" required disabled={Boolean(warehouseAssignmentError)}>
                              <option value="">Select warehouse</option>
                              {warehouseChoices?.data?.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
                            </select></label>
                            <button className="secondary-action" type="submit" disabled={Boolean(warehouseAssignmentError)}>Assign warehouse</button>
                          </form> : null}
                          {allocationSnapshot ? <div>
                            {allocationSnapshot.reservedSets > 0 ? <ReservationReleaseForm
                              action={updateOrderLineAllocationHold.bind(null, allocationSnapshot, "release")}
                              sku={line.product_sku_snapshot}
                              warehouse={entry?.warehouseName ?? "Fulfillment warehouse"}
                              reserved={allocationSnapshot.reservedSets}
                              awaiting={allocationSnapshot.awaitingAllocation}
                              authorizationError={reservationAccessError}
                            /> : null}
                            {allocationSnapshot.allocationCeiling !== null ? <form className="order-reservation-resume" action={updateOrderLineAllocationHold.bind(null, allocationSnapshot, "resume")}>
                              <button className="secondary-action" type="submit" disabled={Boolean(reservationAccessError)}>Resume automatic allocation</button>
                            </form> : null}
                          </div> : null}
                        </div> : null}
                        <section className="order-reservation-history" aria-label={`Reservation history for ${line.product_sku_snapshot}`}>
                          <h4>Reservation history</h4>
                          {events.length ? <ol>{events.map((event) => <li key={event.id}>
                            <strong>{event.action === "release" ? `Released ${event.quantity}` : `Resumed allocation · ${event.quantity} reserved`}</strong>
                            <div>{event.actorName} · <time dateTime={event.recordedAt}>{timestampLabel(event.recordedAt)}</time></div>
                            <div>{event.warehouseName} · {event.reservedAfter} reserved · {event.awaitingAfter} awaiting allocation</div>
                            {event.reason ? <div>{event.reason}</div> : null}
                          </li>)}</ol> : <p className="order-stock-note">No recorded reservation changes.</p>}
                        </section>
                      </div>
                    </td>
                  </tr> : null}
                </tbody>;
              })}
            </table>
          </div>
        </article>
      </section>

      {replacementRgaNumber ? (
        <section className="detail-section">
          <article className="info-panel">
            <h3>Replacement Reference</h3>
            <p>
              Original RGA:{" "}
              {replacementReferenceRga.data ? (
                <Link className="table-link" href={relatedHref(`/?module=rga-detail&rga=${replacementReferenceRga.data.id}`)}>
                  {replacementReferenceRga.data.rga_number}
                </Link>
              ) : (
                replacementRgaNumber
              )}
            </p>
            {replacementReferenceRga.data ? (
              <p>
                Original PO:{" "}
                <Link className="table-link" href={`/?module=orders&order=${replacementReferenceRga.data.sales_order_id}`}>
                  {replacementReferenceRga.data.original_customer_po_number_snapshot || "Original order"}
                </Link>
              </p>
            ) : null}
          </article>
        </section>
      ) : null}

      <section className="detail-section order-address-section">
        <article className="info-panel">
          <div className="panel-title-row"><h3>Ship-to Address</h3>{canEdit ? <Link className="text-action" href={sectionEditHref("ship_to")}>Edit</Link> : null}</div>
          {addressSnapshotLines(order.ship_to_snapshot_json, order.ship_to_display_name_snapshot).map((line, index) => (
            <p className="address-line" key={`${line}-${index}`}>
              {line}
            </p>
          ))}
        </article>
        <article className="info-panel">
          <div className="panel-title-row"><h3>Bill-to Address</h3>{canEdit ? <Link className="text-action" href={sectionEditHref("bill_to")}>Edit</Link> : null}</div>
          {addressSnapshotLines(order.bill_to_snapshot_json, order.customer_name_snapshot).map((line, index) => (
            <p className="address-line" key={`${line}-${index}`}>
              {line}
            </p>
          ))}
        </article>
      </section>

      <section className="detail-section">
        <article className="info-panel">
          <div className="panel-title-row"><h3>{isQuote ? "Quote Notes" : "Order Notes"}</h3>{canEdit ? <Link className="text-action" href={sectionEditHref("notes")}>Edit</Link> : null}</div>
          <p className="long-text">{order.notes || "No internal notes."}</p>
        </article>
      </section>
      </> : null}

      {activeTab === "shipments" ? (
        <section className="detail-section">
          <article className="data-section">
            <div className="section-title">
              <h3>Shipments &amp; Invoices</h3>
              <span className="section-count">{numberFormatter.format(packingLists?.length ?? 0)}</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Shipment</th>
                    <th>Packing List</th>
                    <th>Ship Date</th>
                    <th>Shipment Status</th>
                    <th>Invoices</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(packingLists ?? []).map((packingList) => {
                    const shipment = packingList.freight_shipment_id ? shipmentById.get(packingList.freight_shipment_id) : null;
                    const relatedInvoices = invoicesByPackingList.get(packingList.id) ?? [];
                    const canCreateInvoice = packingList.invoice_required && packingList.invoice_generation_status_snapshot === "not_invoiced" && ["shipped", "invoiced"].includes(packingList.status);
                    return <tr key={packingList.id}>
                      <td>
                        {shipment ? <Link className="table-link" href={relatedHref(`/?module=shipment-detail&shipment=${shipment.id}`)}>{shipment.freight_shipment_number}</Link> : "Not created"}
                      </td>
                      <td>{packingList.packing_list_number}</td>
                      <td>{packingList.ship_date ? dateLabel(packingList.ship_date) : "Not shipped"}</td>
                      <td>{shipment ? <StatusBadge tone={shipment.status === "shipped" || shipment.status === "delivered" ? "good" : "primary"} value={shipment.status} /> : "Not created"}</td>
                      <td>{relatedInvoices.length ? relatedInvoices.map((invoice, index) => <span key={invoice.id}>{index ? ", " : ""}<Link className="table-link" href={relatedHref(`/?module=invoice-document&invoice=${invoice.id}`)}>{invoice.invoice_number}</Link></span>) : "Not invoiced"}</td>
                      <td>{canCreateInvoice ? <Link className="text-action" href={relatedHref(`/?module=invoice-create&packing_list=${packingList.id}`)}>Create Invoice</Link> : null}</td>
                    </tr>;
                  })}
                  {(packingLists ?? []).length === 0 ? <tr><td colSpan={6}>No shipments have been created for this order.</td></tr> : null}
                </tbody>
              </table>
            </div>
          </article>
        </section>
      ) : null}

      {activeTab === "rga" && !isQuote ? (
        <section className="detail-section">
          <article className="data-section">
            <div className="section-title"><h3>RGAs</h3><Link className="primary-action small-action" href={relatedHref(`/?module=create-rga&order=${order.id}`)}>Create RGA</Link></div>
            <div className="table-wrap"><table className="data-table"><thead><tr><th>RGA No.</th><th>Request Date</th><th>Requested Solution</th><th>Status</th></tr></thead><tbody>
              {(rgas ?? []).map((rga) => { const status = rgaOperationalStatus(rga); return <tr key={rga.id}><td><Link className="table-link" href={relatedHref(`/?module=rga-detail&rga=${rga.id}`)}>{rga.rga_number}</Link></td><td>{dateLabel(rga.request_date)}</td><td>{label(rga.requested_resolution_type)}</td><td><StatusBadge tone={status === "Closed" ? "neutral" : status.startsWith("Waiting") ? "warn" : "primary"} value={status} /></td></tr>})}
              {(rgas ?? []).length === 0 ? <tr><td colSpan={4}>No RGAs have been created for this order.</td></tr> : null}
            </tbody></table></div>
          </article>
        </section>
      ) : null}
    </section>
  );
}
