import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/supabase";

type Supabase = ReturnType<typeof createSupabaseAdminClient>;
type SalesOrder = Database["public"]["Tables"]["sales_order"]["Row"];

const shippedStatuses: SalesOrder["status"][] = ["partially_shipped", "shipped", "pending_invoicing", "partial_closed", "closed"];
const shippedTypes: SalesOrder["order_type"][] = ["regular", "display", "rga_replacement", "catalog_marketing"];
const batchSize = 500;

export const shippedSearchFields = {
  query: "shipping_shipped_q",
  sku: "shipping_shipped_sku",
  customer: "shipping_shipped_customer",
  po: "shipping_shipped_po",
  from: "shipping_shipped_date_from",
  to: "shipping_shipped_date_to",
} as const;

export type ShippedOrderFilters = Partial<Record<keyof typeof shippedSearchFields, string>>;

export async function countShippedOrders(supabase: Supabase, cutoff?: string) {
  const query = supabase.from("sales_order")
    .select(cutoff ? "id, packing_list!packing_list_sales_order_id_fkey!inner()" : "id", { count: "exact", head: true });
  const { count, error } = await (cutoff
    ? query.eq("packing_list.status", "shipped").gte("packing_list.ship_date", cutoff)
    : query.in("status", shippedStatuses).in("order_type", shippedTypes));
  if (error) throw new Error(error.message);
  return count ?? 0;
}

async function findOrdersByShippedSku(supabase: Supabase, sku: string) {
  const pattern = sku.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const orderIds = new Set<string>();
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await supabase.from("packing_list_line")
      .select("packing_list!inner(sales_order_id)")
      .filter("product_sku_snapshot", "imatch", pattern)
      .in("packing_list.status", ["shipped", "invoiced"])
      .order("id")
      .range(offset, offset + batchSize - 1);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    for (const line of batch) orderIds.add(line.packing_list.sales_order_id);
    if (batch.length < batchSize) return orderIds;
  }
}

export async function getShippedOrderPage(supabase: Supabase, {
  cutoff,
  filters = {},
  oldestFirst,
  requestedPage,
  pageSize,
}: {
  cutoff?: string;
  filters?: ShippedOrderFilters;
  oldestFirst: boolean;
  requestedPage: number;
  pageSize: number;
}) {
  const quick = filters.query?.toLowerCase();
  const customer = filters.customer?.toLowerCase();
  const po = filters.po?.toLowerCase();
  const skuOrderIds = filters.sku ? await findOrdersByShippedSku(supabase, filters.sku) : null;
  const matches: { id: string; orderNumber: string; shipDate: string | null }[] = [];
  let earliestShipDate: string | null = null;
  let latestShipDate: string | null = null;
  for (let offset = 0; ; offset += batchSize) {
    // Ask PostgREST for just the latest dated packing list of each matching order.
    const query = supabase.from("sales_order")
      .select(cutoff
        ? "id, sales_order_number, customer_name_snapshot, customer_po_number, packing_list!packing_list_sales_order_id_fkey!inner(ship_date)"
        : "id, sales_order_number, customer_name_snapshot, customer_po_number, packing_list!packing_list_sales_order_id_fkey(ship_date)")
      .order("id")
      .range(offset, offset + batchSize - 1)
      .order("ship_date", { referencedTable: "packing_list", ascending: false })
      .limit(1, { referencedTable: "packing_list" });
    if (cutoff) query.eq("packing_list.status", "shipped").gte("packing_list.ship_date", cutoff);
    else query.in("status", shippedStatuses).in("order_type", shippedTypes).not("packing_list.ship_date", "is", null);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    for (const order of batch) {
      if (skuOrderIds && !skuOrderIds.has(order.id)) continue;
      const shipDate = order.packing_list[0]?.ship_date ?? null;
      const customerName = order.customer_name_snapshot?.toLowerCase() ?? "";
      const customerPo = order.customer_po_number?.toLowerCase() ?? "";
      if (quick && !customerName.includes(quick) && !customerPo.includes(quick)) continue;
      if (customer && !customerName.includes(customer)) continue;
      if (po && !customerPo.includes(po)) continue;
      if (filters.from && (!shipDate || shipDate < filters.from)) continue;
      if (filters.to && (!shipDate || shipDate > filters.to)) continue;
      matches.push({ id: order.id, orderNumber: order.sales_order_number, shipDate });
      if (shipDate) {
        if (!earliestShipDate || shipDate < earliestShipDate) earliestShipDate = shipDate;
        if (!latestShipDate || shipDate > latestShipDate) latestShipDate = shipDate;
      }
    }
    if (batch.length < batchSize) break;
  }

  matches.sort((left, right) => {
    if (!left.shipDate && right.shipDate) return 1;
    if (left.shipDate && !right.shipDate) return -1;
    const byDate = (left.shipDate ?? "").localeCompare(right.shipDate ?? "");
    return (oldestFirst ? byDate : -byDate)
      || left.orderNumber.localeCompare(right.orderNumber)
      || left.id.localeCompare(right.id);
  });

  const total = matches.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  const pageMatches = matches.slice(start, start + pageSize);
  const { data: details, error: detailsError } = pageMatches.length
    ? await supabase.from("sales_order")
        .select("id, sales_order_number, customer_name_snapshot, customer_po_number, order_type, ship_to_display_name_snapshot, status")
        .in("id", pageMatches.map((order) => order.id))
    : { data: [], error: null };
  if (detailsError) throw new Error(detailsError.message);

  const detailsById = new Map((details ?? []).map((order) => [order.id, order]));
  const orders = pageMatches.flatMap(({ id, shipDate }) => {
    const order = detailsById.get(id);
    return order ? [{ ...order, shipDate }] : [];
  });
  return { orders, page, start, total, totalPages, earliestShipDate, latestShipDate };
}
