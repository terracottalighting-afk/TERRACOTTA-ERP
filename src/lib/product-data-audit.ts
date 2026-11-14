import "server-only";

import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export const auditTabs = [
  { id: "profile", label: "Profile Data" },
  { id: "spec", label: "Spec Data" },
  { id: "channel", label: "Channel Data" },
  { id: "box", label: "Packing / Box" },
  { id: "image", label: "Image" },
  { id: "location", label: "Location" },
  { id: "documents", label: "Documents" },
] as const;

type Field = { key: string; label: string; source?: "product" | "spec" | "channel" | "hanging" | "rod_diameter" | "finish" | "material"; aliases?: string[] };

const profileFields: Field[] = [
  { key: "sku", label: "SKU", source: "product" },
  { key: "name", label: "Product Name", source: "product" },
  { key: "brand_id", label: "Brand", source: "product" },
  { key: "product_category_id", label: "Product Category", source: "product" },
  { key: "product_subcategory_id", label: "Subcategory", source: "product" },
  { key: "product_type_id", label: "Product Type", source: "product" },
  { key: "signature_suite_id", label: "Style / Suite", source: "product" },
  { key: "design_style_id", label: "Design Style", source: "product" },
  { key: "collection", label: "Collection / Family", source: "product" },
  { key: "description", label: "Description", source: "product" },
  { key: "default_price", label: "DN Base Price", source: "product" },
  { key: "finish", label: "Main Finish", source: "finish" },
  { key: "material", label: "Main Materials", source: "material" },
];

const specFields: Field[] = [
  { key: "body_width", label: "Width", source: "product" },
  { key: "body_depth", label: "Depth", source: "product" },
  { key: "body_height", label: "Height", source: "product" },
  { key: "Shade Dimension", label: "Shade Dimension", source: "spec", aliases: ["shade dimensions", "shade size"] },
  { key: "Net Weight", label: "Net Weight", source: "spec", aliases: ["product net weight"] },
  { key: "Max Wattage", label: "Max Wattage", source: "spec", aliases: ["maximum wattage"] },
  { key: "Voltage", label: "Voltage", source: "spec" },
  { key: "Socket Type", label: "Bulb Base", source: "spec", aliases: ["bulb base"] },
  { key: "Number of Bulbs", label: "Number of Bulbs", source: "spec", aliases: ["bulb count"] },
  { key: "Bulb Category", label: "Bulb Category", source: "spec" },
  { key: "Bulb Type", label: "Bulb Type", source: "spec", aliases: ["bulb types"] },
  { key: "Max Bulbs Wattage", label: "Max Bulbs Wattage", source: "spec", aliases: ["max bulb wattage"] },
  { key: "Bulbs Included", label: "Bulbs Included", source: "spec", aliases: ["bulb included"] },
  { key: "Canopy Dimensions", label: "Canopy Dimensions", source: "spec", aliases: ["canopy shape / size", "canopy size"] },
  { key: "Mounting Type", label: "Mounting Type", source: "spec", aliases: ["suspension system", "suspension type"] },
  { key: "mounting_type", label: "Suspension Type", source: "hanging" },
  { key: "chain_length", label: "Chain Length", source: "hanging" },
  { key: "wire_length", label: "Wire Length", source: "hanging" },
  { key: "rods", label: "Rod Length / Sizes", source: "hanging" },
  { key: "canopy_detail", label: "Canopy Shape", source: "hanging" },
  { key: "downrod_included", label: "Downrod Included", source: "hanging" },
  { key: "rod_diameter", label: "Rod Diameter", source: "rod_diameter" },
  { key: "notes", label: "Hanging Notes", source: "hanging" },
  { key: "min_height_in", label: "Min Height", source: "channel" },
  { key: "max_height_in", label: "Max Height", source: "channel" },
  { key: "sloped_ceiling_compatible", label: "Sloped Ceiling Compatible", source: "channel" },
  { key: "Integrated LED", label: "Integrated LED", source: "spec" },
  { key: "Dimmable", label: "Dimmable", source: "spec" },
  { key: "Dimmer Type", label: "Dimmer Type", source: "spec" },
  { key: "Color Temperature", label: "Color Temperature", source: "spec", aliases: ["kelvin"] },
  { key: "Lumen", label: "Lumen", source: "spec", aliases: ["lumens"] },
  { key: "Dry Rated", label: "Dry Rated", source: "spec" },
  { key: "Damp Rated", label: "Damp Rated", source: "spec" },
  { key: "Safety Rating", label: "Safety Rating", source: "spec", aliases: ["ul etl"] },
  { key: "UPC Code", label: "UPC Code", source: "spec", aliases: ["upc"] },
  { key: "HS Code", label: "HS Code", source: "spec" },
  { key: "Cardboard Spec", label: "Cardboard Spec", source: "spec" },
  { key: "Foam Density", label: "Foam Density", source: "spec" },
];

