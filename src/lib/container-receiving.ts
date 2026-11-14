import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export async function getContainerReceivingWorkspace(containerId: string) {
  const supabase = createSupabaseUntypedAdminClient();
  const [containerResult, linesResult, warehousesResult, locationsResult] = await Promise.all([
    supabase.from("import_container").select("id, container_number, container_status, destination_warehouse_id, receiving_completed_at").eq("id", containerId).maybeSingle(),
    supabase.from("import_container_line").select("id, product_id, quantity_packed, quantity_received, is_active").eq("import_container_id", containerId).eq("is_active", true).order("created_at"),
    supabase.from("warehouse").select("id, warehouse_code, name, is_active").eq("is_active", true).order("name"),
    supabase.from("warehouse_location").select("id, warehouse_id, location_code, location_name, is_active, is_receiving_location").eq("is_active", true).eq("is_receiving_location", true).order("location_code"),
  ]);
  const error = containerResult.error ?? linesResult.error ?? warehousesResult.error ?? locationsResult.error;
  if (error) throw new Error(error.message);
  if (!containerResult.data) return null;

  const sourceLines = linesResult.data ?? [];
  const productIds = [...new Set(sourceLines.map((line) => line.product_id))];
  const [productsResult, boxesResult, receiptsResult] = await Promise.all([
    productIds.length ? supabase.from("product").select("id, sku, name").in("id", productIds) : Promise.resolve({ data: [], error: null }),
    productIds.length ? supabase.from("product_packing_box").select("id, product_id, box_sequence, box_label").in("product_id", productIds).eq("is_active", true).eq("is_required_for_sale", true).order("box_sequence") : Promise.resolve({ data: [], error: null }),
    supabase.from("receiving_record").select("id").eq("source_type", "container").eq("source_id", containerId).eq("status", "posted"),
  ]);
  const loadError = productsResult.error ?? boxesResult.error ?? receiptsResult.error;
  if (loadError) throw new Error(loadError.message);
  const receiptIds = (receiptsResult.data ?? []).map((receipt) => receipt.id);
  const { data: receivedBoxes, error: receivedBoxesError } = receiptIds.length
    ? await supabase.from("receiving_record_line").select("source_line_id, product_packing_box_id, quantity_received").in("receiving_record_id", receiptIds).eq("source_line_type", "container_line")
    : { data: [], error: null };
  if (receivedBoxesError) throw new Error(receivedBoxesError.message);
  const receivedByLineAndBox = new Map<string, number>();
  for (const row of receivedBoxes ?? []) {
    const key = `${row.source_line_id}:${row.product_packing_box_id ?? "unassigned"}`;
    receivedByLineAndBox.set(key, (receivedByLineAndBox.get(key) ?? 0) + Number(row.quantity_received));
  }
  const productById = new Map((productsResult.data ?? []).map((product) => [product.id, product]));
  const dateParts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const datePart = (type: string) => dateParts.find((part) => part.type === type)?.value ?? "";

  return {
    container: { id: containerResult.data.id, number: containerResult.data.container_number, status: containerResult.data.container_status, destinationWarehouseId: containerResult.data.destination_warehouse_id, receivingCompletedAt: containerResult.data.receiving_completed_at },
    warehouses: (warehousesResult.data ?? []).map((warehouse) => ({ id: warehouse.id, code: warehouse.warehouse_code, name: warehouse.name })),
    locations: (locationsResult.data ?? []).map((location) => ({ id: location.id, warehouseId: location.warehouse_id, code: location.location_code, name: location.location_name })),
    lines: sourceLines.map((line) => {
      const boxes = (boxesResult.data ?? []).filter((box) => box.product_id === line.product_id);
      const unassigned = receivedByLineAndBox.get(`${line.id}:unassigned`) ?? 0;
      const legacyUnassigned = boxes.length > 0 && unassigned > 0;
      return {
        id: line.id,
        sku: productById.get(line.product_id)?.sku ?? "Unknown SKU",
        productName: productById.get(line.product_id)?.name ?? "Unknown product",
        packed: Number(line.quantity_packed),
        received: Number(line.quantity_received),
        remaining: Math.max(0, Number(line.quantity_packed) - Number(line.quantity_received)),
        legacyUnassigned,
        boxes: boxes.length ? boxes.map((box) => ({
          id: box.id,
          label: `Box ${box.box_sequence}${box.box_label ? ` / ${box.box_label}` : ""}`,
          received: receivedByLineAndBox.get(`${line.id}:${box.id}`) ?? 0,
          remaining: Math.max(0, Number(line.quantity_packed) - (receivedByLineAndBox.get(`${line.id}:${box.id}`) ?? 0)),
        })) : [{ id: null, label: "No packing box", received: Number(line.quantity_received), remaining: Math.max(0, Number(line.quantity_packed) - Number(line.quantity_received)) }],
      };
    }),
    today: `${datePart("year")}-${datePart("month")}-${datePart("day")}`,
  };
}

export type ContainerReceivingWorkspace = NonNullable<Awaited<ReturnType<typeof getContainerReceivingWorkspace>>>;
