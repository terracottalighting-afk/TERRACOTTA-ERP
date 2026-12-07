import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { isDemolishedZone, isQuarantineZone } from "@/lib/inventory-quantity";

export type WarehouseReservationSummary = {
  productId: string;
  warehouseId: string;
  pickableSets: number;
  eligibleSets: number;
  legacyReduction: number;
  reserved: number;
  available: number;
};

export type OrderReservationEvent = {
  id: string;
  lineId: string;
  warehouseName: string;
  actorName: string;
  action: "release" | "resume";
  quantity: number;
  reason: string | null;
  reservedAfter: number;
  awaitingAfter: number;
  recordedAt: string;
};

export async function getOrderReservationHistory(orderId: string) {
  const db = createSupabaseUntypedAdminClient();
  const events: OrderReservationEvent[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db.from("order_line_reservation_history")
      .select("id,line_id,warehouse_name,actor_name,action,quantity_sets,reason,reserved_after,awaiting_after,recorded_at")
      .eq("order_id", orderId).order("recorded_at", { ascending: false }).order("id", { ascending: false })
      .range(start, start + 999);
    if (error?.code === "PGRST205" || error?.code === "42P01") return null;
    if (error) throw new Error(error.message);
    for (const event of data ?? []) events.push({
      id: event.id, lineId: event.line_id, warehouseName: event.warehouse_name, actorName: event.actor_name,
      action: event.action, quantity: Number(event.quantity_sets), reason: event.reason,
      reservedAfter: Number(event.reserved_after), awaitingAfter: Number(event.awaiting_after), recordedAt: event.recorded_at,
    });
    if ((data ?? []).length < 1000) return events;
  }
}

export async function getOrderWarehouseAvailability(productIds: string[], warehouseIds: string[]) {
  const available = new Map<string, number>();
  if (!productIds.length || !warehouseIds.length) return available;
  const db = createSupabaseUntypedAdminClient();
  for (let start = 0; start < productIds.length; start += 80) {
    const { data, error } = await db.from("warehouse_sku_reservation_summary")
      .select("product_id,warehouse_id,available_sets")
      .in("product_id", productIds.slice(start, start + 80)).in("warehouse_id", warehouseIds);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) available.set(`${row.warehouse_id}:${row.product_id}`, Number(row.available_sets));
  }
  return available;
}

export type OrderPickLocation = {
  id: string;
  warehouse: string;
  zone: string | null;
  aisle: string | null;
  section: string;
  box: string | null;
  condition: string;
  onHand: number;
};

export async function getOrderPickLocations(productIds: string[], warehouseIds: string[]) {
  const locations = new Map<string, OrderPickLocation[]>();
  if (!productIds.length || !warehouseIds.length) return locations;
  const db = createSupabaseUntypedAdminClient();

  // Match the location, condition and box rules used to validate warehouse picks.
  // This list describes physical stock. The warehouse reservation summary supplies Available.
  for (let offset = 0; offset < productIds.length; offset += 80) {
    for (let start = 0; ; start += 1000) {
      const { data, error } = await db.from("inventory_balance")
        .select(`id,product_id,warehouse_id,product_packing_box_id,quantity_on_hand,inventory_condition,
          product!inner(no_box_needed), warehouse!inner(name),
          box:product_packing_box(product_id,box_sequence,box_label,is_active,is_required_for_sale),
          location:warehouse_location!inner(warehouse_id,location_code,location_name,
            zone:warehouse_zone(zone_code), aisle:warehouse_aisle(aisle_code,zone:warehouse_zone(zone_code)))`)
        .in("product_id", productIds.slice(offset, offset + 80)).in("warehouse_id", warehouseIds)
        .eq("inventory_condition", "regular").gt("quantity_on_hand", 0)
        .eq("warehouse.is_active", true).eq("location.is_active", true).eq("location.is_pickable", true)
        .eq("location.is_receiving_location", false).eq("location.is_hold_location", false).eq("location.is_damaged_location", false)
        .order("id").range(start, start + 999)
        .overrideTypes<{
          id: string; product_id: string; warehouse_id: string; product_packing_box_id: string | null;
          inventory_condition: string; quantity_on_hand: number | string;
          product: { no_box_needed: boolean }; warehouse: { name: string };
          box: { product_id: string; box_sequence: number; box_label: string | null; is_active: boolean; is_required_for_sale: boolean } | null;
          location: { warehouse_id: string; location_code: string; location_name: string | null;
            zone: { zone_code: string } | null; aisle: { aisle_code: string; zone: { zone_code: string } | null } | null };
        }[], { merge: false }>();
      if (error) throw new Error(error.message);
      for (const row of data ?? []) {
        const { box, location } = row;
        const zone = location.aisle?.zone?.zone_code ?? location.zone?.zone_code ?? null;
        if (location.warehouse_id !== row.warehouse_id || isDemolishedZone(zone) || isQuarantineZone(zone)) continue;
        if (row.product.no_box_needed ? row.product_packing_box_id !== null
          : !box?.is_active || !box.is_required_for_sale || box.product_id !== row.product_id) continue;

        const key = `${row.warehouse_id}:${row.product_id}`;
        const balances = locations.get(key) ?? [];
        balances.push({
          id: row.id, warehouse: row.warehouse.name, zone, aisle: location.aisle?.aisle_code ?? null,
          section: location.location_name ? `${location.location_code} · ${location.location_name}` : location.location_code,
          box: box ? `Box ${box.box_sequence}${box.box_label ? ` / ${box.box_label}` : ""}` : null,
          condition: row.inventory_condition, onHand: Number(row.quantity_on_hand),
        });
        locations.set(key, balances);
      }
      if ((data ?? []).length < 1000) break;
    }
  }
  for (const balances of locations.values()) balances.sort((a, b) =>
    (a.zone ?? "").localeCompare(b.zone ?? "", undefined, { numeric: true }) ||
    (a.aisle ?? "").localeCompare(b.aisle ?? "", undefined, { numeric: true }) ||
    a.section.localeCompare(b.section, undefined, { numeric: true }) ||
    (a.box ?? "").localeCompare(b.box ?? "", undefined, { numeric: true }));
  return locations;
}