const channelFields: Field[] = [
  ["base_item_number", "Base Item Number"], ["short_description", "Short Description"],
  ["keywords", "Keywords"], ["compatible_items", "Compatible Items"],
  ["spec_sheet_url", "Spec Sheet URL"], ["marketing_video_url", "Marketing Video URL"],
  ["customer_service_video_url", "Customer Service Video URL"], ["shipping_method", "Shipping Method"],
  ["country_of_origin", "Country of Origin"], ["warranty", "Warranty"], ["prop_65", "Prop 65"],
  ["outdoor", "Outdoor"], ["glass_description", "Glass Description"],
  ["sloped_ceiling_compatible", "Sloped Ceiling Compatible"],
  ["shade_description", "Shade Size / Materials"], ["backplate_dimension", "Backplate Dimension"],
  ["min_height_in", "Min Height"], ["max_height_in", "Max Height"],
  ["interior_placement_description", "Overall Placement Description"],
  ["interior_styles_pairing", "Interior Styles Pairing"], ["best_rooms_to_place", "Best Rooms to Place"],
  ["ideal_ceiling_heights", "Ideal Ceiling Heights"],
].map(([key, label]) => ({ key, label, source: "channel" as const }));

const boxFields: Field[] = [
  { key: "no_box", label: "No box added" },
  ...([ ["box_label", "Box Label"], ["box_width", "Width"], ["box_length", "Depth"], ["box_height", "Height"], ["net_weight", "Net Weight"], ["gross_weight", "Gross Weight"] ] as const)
    .map(([key, label]) => ({ key, label: `Box missing ${label}` })),
];
const imageFields: Field[] = ["stock", "detail", "lifestyle", "drawing", "other"]
  .map((key) => ({ key, label: `${key[0].toUpperCase()}${key.slice(1)} image` }));
const documentFields: Field[] = [
  { key: "spec_sheet", label: "Spec Sheet" }, { key: "installation_instruction", label: "Installation Instruction" },
  { key: "manual", label: "Manual" }, { key: "other", label: "Other Document" },
];

export function auditFields(tab: string): Field[] {
  return tab === "profile" ? profileFields : tab === "spec" ? specFields : tab === "channel" ? channelFields
    : tab === "box" ? boxFields : tab === "image" ? imageFields : tab === "documents" ? documentFields
    : tab === "location" ? [
      { key: "no_location", label: "No inventory location recorded" },
      { key: "unassigned", label: "Stock at Location Unassigned" },
    ] : [];
}

type Row = Record<string, unknown>;
export type AuditResult = { products: Array<{ id: string; sku: string; name: string; brand: string }>; totalScanned: number; fieldLabel: string };

async function allRows(table: string, columns: string, active = false): Promise<Row[]> {
  const db = createSupabaseUntypedAdminClient();
  const rows: Row[] = [];
  const orderKey = table === "product_channel_data" ? "product_id" : "id";
  for (let from = 0; ; from += 500) {
    let request = db.from(table).select(columns);
    if (table === "product") request = request.neq("status", "deleted");
    if (active) request = request.eq("is_active", true);
    const { data, error } = await request.order(orderKey).range(from, from + 499);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < 500) break;
  }
  return rows;
}

function setByProduct(rows: Row[], valueKey?: string): Map<string, Row[]> {
  const map = new Map<string, Row[]>();
  for (const row of rows) {
    const id = String(row.product_id ?? "");
    if (!id || (valueKey && !present(row[valueKey]))) continue;
    map.set(id, [...(map.get(id) ?? []), row]);
  }
  return map;
}

