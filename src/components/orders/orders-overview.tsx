import { orderDetailHref } from "@/lib/order-navigation";
import Link from "next/link";
import { EmptyState, ModulePlaceholder, StatusBadge } from "@/components/ui";
import { label, money, numberFormatter } from "@/lib/formatters";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { configuredAddressCountries } from "@/lib/address-region-settings";
import { configuredOrderStatusSettings, ORDER_STATUS_SETTING_KEY } from "@/lib/order-status-settings";
import { summarizeShippingPolicy } from "@/lib/order-shipping-policy";
import type { OrderPartOption, OrderProductOption, OrderShipToOption } from "./order-entry-form";
import type { OrderStatusReasonOption } from "./order-status-fields";
import { EditOrderPage, type OrderEditSection } from "./edit-order-page";
import type { CoverageTerritoryOption } from "./edit-order-sales-coverage";
import { OrderDetailPage } from "./order-detail-page";
import { OrdersOverviewControls } from "./orders-overview-controls";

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
  sales_order_number: string;
  sales_rep_agency_id_snapshot: string | null;
  sales_rep_id_snapshot: string | null;
  ship_to_display_name_snapshot: string;
  ship_to_snapshot_json: Record<string, unknown>;
  shipping_priority: string;
  status: string;
  status_reason: string | null;
  status_reason_setting_id: string | null;
  territory_id_snapshot: string | null;
  total_amount: number;
};

type OrderAddressOption = OrderShipToOption & {
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  email: string | null;
  postalCode: string | null;
  stateProvince: string | null;
};

type SelectOption = {
  id: string;
  name: string;
};

type RepOption = SelectOption & {
  agency_id: string;
  agency_name: string;
};

type OrderEntryData = {
  customer: {
    default_discount_percent: number | null;
  };
  partOptions: OrderPartOption[];
  products: OrderProductOption[];
  reasons: OrderStatusReasonOption[];
};

type ShippingQuantity = {
  backorders: number;
  readyToShip: number;
  required: number;
  shipped: number;
};

const SHIPPING_STATUS_OPTIONS = [
  { code: "pending_shipping", label: "Pending Shipping" },
  { code: "ready_to_ship", label: "Ready to Ship" },
  { code: "backordered", label: "Backordered" },
  { code: "in_progress", label: "In Progress" },
  { code: "partially_shipped", label: "Partially Shipped" },
  { code: "partial_backordered", label: "Partial / Backordered" },
  { code: "fully_shipped", label: "Fully Shipped" },
] as const;

type ShippingStatusCode = (typeof SHIPPING_STATUS_OPTIONS)[number]["code"];

function shippingStatusCode(value: ShippingQuantity, shipmentInProgress = false): ShippingStatusCode {
  const backorders = Number(value?.backorders ?? 0);
  const readyToShip = Number(value?.readyToShip ?? 0);
  const required = Number(value?.required ?? 0);
  const shipped = Number(value?.shipped ?? 0);
  if (shipmentInProgress) return "in_progress";
  if (required > 0 && shipped >= required) return "fully_shipped";
  if (shipped > 0 && backorders > 0) return "partial_backordered";
  if (shipped > 0) return "partially_shipped";
  if (backorders > 0) return "backordered";
  if (readyToShip > 0) return "ready_to_ship";
  return "pending_shipping";
}

function shippingStatus(value: ShippingQuantity, shipmentInProgress = false) {
  const code = shippingStatusCode(value, shipmentInProgress);
  const statusLabel = SHIPPING_STATUS_OPTIONS.find((option) => option.code === code)?.label ?? code;
  if (code === "fully_shipped") return { tone: "good" as const, value: statusLabel };
  if (code === "backordered") return { tone: "danger" as const, value: statusLabel };
  if (code === "ready_to_ship" || code === "in_progress") return { tone: "primary" as const, value: statusLabel };
  return { tone: "warn" as const, value: statusLabel };
}

function orderLifecycleStatus(status: string) {
  if (status === "closed" || status === "shipped" || status === "partial_closed") return { tone: "good" as const, value: status };
  if (status === "hold" || status === "pending" || status === "pending_invoicing") return { tone: "warn" as const, value: status };
  if (status === "cancelled" || status === "void") return { tone: "danger" as const, value: "cancelled" };
  if (status === "deleted") return { tone: "danger" as const, value: status };
  return { tone: "primary" as const, value: status };
}

