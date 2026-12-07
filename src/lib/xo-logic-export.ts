import ExcelJS from "exceljs";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { type XoMapping, xoValue } from "@/lib/xo-logic-mapping";
import { parseHangingRods, sharedRodDiameter } from "@/lib/product-hanging-rods";
import { totalGrossWeightLb } from "@/lib/xo-box-weight";
import { totalCubicFeet } from "@/lib/xo-box-volume";
import { box2Dimensions } from "@/lib/xo-box-dimensions";
import { primaryFirstStockImages } from "@/lib/xo-stock-images";
import { selectedSpecSheet } from "@/lib/product-channel-data";
import type { ProductExportFilters } from "@/lib/product-export-filters";

type SourceValue = string | number | boolean | null;
type Row = Record<string, SourceValue>;
type DataRow = Record<string, unknown>;

function value(value: unknown): SourceValue {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? value : null;
}

function relationName(value: unknown): string | null {
  const relation = Array.isArray(value) ? value[0] : value;
  return relation && typeof relation === "object" ? valueOf((relation as DataRow).name) : null;
}

function valueOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function group(rows: DataRow[], key: string): Map<string, DataRow[]> {
  const result = new Map<string, DataRow[]>();
  for (const row of rows) {
    const id = row[key];
    if (typeof id === "string") result.set(id, [...(result.get(id) ?? []), row]);
  }
  return result;
}

function toInches(amount: unknown, unit: unknown): number | null {
  const number = Number(amount);
  if (amount == null || !Number.isFinite(number)) return null;
  const factor: Record<string, number> = { in: 1, cm: 1 / 2.54, mm: 1 / 25.4, m: 1 / 0.0254, ft: 12 };
  const multiplier = factor[String(unit ?? "in")];
  return multiplier ? Math.round(number * multiplier * 100) / 100 : null;
}

function toPounds(amount: unknown, unit: unknown): number | null {
  const number = Number(amount);
  if (amount == null || !Number.isFinite(number)) return null;
  const multiplier = String(unit ?? "lb") === "kg" ? 2.2046226218 : String(unit ?? "lb") === "lb" ? 1 : null;
  return multiplier === null ? null : Math.round(number * multiplier * 100) / 100;
}

function cubicFeet(box: DataRow): number | null {
  const dimensions = [box.box_length, box.box_width, box.box_height].map((amount) => toInches(amount, box.dimension_unit));
  return dimensions.some((amount) => amount === null) ? null : Math.round((dimensions as number[]).reduce((result, amount) => result * amount, 1) / 1728 * 1000) / 1000;
}

function specValue(specs: Map<string, string>, ...names: string[]): string | null {
  for (const name of names) {
    const found = specs.get(name.replace(/[^a-z0-9]/gi, "").toLowerCase());
    if (found) return found;
  }
  return null;
}