export async function getProductReservationOrders(productId: string) {
  const db = createSupabaseUntypedAdminClient();
  const orders = new Map<string, { orderId: string; orderNumber: string; warehouseId: string; sets: number }>();
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db.from("inventory_allocation")
      .select("id,warehouse_id,quantity_allocated,sales_order_line!inner(sales_order!inner(id,sales_order_number))")
      .eq("product_id", productId).eq("allocation_type", "on_hand").in("allocation_status", ["active", "picked"])
      .not("warehouse_id", "is", null).is("inventory_balance_id", null).is("warehouse_location_id", null)
      .is("product_packing_box_id", null).order("id").range(start, start + 999)
      .overrideTypes<{
        warehouse_id: string;
        quantity_allocated: number;
        sales_order_line: { sales_order: { id: string; sales_order_number: string } };
      }[], { merge: false }>();
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const order = row.sales_order_line.sales_order;
      const key = `${row.warehouse_id}:${order.id}`;
      const existing = orders.get(key);
      const sets = Number(row.quantity_allocated);
      if (existing) existing.sets += sets;
      else orders.set(key, { orderId: order.id, orderNumber: order.sales_order_number, warehouseId: row.warehouse_id, sets });
    }
    if ((data ?? []).length < 1000) return [...orders.values()].sort((a, b) => a.orderNumber.localeCompare(b.orderNumber));
  }
}

export async function getOrderLineWarehouseReservations(lineIds: string[]) {
  const db = createSupabaseUntypedAdminClient();
  const rows = new Map<string, {
    warehouseId: string | null;
    warehouseName: string | null;
    sets: number;
    allocationCeiling: number | null;
    awaitingAllocation: number | null;
  }>();
  for (let start = 0; start < lineIds.length; start += 100) {
    const { data, error } = await db.from("sales_order_line_warehouse_reservation")
      .select("*").in("line_id", lineIds.slice(start, start + 100));
    if (error?.code === "PGRST205" || error?.code === "42P01") return null;
    if (error) throw new Error(error.message);
    for (const row of data ?? []) rows.set(row.line_id, {
      warehouseId: row.warehouse_id,
      warehouseName: row.warehouse_name,
      sets: Number(row.reserved_sets),
      allocationCeiling: row.allocation_ceiling_sets == null ? null : Number(row.allocation_ceiling_sets),
      awaitingAllocation: row.awaiting_allocation_sets == null ? null : Number(row.awaiting_allocation_sets),
    });
  }
  return rows;
}

export async function getWarehouseReservationSummary(productId?: string): Promise<WarehouseReservationSummary[] | null> {
  const db = createSupabaseUntypedAdminClient();
  const rows: WarehouseReservationSummary[] = [];
  const pageSize = 1000;
  for (let start = 0; ; start += pageSize) {
    let query = db.from("warehouse_sku_reservation_summary")
      .select("product_id,warehouse_id,pickable_sets,sets_after_legacy,legacy_capacity_reduction,reserved_sets,available_sets")
      .order("product_id").order("warehouse_id").range(start, start + pageSize - 1);
    if (productId) query = query.eq("product_id", productId);
    const { data, error } = await query;
    if (error?.code === "PGRST205" || error?.code === "42P01") return null;
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []).map((row) => ({
      productId: row.product_id, warehouseId: row.warehouse_id, pickableSets: Number(row.pickable_sets), eligibleSets: Number(row.sets_after_legacy),
      legacyReduction: Number(row.legacy_capacity_reduction), reserved: Number(row.reserved_sets), available: Number(row.available_sets),
    })));
    if ((data ?? []).length < pageSize) return rows;
  }
}
