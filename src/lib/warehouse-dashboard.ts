import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { isDemolishedBalance, isDemolishedZone, isQuarantineZone } from "@/lib/inventory-quantity";
import type { RequiredInventoryBox } from "@/lib/inventory-incomplete-sets";
import { isRelatedProductPart } from "@/lib/product-related-products";
import { UNSPECIFIED_PICK_LOCATION_CODE } from "@/lib/inventory-location-reconciliation";
import { getWarehouseReservationSummary } from "@/lib/warehouse-reservation-data";

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

async function allRows<T>(page: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < pageSize) return rows;
  }
}

export async function getWarehouseDashboard() {
  const supabase = createSupabaseUntypedAdminClient();
  const loadReceipts = async () => {
    try {
      const rows = await allRows((from, to) => supabase.from("receiving_record").select("id, receiving_number, source_type, source_id, warehouse_id, received_date, status, created_at").order("created_at", { ascending: false }).range(from, to));
      return { rows, readable: true };
    } catch (error) {
      if (error instanceof Error && error.message.includes("permission denied for table receiving_record")) return { rows: [], readable: false };
      throw error;
    }
  };
  const loadReservationReview = async () => {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("warehouse_reservation_reconciliation")
        .select("product_id,sku,warehouse_id,warehouse_name,old_allocated_units,recorded_legacy_hold_units,legacy_sets_excluded,open_order_sets,reserved_sets,unreserved_order_sets,excess_reserved_sets,draft_pick_conflicts,review_reasons")
        .order("sku").order("product_id").order("warehouse_id").range(from, from + 999);
      if (error?.code === "PGRST205" || error?.code === "42P01") return null;
      if (error) throw new Error(error.message);
      rows.push(...(data ?? []));
      if ((data ?? []).length < 1000) return rows;
    }
  };
  const [warehouses, zones, aisles, locations, balances, products, packingBoxes, brands, categories, subcategories, partTypes, containers, containerLines, exceptions, receiptResult, reservationSummary, reservationReview] = await Promise.all([
    allRows((from, to) => supabase.from("warehouse").select("id, warehouse_code, name, is_active").order("name").range(from, to)),
    allRows((from, to) => supabase.from("warehouse_zone").select("id, zone_code, name").order("zone_code").range(from, to)),
    allRows((from, to) => supabase.from("warehouse_aisle").select("id, warehouse_zone_id, aisle_code, name").order("aisle_code").range(from, to)),
    allRows((from, to) => supabase.from("warehouse_location").select("id, warehouse_id, warehouse_zone_id, warehouse_aisle_id, location_code, location_name, location_type, is_active, is_pickable, is_receiving_location, is_hold_location, is_damaged_location").order("location_code").range(from, to)),
    allRows((from, to) => supabase.from("inventory_balance").select("id, product_id, product_packing_box_id, warehouse_id, warehouse_location_id, inventory_condition, quantity_on_hand, quantity_allocated, quantity_available").order("id").range(from, to)),
    allRows((from, to) => supabase.from("product").select("id, sku, name, brand_id, product_category_id, product_subcategory_id, product_type_id, no_box_needed").order("id").range(from, to)),
    allRows((from, to) => supabase.from("product_packing_box").select("id, product_id, box_sequence, box_label, is_active, is_required_for_sale").order("id").range(from, to)),
    allRows((from, to) => supabase.from("brand").select("id, name").order("name").range(from, to)),
    allRows((from, to) => supabase.from("product_category").select("id, name").order("name").range(from, to)),
    allRows((from, to) => supabase.from("product_subcategory").select("id, name, subcategory_code, product_category_id, is_active").order("id").range(from, to)),
    allRows((from, to) => supabase.from("product_type").select("id, name").order("id").range(from, to)),
    allRows((from, to) => supabase.from("import_container").select("id, container_number, container_status, arrival_date, eta, destination_warehouse_id, receiving_completed_at, created_at").order("created_at", { ascending: false }).range(from, to)),
    allRows((from, to) => supabase.from("import_container_line").select("import_container_id, quantity_packed, quantity_received, is_active").order("id").range(from, to)),
    allRows((from, to) => supabase.from("container_receiving_exception").select("id, import_container_id, container_number_snapshot, vendor_name_snapshot, product_sku_snapshot, expected_quantity, delivered_quantity, delivery_date, status, closed_at, closed_by_name, resolution_note").order("created_at", { ascending: false }).range(from, to)),
    loadReceipts(),
    getWarehouseReservationSummary(),
    loadReservationReview(),
  ]);

  const warehouseById = new Map(warehouses.map((row) => [row.id, row]));
  const receipts = receiptResult.rows;
  const zoneById = new Map(zones.map((row) => [row.id, row]));
  const aisleById = new Map(aisles.map((row) => [row.id, row]));
  const locationById = new Map(locations.map((row) => [row.id, row]));
  const productById = new Map(products.map((row) => [row.id, row]));
  const packingBoxById = new Map(packingBoxes.map((row) => [row.id, row]));
  const requiredBoxesByProduct = new Map<string, RequiredInventoryBox[]>();
  for (const box of [...packingBoxes].sort((a, b) => a.box_sequence - b.box_sequence)) {
    if (!box.is_active || !box.is_required_for_sale) continue;
    const required = requiredBoxesByProduct.get(box.product_id) ?? [];
    // The current packing model stores one required carton per active box definition.
    required.push({ id: box.id, label: `Box ${box.box_sequence}${box.box_label ? ` / ${box.box_label}` : ""}`, quantityPerSet: 1 });
    requiredBoxesByProduct.set(box.product_id, required);
  }
  const brandById = new Map(brands.map((row) => [row.id, row]));
  const categoryById = new Map(categories.map((row) => [row.id, row]));
  const subcategoryById = new Map(subcategories.map((row) => [row.id, row]));
  const partTypeById = new Map(partTypes.map((row) => [row.id, row.name as string]));
  const containerById = new Map(containers.map((row) => [row.id, row]));
  const quantitiesByContainer = new Map<string, { packed: number; received: number }>();
  for (const line of containerLines) {
    if (!line.is_active) continue;
    const current = quantitiesByContainer.get(line.import_container_id) ?? { packed: 0, received: 0 };
    current.packed += Number(line.quantity_packed);
    current.received += Number(line.quantity_received);
    quantitiesByContainer.set(line.import_container_id, current);
  }

  const stockedBalances = balances.filter((row) => Number(row.quantity_on_hand) > 0).map((row) => {
    const location = locationById.get(row.warehouse_location_id);
    const aisle = aisleById.get(location?.warehouse_aisle_id);
    const zone = zoneById.get(aisle?.warehouse_zone_id ?? location?.warehouse_zone_id);
    const product = productById.get(row.product_id);
    const subcategory = subcategoryById.get(product?.product_subcategory_id);
    const packingBox = packingBoxById.get(row.product_packing_box_id);
    const warehouse = warehouseById.get(row.warehouse_id);
    const locationCode = location?.location_code ?? "Unknown location";
    return {
      id: row.id, productId: row.product_id, boxId: row.product_packing_box_id as string | null,
      sku: product?.sku ?? "Unknown SKU", productName: product?.name ?? "Unknown product",
      isPart: product ? isRelatedProductPart({ sku: product.sku, product_subcategory: subcategory }) : false,
      partTypeName: partTypeById.get(product?.product_type_id) ?? null,
      boxLabel: packingBox ? `Box ${packingBox.box_sequence}${packingBox.box_label ? ` / ${packingBox.box_label}` : ""}` : "Unassigned",
      brandId: product?.brand_id ?? null, brandName: brandById.get(product?.brand_id)?.name ?? null,
      categoryId: product?.product_category_id ?? null, categoryName: categoryById.get(product?.product_category_id)?.name ?? null,
      subcategoryId: (product?.product_subcategory_id ?? null) as string | null,
      subcategoryName: subcategory?.name ?? null,
      warehouseId: row.warehouse_id, warehouseCode: warehouse?.warehouse_code ?? "", warehouseName: warehouse?.name ?? "Unknown warehouse",
      warehouseInactive: warehouse?.is_active === false, zoneCode: zone?.zone_code ?? null, aisleId: aisle?.id ?? null,
      aisleLabel: aisle ? `${zone?.zone_code ? `${zone.zone_code} / ` : ""}${aisle.aisle_code} · ${aisle.name}` : null,
      sectionId: location?.id ?? null, locationCode, locationName: location?.location_name ?? null,
      locationLabel: [zone?.zone_code, aisle?.aisle_code, locationCode].filter(Boolean).join(" / "),
      shortLocationLabel: [aisle?.aisle_code, locationCode].filter(Boolean).join(" / "),
      isReceivingLocation: location?.is_receiving_location ?? location?.location_type === "receiving",
      condition: row.inventory_condition,
      isRegularPickableStock: row.inventory_condition === "regular" && Boolean(location?.is_active && location.is_pickable),
      onHand: Number(row.quantity_on_hand), allocated: Number(row.quantity_allocated), available: Number(row.quantity_available),
    };
  });

  const partIds = [...new Set<string>(stockedBalances.filter((row) => row.isPart).map((row) => row.productId))];
  const parentIdsByPart = new Map<string, Set<string>>();
  for (let offset = 0; offset < partIds.length; offset += 100) {
    const partLinks = await allRows((from, to) => supabase.from("product_part")
      .select("component_product_id, parent_product_id").eq("is_active", true)
      .in("component_product_id", partIds.slice(offset, offset + 100)).order("id").range(from, to));
    for (const link of partLinks) {
      const parents = parentIdsByPart.get(link.component_product_id) ?? new Set<string>();
      parents.add(link.parent_product_id);
      parentIdsByPart.set(link.component_product_id, parents);
    }
  }

  return {
    reservationSummary,
    reservationReview: reservationReview?.map((row) => ({
      ...row,
      isPart: isRelatedProductPart({
        sku: row.sku,
        product_subcategory: subcategoryById.get(productById.get(row.product_id)?.product_subcategory_id),
      }),
    })) ?? null,
    partParents: Object.fromEntries([...parentIdsByPart].map(([partId, parentIds]) => [
      partId,
      [...parentIds].flatMap((id) => {
        const parent = productById.get(id);
        return parent ? [{ id, sku: parent.sku as string, name: parent.name as string }] : [];
      }).sort((a, b) => a.sku.localeCompare(b.sku)),
    ])),
    productSubcategories: subcategories.map((row) => ({
      id: row.id as string, name: row.name as string, categoryId: row.product_category_id as string, isActive: Boolean(row.is_active),
    })),
    inventoryPackaging: Object.fromEntries([...new Set(stockedBalances.map((row) => row.productId))].flatMap((id) => {
      const product = productById.get(id);
      return product ? [[id, { noBoxNeeded: Boolean(product.no_box_needed), requiredBoxes: requiredBoxesByProduct.get(id) ?? [] }] as const] : [];
    })),
    warehouses: warehouses.map((row) => ({ id: row.id, code: row.warehouse_code, name: row.name, isActive: row.is_active })),
    putawayLocations: locations.filter((row) => {
      const aisle = aisleById.get(row.warehouse_aisle_id);
      const zone = zoneById.get(aisle?.warehouse_zone_id ?? row.warehouse_zone_id);
      return warehouseById.get(row.warehouse_id)?.is_active && row.is_active && row.location_code !== UNSPECIFIED_PICK_LOCATION_CODE && !row.is_receiving_location && !isDemolishedZone(zone?.zone_code) && (row.is_pickable || row.is_hold_location || row.is_damaged_location);
    }).map((row) => {
      const aisle = aisleById.get(row.warehouse_aisle_id);
      const zone = zoneById.get(aisle?.warehouse_zone_id ?? row.warehouse_zone_id);
      const path = [zone?.zone_code, aisle?.aisle_code, row.location_code].filter(Boolean).join(" / ");
      return { id: row.id, warehouseId: row.warehouse_id, zoneId: zone?.id ?? "", zoneLabel: zone ? `${zone.zone_code} · ${zone.name}` : "", aisleId: aisle?.id ?? "", aisleLabel: aisle ? `${aisle.aisle_code} · ${aisle.name}` : "", sectionLabel: `${row.location_code}${row.location_name ? ` · ${row.location_name}` : ""}`, label: `${path}${row.location_name ? ` · ${row.location_name}` : ""}`, pickable: row.is_pickable, hold: row.is_hold_location, damaged: row.is_damaged_location };
    }).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    receivingRecordsReadable: receiptResult.readable,
    receiving: containers.filter((row) => ["arrived", "partially_received"].includes(row.container_status) && !row.receiving_completed_at).map((row) => {
      const quantities = quantitiesByContainer.get(row.id) ?? { packed: 0, received: 0 };
      return { id: row.id, number: row.container_number, status: row.container_status, arrivalDate: row.arrival_date, eta: row.eta, warehouseId: row.destination_warehouse_id, warehouseName: warehouseById.get(row.destination_warehouse_id)?.name ?? "Not assigned", packed: quantities.packed, received: quantities.received, remaining: Math.max(0, quantities.packed - quantities.received) };
    }),
    exceptions: exceptions.map((row) => ({ id: row.id, containerId: row.import_container_id, containerNumber: row.container_number_snapshot, vendorName: row.vendor_name_snapshot, sku: row.product_sku_snapshot, expected: Number(row.expected_quantity), delivered: Number(row.delivered_quantity), deliveryDate: row.delivery_date, status: row.status, closedAt: row.closed_at, closedBy: row.closed_by_name, resolutionNote: row.resolution_note, warehouseId: containerById.get(row.import_container_id)?.destination_warehouse_id ?? null })),
    receipts: receipts.filter((row) => row.status !== "cancelled" && (row.source_type !== "container" || Boolean(containerById.get(row.source_id)?.receiving_completed_at) || ["delivered", "delivered_with_exceptions"].includes(containerById.get(row.source_id)?.container_status ?? ""))).map((row) => ({ id: row.id, number: row.receiving_number, sourceType: row.source_type, sourceNumber: row.source_type === "container" ? containerById.get(row.source_id)?.container_number ?? "Container" : row.source_type === "vendor_po" ? "Purchase order" : "Return", sourceId: row.source_id, hasContainerLink: row.source_type === "container" && containerById.has(row.source_id), warehouseId: row.warehouse_id, warehouseName: warehouseById.get(row.warehouse_id)?.name ?? "Unknown warehouse", date: row.received_date, status: row.status })),
    inventory: stockedBalances.filter((row) => !isDemolishedBalance({ inventory_condition: row.condition, zone_code: row.zoneCode })),
    quarantine: stockedBalances.filter((row) => isQuarantineZone(row.zoneCode) && !isDemolishedBalance({ inventory_condition: row.condition, zone_code: row.zoneCode })),
    demolished: stockedBalances.filter((row) => isDemolishedBalance({ inventory_condition: row.condition, zone_code: row.zoneCode })),
  };
}

export type WarehouseDashboardData = Awaited<ReturnType<typeof getWarehouseDashboard>>;