async function productSources(products: DataRow[], origin: string): Promise<Row[]> {
  const db = createSupabaseUntypedAdminClient();
  const ids = products.map((product) => String(product.id));
  if (!ids.length) return [];
  const [channels, specs, boxes, images, documents, materials, finishes, hanging, subcategories, types, styles] = await Promise.all([
    db.from("product_channel_data").select("*").in("product_id", ids),
    db.from("product_spec_attribute").select("product_id,attribute_name,attribute_value").in("product_id", ids).eq("is_active", true),
    db.from("product_packing_box").select("*").in("product_id", ids).eq("is_active", true).order("box_sequence"),
    db.from("product_image").select("product_id,file_id,image_category,is_default_thumbnail,sort_order").in("product_id", ids).eq("is_active", true).order("sort_order"),
    db.from("product_document").select("product_id,file_id,document_type,display_name,uploaded_at").in("product_id", ids).eq("is_active", true).order("uploaded_at", { ascending: false }),
    db.from("product_material").select("product_id,material(material_name)").in("product_id", ids),
    db.from("product_finish").select("product_id,finish:finish_id(finish_name,finish_surface_process:finish_surface_process_id(name,finish_subcategory:finish_subcategory_id(name,finish_category:finish_category_id(name))))").in("product_id", ids).eq("is_active", true).order("sort_order"),
    db.from("product_hanging_config").select("product_id,mounting_type,downrod_included,rods").in("product_id", ids).eq("is_active", true),
    db.from("product_subcategory").select("id,name").in("id", products.map((product) => product.product_subcategory_id).filter((id): id is string => typeof id === "string")),
    db.from("product_type").select("id,name").in("id", products.map((product) => product.product_type_id).filter((id): id is string => typeof id === "string")),
    db.from("product_style").select("id,name").in("id", products.map((product) => product.design_style_id).filter((id): id is string => typeof id === "string")),
  ]);
  for (const result of [channels, specs, boxes, images, documents, materials, finishes, hanging, subcategories, types, styles]) {
    if (result.error) throw new Error(result.error.message);
  }
  const imageAndDocumentIds = [...new Set([...(images.data ?? []), ...(documents.data ?? [])].map((row) => row.file_id).filter((id): id is string => typeof id === "string"))];
  const attachments = imageAndDocumentIds.length ? await db.from("attachment").select("id,original_file_name").in("id", imageAndDocumentIds).eq("is_active", true) : { data: [], error: null };
  if (attachments.error) throw new Error(attachments.error.message);
  const files = new Map((attachments.data ?? []).map((row) => [row.id, row.original_file_name]));
  const channelById = new Map((channels.data ?? []).map((row) => [row.product_id, row]));
  const specsById = group(specs.data ?? [], "product_id");
  const boxesById = group(boxes.data ?? [], "product_id");
  const imagesById = group(images.data ?? [], "product_id");
  const documentsById = group(documents.data ?? [], "product_id");
  const materialsById = group(materials.data ?? [], "product_id");
  const finishesById = group(finishes.data ?? [], "product_id");
  const hangingById = new Map((hanging.data ?? []).map((row) => [row.product_id, row]));
  const subcategoryNames = new Map((subcategories.data ?? []).map((row) => [row.id, row.name]));
  const typeNames = new Map((types.data ?? []).map((row) => [row.id, row.name]));
  const styleNames = new Map((styles.data ?? []).map((row) => [row.id, row.name]));

  return products.map((product) => {
    const id = String(product.id);
    const channel = channelById.get(id) ?? {};
    const specsForProduct = new Map((specsById.get(id) ?? []).map((spec) => [String(spec.attribute_name).replace(/[^a-z0-9]/gi, "").toLowerCase(), String(spec.attribute_value)]));
    const productBoxes = boxesById.get(id) ?? [];
    const box1 = productBoxes[0] ?? {};
    const stockImages = primaryFirstStockImages((imagesById.get(id) ?? []).filter((image) => image.image_category === "stock"));
    const sheet = selectedSpecSheet((documentsById.get(id) ?? []).flatMap((document) => {
      const fileId = valueOf(document.file_id);
      const fileName = fileId ? files.get(fileId) : null;
      return fileId && fileName ? [{
        file_id: fileId, original_file_name: fileName, display_name: valueOf(document.display_name),
        document_type: String(document.document_type), uploaded_at: String(document.uploaded_at),
      }] : [];
    }), typeof channel.spec_sheet_url === "string" ? channel.spec_sheet_url : null);
    const hangingConfig = hangingById.get(id);
    const firstFinish = (finishesById.get(id) ?? [])[0]?.finish;
    const finish = (Array.isArray(firstFinish) ? firstFinish[0] : firstFinish) as DataRow | undefined;
    const finishProcess = finish?.finish_surface_process as DataRow | undefined;
    const finishSubcategory = finishProcess?.finish_subcategory as DataRow | undefined;
    const finishCategory = finishSubcategory?.finish_category as DataRow | undefined;
    const bulbBase = specValue(specsForProduct, "Socket Type", "Bulb Base");
    const row: Row = {
      "product.sku": value(product.sku), "brand.name": relationName(product.brand),
      "channel.base_item_number": value(channel.base_item_number), "product.name": value(product.name),
      "channel.short_description": value(channel.short_description), "pricing.dn": value(product.default_price),
      "pricing.msrp": value(product.msrp_price), "pricing.imap": value(product.imap_price),
      "taxonomy.subcategory": value(subcategoryNames.get(product.product_subcategory_id)),
      "taxonomy.type": value(typeNames.get(product.product_type_id)),
      "taxonomy.category": relationName(product.product_category),
      "product.signature_suite": relationName(product.product_signature_suite),
      "images.stock.primary": value(stockImages[0] ? files.get(stockImages[0].file_id) : null),
      "spec.upc": specValue(specsForProduct, "UPC Code", "UPC"),
      "documents.spec_sheet_name": sheet?.name ?? null,
      "channel.spec_sheet_url": sheet ? new URL(sheet.href, origin).href : null, "product.description": value(product.description),
      "product.materials": (materialsById.get(id) ?? []).map((item) => {
        const material = Array.isArray(item.material) ? item.material[0] : item.material;
        return material && typeof material === "object" ? valueOf((material as DataRow).material_name) : null;
      }).filter(Boolean).join(", ") || null,
      "product.collection": value(product.collection),
      "dimensions.height": toInches(product.body_height, product.body_dimension_unit),
      "dimensions.width": toInches(product.body_width, product.body_dimension_unit),
      "dimensions.depth": toInches(product.body_depth, product.body_dimension_unit),
      "spec.net_weight": specValue(specsForProduct, "Net Weight", "Product Net Weight"),
      "spec.voltage": specValue(specsForProduct, "Voltage"),
      "channel.backplate_dimension": value(channel.backplate_dimension),
      "spec.canopy_dimensions": specValue(specsForProduct, "Canopy Dimensions", "Canopy Shape / Size"),
      "channel.max_height_in": value(channel.max_height_in),
      "finish.name": value(finish?.finish_name),
      "finish.category": value(finishCategory?.name),
      "finish.subcategory": value(finishSubcategory?.name),
      "finish.surface_process": value(finishProcess?.name),
      "channel.glass_description": value(channel.glass_description),
      "channel.shade_description": value(channel.shade_description),
      "product.design_style": value(styleNames.get(product.design_style_id)),
      "channel.sloped_ceiling_compatible": value(channel.sloped_ceiling_compatible),
      "spec.number_of_bulbs": specValue(specsForProduct, "Number of Bulbs", "Bulb Count"),
      "spec.socket_type": bulbBase,
      "spec.bulb_base": bulbBase,
      "spec.max_bulbs_wattage": specValue(specsForProduct, "Max Bulbs Wattage", "Max Bulb Wattage"),
      "spec.bulbs_included": specValue(specsForProduct, "Bulbs Included", "Bulb Included"),
      "spec.integrated_led": specValue(specsForProduct, "Integrated LED"),
      "spec.dimmable": specValue(specsForProduct, "Dimmable"),
      "spec.bulb_category": specValue(specsForProduct, "Bulb Category"),
      "spec.bulb_type": specValue(specsForProduct, "Bulb Type"),
      "hanging.downrod_included": hangingConfig?.mounting_type === "Rod Hung" ? hangingConfig.downrod_included ?? true : null,
      "hanging.rod_diameter_in": hangingConfig?.mounting_type === "Rod Hung" ? sharedRodDiameter(parseHangingRods(hangingConfig.rods)) : null,
      "channel.outdoor": value(channel.outdoor),
      "spec.dry_rated": specValue(specsForProduct, "Dry Rated"),
      "spec.damp_rated": specValue(specsForProduct, "Damp Rated"),
      "channel.prop_65": value(channel.prop_65),
      "channel.country_of_origin": value(channel.country_of_origin),
      "box1.height": toInches(box1.box_height, box1.dimension_unit),
      "box1.depth": toInches(box1.box_length, box1.dimension_unit),
      "box1.width": toInches(box1.box_width, box1.dimension_unit),
      "box1.gross_weight_lb": toPounds(box1.gross_weight, box1.weight_unit),
      "boxes.total_gross_weight_lb": totalGrossWeightLb(productBoxes),
      "box1.cubic_ft": productBoxes.length ? cubicFeet(box1) : null,
      "boxes.total_cubic_ft": totalCubicFeet(productBoxes),
      "box2.dimensions": box2Dimensions(productBoxes),
      "boxes.count": productBoxes.length,
      "spec.hs_code": specValue(specsForProduct, "HS Code", "Harmonized System Code"),
      "spec.safety_rating": specValue(specsForProduct, "Safety Rating", "Safety Rate", "UL ETL"),
      "channel.warranty": value(channel.warranty), "channel.keywords": value(channel.keywords),
      "channel.marketing_video_url": value(channel.marketing_video_url),
      "images.stock.second": value(stockImages[1] ? files.get(stockImages[1].file_id) : null),
      "images.stock.third": value(stockImages[2] ? files.get(stockImages[2].file_id) : null),
      "images.stock.fourth": value(stockImages[3] ? files.get(stockImages[3].file_id) : null),
      "channel.compatible_items": value(channel.compatible_items),
    };
    for (const [name, spec] of specsForProduct) row[`spec:${name}`] = spec;
    return row;
  });
}