export async function OrdersOverview({
  convertQuoteToOrderAction,
  error,
  loadOrder,
  loadOrderEntryData,
  loadSalesRepOptions,
  loadTerritoryOptions,
  notice,
  orderAction,
  orderAdvanced,
  orderBackorder,
  orderCustomer,
  orderCustomerName,
  orderDateFrom,
  orderDateTo,
  orderDir,
  orderEditSection,
  orderId,
  orderList,
  createdRgaId,
  orderPage,
  orderPageSize,
  orderQuery,
  orderReady,
  orderRep,
  orderSku,
  orderSort,
  orderShippingStatus,
  orderStatus,
  orderSummary,
  orderTab,
  orderTerritory,
  quoteMode = false,
  returnCustomerId,
  updateSalesOrderAction,
}: {
  convertQuoteToOrderAction: (formData: FormData) => Promise<void>;
  error?: string;
  loadOrder: (orderId: string) => Promise<SalesOrderDetail | null>;
  loadOrderEntryData: (customerId: string) => Promise<OrderEntryData | null>;
  loadSalesRepOptions: () => Promise<RepOption[]>;
  loadTerritoryOptions: () => Promise<CoverageTerritoryOption[]>;
  notice?: string;
  orderAction?: string;
  orderAdvanced?: string;
  orderBackorder?: string;
  orderCustomer?: string;
  orderCustomerName?: string;
  orderDateFrom?: string;
  orderDateTo?: string;
  orderDir?: string;
  orderEditSection?: string;
  orderId?: string;
  orderList?: string;
  createdRgaId?: string;
  orderPage?: string;
  orderPageSize?: string;
  orderQuery?: string;
  orderReady?: string;
  orderRep?: string;
  orderSku?: string;
  orderSort?: string;
  orderShippingStatus?: string;
  orderStatus?: string;
  orderSummary?: string;
  orderTab?: string;
  orderTerritory?: string;
  quoteMode?: boolean;
  returnCustomerId?: string;
  updateSalesOrderAction: (formData: FormData) => Promise<void>;
}) {
  const supabase = createSupabaseAdminClient();
  if (orderId) {
    const order = await loadOrder(orderId);
    if (!order) return <ModulePlaceholder moduleName="Order not found" />;
    if (orderAction === "edit") {
      const editSection: OrderEditSection = ["header", "coverage", "ship_to", "bill_to", "lines", "notes"].includes(orderEditSection ?? "") ? orderEditSection as OrderEditSection : "header";
      const [orderEntryData, locationsResult, salesRepOptions, territoryOptions, addressSettingsResult] = await Promise.all([
        loadOrderEntryData(order.customer_account_id),
        supabase
          .from("customer_location")
          .select(
            "id, location_name, address_line_1, address_line_2, city, state_province, postal_code, country, country_code, receiver_name, phone, email, is_billing_address, is_default_ship_to, is_shipping_address",
          )
          .eq("customer_account_id", order.customer_account_id)
          .eq("status", "active")
          .order("location_name", { ascending: true }),
        loadSalesRepOptions(),
        loadTerritoryOptions(),
        createSupabaseUntypedAdminClient().from("system_setting").select("setting_value").eq("setting_key", "shipping_address_regions").maybeSingle(),
      ]);
      if (locationsResult.error || addressSettingsResult.error) throw new Error(locationsResult.error?.message ?? addressSettingsResult.error?.message ?? "Unable to load address settings.");
      const addressOptions: OrderAddressOption[] = (locationsResult.data ?? []).map((location) => ({
        address: [location.address_line_1, location.address_line_2, location.city, location.state_province, location.postal_code, location.country]
          .filter(Boolean)
          .join(", "),
        addressLine1: location.address_line_1,
        addressLine2: location.address_line_2,
        agencyId: null,
        city: location.city,
        country: location.country,
        countryCode: location.country_code,
        contactName: location.receiver_name,
        email: location.email,
        id: location.id,
        isDefault: location.is_default_ship_to,
        name: location.location_name,
        phone: location.phone,
        postalCode: location.postal_code,
        salesRepId: null,
        stateProvince: location.state_province,
        territoryId: null,
      }));
      return (
        <EditOrderPage
          addressCountries={configuredAddressCountries(addressSettingsResult.data?.setting_value)}
          billingAddressOptions={addressOptions.filter(
            (location) => (locationsResult.data ?? []).find((item) => item.id === location.id)?.is_billing_address,
          )}
          defaultDiscountPercent={Number(orderEntryData?.customer.default_discount_percent ?? 0)}
          editSection={editSection}
          orderList={orderList}
          returnCustomerId={returnCustomerId}
          error={error}
          order={order}
          parts={orderEntryData?.partOptions ?? []}
          products={orderEntryData?.products ?? []}
          reasons={orderEntryData?.reasons ?? []}
          salesRepOptions={salesRepOptions}
          shipToOptions={addressOptions.filter(
            (location) => (locationsResult.data ?? []).find((item) => item.id === location.id)?.is_shipping_address,
          )}
          territoryOptions={territoryOptions}
          updateAction={updateSalesOrderAction}
        />
      );
    }
    return <OrderDetailPage convertQuoteToOrderAction={convertQuoteToOrderAction} createdRgaId={createdRgaId} error={error} notice={notice} order={order} orderList={orderList} orderTab={orderTab} returnCustomerId={returnCustomerId} />;
  }

  const orderStatusSettingsResult = await createSupabaseUntypedAdminClient().from("system_setting").select("setting_value").eq("setting_key", ORDER_STATUS_SETTING_KEY).maybeSingle();
  if (orderStatusSettingsResult.error) throw new Error(orderStatusSettingsResult.error.message);
  const orderStatusOptions = configuredOrderStatusSettings(orderStatusSettingsResult.data?.setting_value).filter((status) => status.isActive);
  const selectedOrderStatus = orderStatus && orderStatusOptions.some((status) => status.code === orderStatus) ? orderStatus : "";
  const selectedShippingStatus = orderShippingStatus && SHIPPING_STATUS_OPTIONS.some((status) => status.code === orderShippingStatus) ? orderShippingStatus as ShippingStatusCode : "";
  const [territoryOptions, salesRepOptions] = await Promise.all([loadTerritoryOptions(), loadSalesRepOptions()]);
  const selectedTerritoryIds = (orderTerritory ?? "").split(",").filter((id) => territoryOptions.some((territory) => territory.id === id));
  const selectedSalesRepIds = (orderRep ?? "").split(",").filter((id) => salesRepOptions.some((rep) => rep.id === id));
  const selectedTerritoryIdSet = new Set(selectedTerritoryIds);
  const selectedSalesRepIdSet = new Set(selectedSalesRepIds);
  const summaryScope = !quoteMode && orderSummary === "last-12-months" ? orderSummary : undefined;
  const summaryOrderExclusions = "(draft,cancelled,void,deleted)";
  const activeOrderStatuses = ["open", "partially_shipped", "pending_invoicing", "partial_closed", "pending", "hold"] as const;
  const today = new Date();
  const twelveMonthsAgo = new Date(today);
  twelveMonthsAgo.setFullYear(today.getFullYear() - 1);
  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(today.getDate() - 30);
  const twelveMonthsAgoDate = twelveMonthsAgo.toISOString().slice(0, 10);
  const thirtyDaysAgoDate = thirtyDaysAgo.toISOString().slice(0, 10);

  let ordersQuery = supabase
    .from("sales_order")
    .select(
      "id, customer_account_id, sales_order_number, customer_po_number, customer_name_snapshot, order_date, created_at, order_source, order_type, status, shipping_readiness_status, credit_hold_status, allow_partial_shipping, sales_rep_id_snapshot, territory_id_snapshot, total_amount",
    );
  ordersQuery = quoteMode ? ordersQuery.eq("order_type", "quote") : ordersQuery.neq("order_type", "quote");
  if (summaryScope) {
    ordersQuery = ordersQuery.gte("order_date", twelveMonthsAgoDate).not("status", "in", summaryOrderExclusions);
    if (orderReady === "true" || orderBackorder === "true") ordersQuery = ordersQuery.in("status", activeOrderStatuses);
  }
  if (selectedOrderStatus !== "deleted") ordersQuery = ordersQuery.neq("status", "deleted");
  if (selectedOrderStatus)
    ordersQuery = ordersQuery.eq(
      "status",
      selectedOrderStatus as "open" | "closed" | "deleted" | "draft" | "cancelled" | "shipped" | "partially_shipped" | "pending_invoicing" | "partial_closed" | "pending" | "hold" | "converted",
    );
  if (orderCustomer) ordersQuery = ordersQuery.eq("customer_account_id", orderCustomer);
  if (orderDateFrom) ordersQuery = ordersQuery.gte("order_date", orderDateFrom);
  if (orderDateTo) ordersQuery = ordersQuery.lte("order_date", orderDateTo);
  const { data, error: ordersError } = await ordersQuery
    .order("order_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(100);
  if (ordersError) throw new Error(ordersError.message);

  const [summaryOrdersResult, shippedPackingListsResult, summaryQuotesResult, orderCountResult, quoteCountResult] = await Promise.all([
    supabase
      .from("sales_order")
      .select("id, customer_account_id, order_type, status, total_amount, allow_partial_shipping")
      .gte("order_date", twelveMonthsAgoDate)
      .neq("order_type", "quote")
      .not("status", "in", summaryOrderExclusions),
    supabase
      .from("packing_list")
      .select("id")
      .eq("status", "shipped")
      .gte("ship_date", thirtyDaysAgoDate),
    supabase
      .from("sales_order")
      .select("id")
      .eq("order_type", "quote")
      .gte("order_date", twelveMonthsAgoDate)
      .neq("status", "deleted"),
    orderCustomer ? null : supabase.from("sales_order").select("id", { count: "exact", head: true }).neq("order_type", "quote").neq("status", "deleted"),
    orderCustomer ? null : supabase.from("sales_order").select("id", { count: "exact", head: true }).eq("order_type", "quote").neq("status", "deleted"),
  ]);
  if (summaryOrdersResult.error || shippedPackingListsResult.error || summaryQuotesResult.error) {
    throw new Error(summaryOrdersResult.error?.message ?? shippedPackingListsResult.error?.message ?? summaryQuotesResult.error?.message ?? "Unable to load order dashboard totals.");
  }
  if (orderCountResult?.error || quoteCountResult?.error) throw new Error(orderCountResult?.error?.message ?? quoteCountResult?.error?.message);
  const summaryOrders = summaryOrdersResult.data ?? [];
  const summaryOrderIds = summaryOrders.map((order) => order.id);
  const summaryLinesResult = summaryOrderIds.length
    ? await supabase
        .from("sales_order_line")
        .select("sales_order_id, product_id, quantity_ordered, quantity_shipped, quantity_cancelled, quantity_cleared")
        .in("sales_order_id", summaryOrderIds)
    : { data: [], error: null };
  if (summaryLinesResult.error) throw new Error(summaryLinesResult.error.message);
  const summaryProductIds = [...new Set((summaryLinesResult.data ?? []).map((line) => line.product_id))];
  const summaryInventoryResult = summaryProductIds.length
    ? await supabase.from("inventory_sku_summary").select("product_id, sellable_quantity").in("product_id", summaryProductIds)
    : { data: [], error: null };
  if (summaryInventoryResult.error) throw new Error(summaryInventoryResult.error.message);
  const summaryInventoryByProduct = new Map((summaryInventoryResult.data ?? []).map((row) => [row.product_id, Number(row.sellable_quantity ?? 0)]));

  const summaryCustomerIds = [...new Set(summaryOrders.map((order) => order.customer_account_id))];
  const summaryCustomersResult = summaryCustomerIds.length
    ? await supabase.from("customer_account").select("id, account_type_id").in("id", summaryCustomerIds)
    : { data: [], error: null };
  const accountTypesResult = await supabase.from("customer_account_type").select("id, name");
  if (summaryCustomersResult.error || accountTypesResult.error) {
    throw new Error(summaryCustomersResult.error?.message ?? accountTypesResult.error?.message ?? "Unable to load account types for order totals.");
  }
  const accountTypeNameById = new Map((accountTypesResult.data ?? []).map((type) => [type.id, type.name]));
  const accountTypeByCustomerId = new Map((summaryCustomersResult.data ?? []).map((customer) => [customer.id, accountTypeNameById.get(customer.account_type_id) ?? ""]));
  const isActiveOrder = (status: string) => activeOrderStatuses.some((activeStatus) => activeStatus === status);
  const summaryShipping = new Map<string, { backordered: number; ready: number }>();
  for (const order of summaryOrders) {
    const lines = (summaryLinesResult.data ?? []).filter((line) => line.sales_order_id === order.id);
    const shippingPolicy = summarizeShippingPolicy(
      lines.map((line, index) => ({
        id: `${order.id}-${line.product_id}-${index}`,
        productId: line.product_id,
        quantityCancelled: line.quantity_cancelled,
        quantityCleared: line.quantity_cleared,
        quantityOrdered: line.quantity_ordered,
        quantityShipped: line.quantity_shipped,
      })),
      summaryInventoryByProduct,
      order.allow_partial_shipping,
    );
    summaryShipping.set(order.id, {
      backordered: shippingPolicy.backorderedQuantity,
      ready: shippingPolicy.readyQuantity,
    });
  }
  const lastTwelveMonthOrderTotal = summaryOrders.reduce((total, order) => total + Number(order.total_amount ?? 0), 0);
  const stockingDealerOrderTotal = summaryOrders
    .filter((order) => accountTypeByCustomerId.get(order.customer_account_id) === "Stocking Dealer")
    .reduce((total, order) => total + Number(order.total_amount ?? 0), 0);
  const nonStockingDealerOrderTotal = lastTwelveMonthOrderTotal - stockingDealerOrderTotal;
  const readyToShipOrderTotal = summaryOrders.filter((order) => isActiveOrder(order.status) && (summaryShipping.get(order.id)?.ready ?? 0) > 0).length;
  const backorderedOrderTotal = summaryOrders.filter((order) => isActiveOrder(order.status) && (summaryShipping.get(order.id)?.backordered ?? 0) > 0).length;
  const shippedPackingListIds = (shippedPackingListsResult.data ?? []).map((packingList) => packingList.id);
  const shippedLinesResult = shippedPackingListIds.length
    ? await supabase.from("packing_list_line").select("line_total, quantity_shipped, unit_price_snapshot").in("packing_list_id", shippedPackingListIds)
    : { data: [], error: null };
  if (shippedLinesResult.error) throw new Error(shippedLinesResult.error.message);
  const shippedLastThirtyDaysAmount = (shippedLinesResult.data ?? []).reduce(
    (total, line) => total + Number(line.line_total ?? Number(line.quantity_shipped ?? 0) * Number(line.unit_price_snapshot ?? 0)),
    0,
  );
  const lastTwelveMonthQuoteCount = (summaryQuotesResult.data ?? []).length;

  const backToCustomerId = orderCustomer ?? null;
  const orderIds = (data ?? []).map((order) => order.id);
  const orderLinesResult = orderIds.length
    ? await supabase
        .from("sales_order_line")
        .select("sales_order_id, product_id, product_sku_snapshot, quantity_ordered, quantity_shipped, quantity_cancelled, quantity_cleared")
        .in("sales_order_id", orderIds)
    : { data: [], error: null };
  if (orderLinesResult.error) throw new Error(orderLinesResult.error.message);

  const { data: orderPackingLists, error: orderPackingListsError } = orderIds.length
    ? await supabase.from("packing_list").select("sales_order_id, freight_shipment_id").in("sales_order_id", orderIds).not("freight_shipment_id", "is", null)
    : { data: [], error: null };
  if (orderPackingListsError) throw new Error(orderPackingListsError.message);
  const shipmentIds = [...new Set((orderPackingLists ?? []).map((packingList) => packingList.freight_shipment_id).filter(Boolean))];
  const { data: pendingShipments, error: pendingShipmentsError } = shipmentIds.length
    ? await supabase.from("freight_shipment").select("id").in("id", shipmentIds).in("status", ["pending", "in_progress"])
    : { data: [], error: null };
  if (pendingShipmentsError) throw new Error(pendingShipmentsError.message);
  const pendingShipmentIds = new Set((pendingShipments ?? []).map((shipment) => shipment.id));
  const shippingInProgressOrderIds = new Set(
    (orderPackingLists ?? [])
      .filter((packingList) => packingList.freight_shipment_id && pendingShipmentIds.has(packingList.freight_shipment_id))
      .map((packingList) => packingList.sales_order_id),
  );

  const orderProductIds = [...new Set((orderLinesResult.data ?? []).map((line) => line.product_id))];
  const inventoryResult = orderProductIds.length
    ? await supabase.from("inventory_sku_summary").select("product_id, sellable_quantity").in("product_id", orderProductIds)
    : { data: [], error: null };
  if (inventoryResult.error) throw new Error(inventoryResult.error.message);
  const inventoryByProduct = new Map((inventoryResult.data ?? []).map((item) => [item.product_id, item]));
  const orderShipping = new Map<string, { backorders: number; ordered: number; readyToShip: number; required: number; shipped: number }>();
  for (const orderId of orderIds) {
    const order = (data ?? []).find((item) => item.id === orderId);
    const lines = (orderLinesResult.data ?? []).filter((line) => line.sales_order_id === orderId);
    const ordered = lines.reduce((sum, line) => sum + Number(line.quantity_ordered ?? 0), 0);
    const required = lines.reduce(
      (sum, line) => sum + Math.max(0, Number(line.quantity_ordered ?? 0) - Number(line.quantity_cancelled ?? 0) - Number(line.quantity_cleared ?? 0)),
      0,
    );
    const shipped = lines.reduce((sum, line) => sum + Number(line.quantity_shipped ?? 0), 0);
    const shippingPolicy = summarizeShippingPolicy(
      lines.map((line, index) => ({
        id: `${orderId}-${line.product_id}-${index}`,
        productId: line.product_id,
        quantityCancelled: line.quantity_cancelled,
        quantityCleared: line.quantity_cleared,
        quantityOrdered: line.quantity_ordered,
        quantityShipped: line.quantity_shipped,
      })),
      new Map(
        [...inventoryByProduct].map(([productId, inventory]) => [
          productId,
          Number(inventory.sellable_quantity ?? 0),
        ]),
      ),
      order?.allow_partial_shipping ?? true,
    );
    const backorders = shippingPolicy.backorderedQuantity;
    const readyToShip = shippingPolicy.readyQuantity;
    orderShipping.set(orderId, { backorders, ordered, readyToShip, required, shipped });
  }
  const quickSearch = (orderCustomerName ?? "").trim().toLowerCase();
  const orderSearch = (orderSku ?? "").trim().toLowerCase();
  const quickQuery = (orderQuery ?? "").trim().toLowerCase();
  const allOrders = (data ?? []).filter((order) => {
    const matchesQuoteMode = quoteMode ? order.order_type === "quote" : order.order_type !== "quote";
    const matchesReady = orderReady !== "true" || (orderShipping.get(order.id)?.readyToShip ?? 0) > 0;
    const matchesBackorder = orderBackorder !== "true" || (orderShipping.get(order.id)?.backorders ?? 0) > 0;
    const matchesCustomer = !quickSearch || order.customer_name_snapshot.toLowerCase().includes(quickSearch);
    const matchesSku =
      !orderSearch ||
      (orderLinesResult.data ?? []).some(
        (line) => line.sales_order_id === order.id && String(line.product_sku_snapshot ?? "").toLowerCase().includes(orderSearch),
      );
    const matchesQuick =
      !quickQuery ||
      [order.sales_order_number, order.customer_po_number, order.customer_name_snapshot].some((value) =>
        String(value ?? "").toLowerCase().includes(quickQuery),
      ) ||
      (orderLinesResult.data ?? []).some(
        (line) => line.sales_order_id === order.id && String(line.product_sku_snapshot ?? "").toLowerCase().includes(quickQuery),
      );
    const matchesTerritory = selectedTerritoryIdSet.size === 0 || selectedTerritoryIdSet.has(String(order.territory_id_snapshot ?? ""));
    const matchesRep = selectedSalesRepIdSet.size === 0 || selectedSalesRepIdSet.has(String(order.sales_rep_id_snapshot ?? ""));
    const shipping = orderShipping.get(order.id) ?? { backorders: 0, ordered: 0, readyToShip: 0, required: 0, shipped: 0 };
    const matchesShippingStatus = !selectedShippingStatus || shippingStatusCode(shipping, shippingInProgressOrderIds.has(order.id)) === selectedShippingStatus;
    return matchesQuoteMode && matchesReady && matchesBackorder && matchesCustomer && matchesSku && matchesQuick && matchesTerritory && matchesRep && matchesShippingStatus;
  });
  const activeSort = orderSort === "ready_to_ship" || orderSort === "priority" ? orderSort : "order_date";
  const activeDirection = orderDir === "asc" ? "asc" : "desc";
  const sortedOrders = [...allOrders].sort((left, right) => {
    if (activeSort === "order_date") {
      const comparison = left.order_date.localeCompare(right.order_date) || left.created_at.localeCompare(right.created_at);
      return activeDirection === "asc" ? comparison : -comparison;
    }
    if (activeSort === "ready_to_ship") {
      const comparison = (orderShipping.get(left.id)?.readyToShip ?? 0) - (orderShipping.get(right.id)?.readyToShip ?? 0);
      if (comparison !== 0) return activeDirection === "asc" ? comparison : -comparison;
      return left.order_date.localeCompare(right.order_date);
    }
    const leftReady = (orderShipping.get(left.id)?.readyToShip ?? 0) > 0 ? 1 : 0;
    const rightReady = (orderShipping.get(right.id)?.readyToShip ?? 0) > 0 ? 1 : 0;
    if (leftReady !== rightReady) return rightReady - leftReady;
    return left.order_date.localeCompare(right.order_date);
  });
  const pageSize = [10, 20, 30].includes(Number(orderPageSize)) ? Number(orderPageSize) : 10;
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / pageSize));
  const currentPage = Math.min(totalPages, Math.max(1, Number(orderPage ?? 1) || 1));
  const pageOrders = sortedOrders.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const openOrderTotal = allOrders.reduce((sum, order) => sum + Number(order.total_amount ?? 0), 0);
  const readyOrderCount = allOrders.filter((order) => (orderShipping.get(order.id)?.readyToShip ?? 0) > 0).length;
  const listedOrderDates = allOrders.map((order) => order.order_date).sort();
  const datePeriodStart = orderDateFrom || listedOrderDates[0] || "";
  const datePeriodEnd = orderDateTo || listedOrderDates.at(-1) || "";
  const datePeriodLabel = datePeriodStart && datePeriodEnd
    ? datePeriodStart === datePeriodEnd ? datePeriodStart : `${datePeriodStart} to ${datePeriodEnd}`
    : datePeriodStart ? `From ${datePeriodStart}`
    : datePeriodEnd ? `Through ${datePeriodEnd}`
    : "No dates";
  const tableColumnCount = (quoteMode ? 8 : 9) + (!orderCustomer ? 1 : 0);
  const persistentViewParams = {
    order_customer: orderCustomer,
    order_summary: summaryScope,
    order_ready: orderReady === "true" ? orderReady : undefined,
    order_backorder: orderBackorder === "true" ? orderBackorder : undefined,
    order_sort: activeSort,
    order_dir: activeDirection,
  };
  const orderFilterParams = [
    selectedOrderStatus ? `order_status=${encodeURIComponent(selectedOrderStatus)}` : "",
    selectedShippingStatus ? `order_shipping_status=${encodeURIComponent(selectedShippingStatus)}` : "",
    orderCustomer ? `order_customer=${encodeURIComponent(orderCustomer)}` : "",
    orderReady === "true" ? "order_ready=true" : "",
    orderBackorder === "true" ? "order_backorder=true" : "",
    summaryScope ? `order_summary=${summaryScope}` : "",
    orderAdvanced === "true" ? "order_advanced=true" : "",
    orderPageSize ? `order_page_size=${pageSize}` : "",
    orderQuery ? `order_q=${encodeURIComponent(orderQuery)}` : "",
    orderCustomerName ? `order_customer_name=${encodeURIComponent(orderCustomerName)}` : "",
    orderDateFrom ? `order_date_from=${encodeURIComponent(orderDateFrom)}` : "",
    orderDateTo ? `order_date_to=${encodeURIComponent(orderDateTo)}` : "",
    orderSku ? `order_sku=${encodeURIComponent(orderSku)}` : "",
    selectedTerritoryIds.length ? `order_territory=${encodeURIComponent(selectedTerritoryIds.join(","))}` : "",
    selectedSalesRepIds.length ? `order_rep=${encodeURIComponent(selectedSalesRepIds.join(","))}` : "",
  ]
    .filter(Boolean)
    .join("&");
  const moduleKey = quoteMode ? "quotes" : "orders";
  const pageHref = (page: number) =>
    `/?module=${moduleKey}${orderFilterParams ? `&${orderFilterParams}` : ""}&order_page=${page}&order_sort=${activeSort}&order_dir=${activeDirection}`;
  const sortHref = (sort: "order_date" | "ready_to_ship") => {
    const nextDirection = activeSort === sort && activeDirection === "asc" ? "desc" : "asc";
    return `/?module=${moduleKey}${orderFilterParams ? `&${orderFilterParams}` : ""}&order_page=1&order_sort=${sort}&order_dir=${nextDirection}`;
  };
  const advancedParams = new URLSearchParams(orderFilterParams);
  advancedParams.set("module", moduleKey);
  advancedParams.set("order_sort", activeSort);
  advancedParams.set("order_dir", activeDirection);
  if (orderAdvanced === "true") advancedParams.delete("order_advanced");
  else advancedParams.set("order_advanced", "true");
  const summaryHref = "/?module=orders&order_summary=last-12-months";
  const recentQuotesHref = `/?module=quotes&order_date_from=${twelveMonthsAgoDate}&order_sort=order_date&order_dir=desc`;
  const listTitle = quoteMode ? "Quotes" : orderBackorder === "true" ? "Backordered Orders"
    : orderReady === "true" ? "Ready to Ship Orders" : summaryScope ? "Orders in the Last 12 Months"
      : selectedOrderStatus === "open" ? "Open Orders" : "Orders";
  const emptyMessage = orderBackorder === "true" ? "No backordered orders match this view."
    : orderReady === "true" ? "No orders are ready to ship in this view."
      : quoteMode ? "No quotes match this view." : "No orders match this view.";

  return (
    <section className={`dashboard-panel${orderCustomer ? "" : " orders-dashboard-panel"}`}>
      {!orderCustomer ? (
        <section aria-label="Order dashboard summary" className="orders-summary-tabs">
          <Link aria-current={summaryScope && orderReady !== "true" && orderBackorder !== "true" ? "page" : undefined} href={summaryHref}>
            <span>Total Order Amount — Last 12 Months</span>
            <strong>{money(lastTwelveMonthOrderTotal)}</strong>
            <small>Stocking Dealer: {money(stockingDealerOrderTotal)}</small>
            <small>Non-Stocking Dealer: {money(nonStockingDealerOrderTotal)}</small>
          </Link>
          <Link aria-current={summaryScope && orderReady === "true" ? "page" : undefined} href={`${summaryHref}&order_ready=true`}>
            <span>Ready-to-Ship Orders</span>
            <strong>{numberFormatter.format(readyToShipOrderTotal)}</strong>
            <small>View ready orders</small>
          </Link>
          <Link aria-current={summaryScope && orderBackorder === "true" ? "page" : undefined} href={`${summaryHref}&order_backorder=true`}>
            <span>Backorders</span>
            <strong>{numberFormatter.format(backorderedOrderTotal)}</strong>
            <small>View backordered orders</small>
          </Link>
          <Link href={`/?module=shipping&shipping_tab=shipped&shipping_shipped_from=${thirtyDaysAgoDate}`}>
            <span>Shipped in Last 30 Days</span>
            <strong>{money(shippedLastThirtyDaysAmount)}</strong>
            <small>{numberFormatter.format(shippedPackingListIds.length)} shipments</small>
          </Link>
          <Link aria-current={quoteMode && orderDateFrom === twelveMonthsAgoDate && !orderDateTo ? "page" : undefined} href={recentQuotesHref}>
            <span>Quotes — Last 12 Months</span>
            <strong>{numberFormatter.format(lastTwelveMonthQuoteCount)}</strong>
            <small>View recent quotes</small>
          </Link>
        </section>
      ) : null}
      {!orderCustomer ? (
        <nav aria-label="Order and quote lists" className="dashboard-tabs orders-list-tabs">
          <Link aria-current={!quoteMode ? "page" : undefined} href="/?module=orders">Orders ({numberFormatter.format(orderCountResult?.count ?? 0)})</Link>
          <Link aria-current={quoteMode ? "page" : undefined} href="/?module=quotes">Quotes ({numberFormatter.format(quoteCountResult?.count ?? 0)})</Link>
        </nav>
      ) : null}
      {backToCustomerId || summaryScope || orderDateFrom || orderDateTo || orderBackorder === "true" || orderReady === "true" || selectedOrderStatus === "open" ? <section className="list-header-panel list-header-panel--compact orders-list-header">
        <div>
          {backToCustomerId ? (
            <Link className="context-parent-link" href={`/?customer=${backToCustomerId}`}>
              Back to Dashboard
            </Link>
          ) : null}
          {backToCustomerId ? (
            <span className="orders-context-customer">{data?.[0]?.customer_name_snapshot}</span>
          ) : null}
          <h2>{listTitle}</h2>
          {summaryScope || orderDateFrom || orderDateTo ? (
            <p className="fieldset-note">{summaryScope ? `From ${twelveMonthsAgoDate}` : datePeriodLabel}</p>
          ) : null}
        </div>
      </section> : null}
      {notice ? <p className="form-alert form-alert--success">{notice}</p> : null}
      <OrdersOverviewControls
        advanced={orderAdvanced === "true"}
        advancedHref={`/?${advancedParams.toString()}`}
        moduleKey={moduleKey}
        pageSize={pageSize}
        viewParams={persistentViewParams}
        salesRepOptions={[...salesRepOptions]
          .sort((left, right) => left.agency_name.localeCompare(right.agency_name) || left.name.localeCompare(right.name))
          .map((rep) => ({ group: rep.agency_name, id: rep.id, name: rep.name }))}
        shippingStatusOptions={SHIPPING_STATUS_OPTIONS}
        statusOptions={orderStatusOptions.map(({ code, label: statusLabel }) => ({ code, label: statusLabel }))}
        territoryOptions={territoryOptions.map((territory) => ({ id: territory.id, name: territory.name }))}
        values={{
          q: orderQuery ?? "",
          dateFrom: orderDateFrom ?? "",
          dateTo: orderDateTo ?? "",
          customer: orderCustomerName ?? "",
          sku: orderSku ?? "",
          territory: selectedTerritoryIds.join(","),
          rep: selectedSalesRepIds.join(","),
          shippingStatus: selectedShippingStatus,
          status: selectedOrderStatus ?? "",
        }}
      />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{quoteMode ? "Quote Number" : "Sales Order"}</th>
              <th>Customer PO</th>
              {!orderCustomer ? <th>Customer</th> : null}
              <th>Amount</th>
              <th>
                <Link className="table-link" href={sortHref("order_date")}>
                  {quoteMode ? "Quote Date" : "Order Date"} {activeSort === "order_date" ? (activeDirection === "asc" ? "↑" : "↓") : "↕"}
                </Link>
              </th>
              {quoteMode ? <th>Source</th> : null}
              {quoteMode ? <th>Type</th> : null}
              <th>{quoteMode ? "Items" : "Ordered"}</th>
              {!quoteMode ? <th>Shipped</th> : null}
              {!quoteMode ? (
                <th>
                  <Link className="table-link" href={sortHref("ready_to_ship")}>
                    Ready to Ship {activeSort === "ready_to_ship" ? (activeDirection === "asc" ? "↑" : "↓") : "↕"}
                  </Link>
                </th>
              ) : null}
              {!quoteMode ? <th scope="col">Shipping Status <small className="orders-column-help">Fulfillment progress</small></th> : null}
              <th scope="col">Lifecycle Status <small className="orders-column-help">{quoteMode ? "Quote workflow stage" : "Order workflow stage"}</small></th>
            </tr>
          </thead>
          <tbody>
            {pageOrders.map((order) => (
              <tr key={order.id}>
                <td>
                  <Link className="table-link" href={orderDetailHref(order.id, pageHref(currentPage).slice(2))}>
                    {order.sales_order_number}
                  </Link>
                </td>
                <td>{order.customer_po_number}</td>
                {!orderCustomer ? <td>{order.customer_name_snapshot}</td> : null}
                <td>{money(Number(order.total_amount ?? 0))}</td>
                <td>{order.order_date}</td>
                {quoteMode ? <td>{label(order.order_source)}</td> : null}
                {quoteMode ? <td>{label(order.order_type)}</td> : null}
                <td>{numberFormatter.format(orderShipping.get(order.id)?.ordered ?? 0)}</td>
                {!quoteMode ? <td>{numberFormatter.format(orderShipping.get(order.id)?.shipped ?? 0)}</td> : null}
                {!quoteMode ? <td>{numberFormatter.format(orderShipping.get(order.id)?.readyToShip ?? 0)}</td> : null}
                {!quoteMode ? (
                  <td>
                    <StatusBadge
                      {...shippingStatus(
                        {
                          backorders: orderShipping.get(order.id)?.backorders ?? 0,
                          readyToShip: orderShipping.get(order.id)?.readyToShip ?? 0,
                          required: orderShipping.get(order.id)?.required ?? 0,
                          shipped: orderShipping.get(order.id)?.shipped ?? 0,
                        },
                        shippingInProgressOrderIds.has(order.id),
                      )}
                    />
                  </td>
                ) : null}
                <td>
                  <StatusBadge {...orderLifecycleStatus(order.status)} />
                </td>
              </tr>
            ))}
            {allOrders.length === 0 ? (
              <tr>
                <td colSpan={tableColumnCount}>
                  <EmptyState text={emptyMessage} />
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {totalPages > 1 ? (
        <nav className="pagination" aria-label={quoteMode ? "Quote pages" : "Order pages"}>
          <Link className="secondary-action" href={pageHref(1)}>
            First
          </Link>
          <Link className="secondary-action" href={pageHref(Math.max(1, currentPage - 1))}>
            Previous
          </Link>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
            <Link
              aria-current={page === currentPage ? "page" : undefined}
              className={page === currentPage ? "pagination-link pagination-link--active" : "pagination-link"}
              href={pageHref(page)}
              key={page}
            >
              {page}
            </Link>
          ))}
          <Link className="secondary-action" href={pageHref(Math.min(totalPages, currentPage + 1))}>
            Next
          </Link>
          <Link className="secondary-action" href={pageHref(totalPages)}>
            Last
          </Link>
        </nav>
      ) : null}
      <p className="open-order-summary">
        {quoteMode ? "Matching quotes" : "Matching orders"}: <strong>{numberFormatter.format(allOrders.length)}</strong> | Total amount:{" "}
        <strong>{money(openOrderTotal)}</strong>
        {quoteMode ? null : (
          <>
            {" "}
            | Ready to ship orders: <strong>{numberFormatter.format(readyOrderCount)}</strong>
            {" "}
            | Date period: <strong>{datePeriodLabel}</strong>
          </>
        )}
      </p>
    </section>
  );
}