function present(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

export async function getProductDataAudit(tab: string, fieldKey: string): Promise<AuditResult> {
  const field = auditFields(tab).find((item) => item.key === fieldKey);
  if (!field) throw new Error("Select a valid attribute or document type.");
  const products = await allRows("product", "*,brand(name)");
  let missing = new Set(products.map((item) => String(item.id)));

  if (field.source === "product") {
    missing = new Set(products.filter((item) => !present(item[field.key])).map((item) => String(item.id)));
  } else if (field.source === "channel") {
    const rows = await allRows("product_channel_data", `product_id,${field.key}`);
    const presentIds = new Set(rows.filter((item) => present(item[field.key])).map((item) => String(item.product_id)));
    missing = new Set([...missing].filter((id) => !presentIds.has(id)));
  } else if (field.source === "spec") {
    const rows = await allRows("product_spec_attribute", "id,product_id,attribute_name,attribute_value", true);
    const names = new Set([field.key, ...(field.aliases ?? [])].map((name) => name.trim().toLowerCase()));
    const presentIds = new Set(rows.filter((item) => names.has(String(item.attribute_name ?? "").trim().toLowerCase()) && present(item.attribute_value)).map((item) => String(item.product_id)));
    missing = new Set([...missing].filter((id) => !presentIds.has(id)));
  } else if (field.source === "hanging") {
    const rows = await allRows("product_hanging_config", `id,product_id,${field.key}`, true);
    const presentIds = new Set(rows.filter((item) => present(item[field.key])).map((item) => String(item.product_id)));
    missing = new Set([...missing].filter((id) => !presentIds.has(id)));
  } else if (field.source === "rod_diameter") {
    const rows = await allRows("product_hanging_config", "id,product_id,rods", true);
    const presentIds = new Set(rows.filter((item) => Array.isArray(item.rods) && item.rods.some((rod: unknown) =>
      rod !== null && typeof rod === "object" && Number((rod as { diameter_in?: unknown }).diameter_in) > 0,
    )).map((item) => String(item.product_id)));
    missing = new Set([...missing].filter((id) => !presentIds.has(id)));
  } else if (field.source === "finish" || field.source === "material") {
    const table = field.source === "finish" ? "product_finish" : "product_material";
    const rows = await allRows(table, "id,product_id", field.source === "finish");
    const presentIds = new Set(rows.map((item) => String(item.product_id)));
    missing = new Set([...missing].filter((id) => !presentIds.has(id)));
  } else if (tab === "box") {
    const rows = await allRows("product_packing_box", "id,product_id,box_label,box_width,box_length,box_height,net_weight,gross_weight", true);
    const byProduct = setByProduct(rows);
    missing = new Set(products.filter((item) => {
      const boxes = byProduct.get(String(item.id)) ?? [];
      if (fieldKey === "no_box") return !item.no_box_needed && boxes.length === 0;
      return boxes.some((box) => !present(box[fieldKey]));
    }).map((item) => String(item.id)));
  } else if (tab === "image" || tab === "documents") {
    const typeColumn = tab === "image" ? "image_category" : "document_type";
    const table = tab === "image" ? "product_image" : "product_document";
    const rows = await allRows(table, `id,product_id,${typeColumn}`, true);
    const presentIds = new Set(rows.filter((item) => item[typeColumn] === fieldKey).map((item) => String(item.product_id)));
    missing = new Set([...missing].filter((id) => !presentIds.has(id)));
  } else if (tab === "location") {
    const rows = await allRows("inventory_balance", "id,product_id,warehouse_location_id,quantity_on_hand");
    if (fieldKey === "no_location") {
      const presentIds = new Set(rows.filter((item) => Number(item.quantity_on_hand ?? 0) > 0 && present(item.warehouse_location_id)).map((item) => String(item.product_id)));
      missing = new Set([...missing].filter((id) => !presentIds.has(id)));
    } else {
      const locations = await allRows("warehouse_location", "id,location_code");
      const unassignedIds = new Set(locations.filter((item) => item.location_code === "UNSPECIFIED-PICK").map((item) => String(item.id)));
      missing = new Set(rows.filter((item) => Number(item.quantity_on_hand ?? 0) > 0 && unassignedIds.has(String(item.warehouse_location_id))).map((item) => String(item.product_id)));
    }
  }

  return {
    products: products.filter((item) => missing.has(String(item.id))).map((item) => ({
      id: String(item.id), sku: String(item.sku), name: String(item.name),
      brand: String((item.brand as { name?: string } | null)?.name ?? "Not set"),
    })).sort((a, b) => a.sku.localeCompare(b.sku)),
    totalScanned: products.length,
    fieldLabel: tab === "box" ? fieldKey === "no_box" ? "a packing box" : `${field.label.replace("Box missing ", "")} on at least one box`
      : tab === "location" ? fieldKey === "unassigned" ? "stock at Location Unassigned" : "an inventory location"
      : field.label,
  };
}