export async function createXoLogicWorkbook(mapping: XoMapping, filters: ProductExportFilters, origin: string): Promise<Buffer> {
  const db = createSupabaseUntypedAdminClient();
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Products", { views: [{ state: "frozen", ySplit: 1 }] });
  const columns = [...mapping.columns].sort((a, b) => a.order - b.order);
  sheet.addRow(columns.map((column) => column.header));
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D6F69" } };
  sheet.columns.forEach((column) => { column.width = 22; });
  let exported = 0;
  for (let start = 0; start <= 5000; start += 200) {
    let query = db.from("product")
      .select("id,sku,name,description,collection,status,default_price,imap_price,msrp_price,body_width,body_depth,body_height,body_dimension_unit,product_subcategory_id,product_type_id,design_style_id,brand(name),product_category(name),product_signature_suite(name)");
    if (filters.brandId) query = query.eq("brand_id", filters.brandId);
    if (filters.status !== "all") query = query.eq("status", filters.status);
    if (filters.sellable === "yes") query = query.eq("sellability_status", "sellable");
    if (filters.sellable === "no") query = query.neq("sellability_status", "sellable");
    if (filters.ecommerceOnly === "yes") query = query.eq("customer_eligibility_tag", "ecommerce_only");
    if (filters.ecommerceOnly === "no") query = query.neq("customer_eligibility_tag", "ecommerce_only");
    const { data, error } = await query.order("sku").range(start, start + 199);
    if (error) throw new Error(error.message);
    const products = data ?? [];
    if (!products.length) break;
    if (start === 5000) throw new Error("More than 5,000 products match these filters. Narrow the export before generating the workbook.");
    const rows = await productSources(products, origin);
    for (const sources of rows) sheet.addRow(columns.map((column) => xoValue(column, sources)));
    exported += products.length;
    if (products.length < 200) break;
  }
  if (!exported) throw new Error("No products matched the export filters.");
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
