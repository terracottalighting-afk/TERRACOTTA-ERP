import * as XLSX from "xlsx";

export const XO_MAPPING_SETTING_KEY = "product_export_xo_logic_mapping";

export type XoMappingColumn = {
  order: number;
  header: string;
  fixedValue: string | number | null;
  erpField: string;
  transformation: string;
  note: string;
  sourceCode: string | null;
  ruleCode: string | null;
  status: "Ready" | "Review";
};

export type XoMapping = { version: number; uploadedAt: string; fileName?: string; columns: XoMappingColumn[] };

export const XO_SOURCE_CODES = new Set([
  "product.sku", "brand.name", "channel.base_item_number", "product.name",
  "channel.short_description", "pricing.dn", "pricing.msrp", "pricing.imap",
  "taxonomy.subcategory", "taxonomy.type", "images.stock.primary", "spec.upc",
  "documents.spec_sheet_name", "channel.spec_sheet_url", "product.description",
  "product.materials", "product.collection", "dimensions.height", "dimensions.width",
  "dimensions.depth", "spec.net_weight", "spec.voltage", "channel.backplate_dimension",
  "spec.canopy_dimensions", "channel.max_height_in", "finish.name",
  "channel.glass_description", "channel.shade_description", "product.design_style",
  "channel.sloped_ceiling_compatible", "spec.number_of_bulbs", "spec.socket_type",
  "spec.bulb_base",
  "spec.max_bulbs_wattage", "spec.bulbs_included", "spec.integrated_led", "spec.dimmable",
  "spec.bulb_category",
  "hanging.downrod_included", "channel.outdoor", "spec.dry_rated", "spec.damp_rated",
  "hanging.rod_diameter_in",
  "channel.prop_65", "channel.country_of_origin", "box1.height", "box1.depth",
  "box1.width", "boxes.count", "spec.hs_code", "spec.safety_rating",
  "channel.warranty", "channel.keywords", "channel.marketing_video_url",
  "images.stock.second", "images.stock.third", "images.stock.fourth", "channel.compatible_items",
  "taxonomy.category", "product.signature_suite", "finish.category", "finish.subcategory",
  "finish.surface_process", "spec.bulb_type", "box1.gross_weight_lb",
  "boxes.total_gross_weight_lb",
  "box1.cubic_ft", "boxes.total_cubic_ft", "box2.dimensions",
]);

const expectedHeaders = ["No.", "XO Field", "Fixed Value", "ERP Field", "Transformation", "Notes", "ERP Source Code", "Rule Code", "Status"];
const ruleBySource = new Map([
  ["boxes.count", "count_boxes"], ["images.stock.second", "second_stock_image"],
  ["images.stock.third", "third_stock_image"], ["images.stock.fourth", "fourth_stock_image"],
  ["box1.cubic_ft", "box1_cubic_ft"], ["boxes.total_cubic_ft", "total_cubic_ft"],
  ["box2.dimensions", "box2_dimensions"],
]);

function scalar(sheet: XLSX.WorkSheet, address: string): string | number | null {
  const cell = sheet[address];
  if (!cell) return null;
  if (cell.f || cell.t === "e") throw new Error(`Cell ${address} must contain a fixed value, not a formula or error.`);
  const value = cell.v;
  if (value === null || value === undefined || typeof value === "string" || typeof value === "number") return value ?? null;
  throw new Error(`Cell ${address} must contain text or a number.`);
}

function text(sheet: XLSX.WorkSheet, address: string): string {
  return String(scalar(sheet, address) ?? "").trim();
}

export function validateXoMapping(mapping: XoMapping): string[] {
  const errors: string[] = [];
  if (!mapping.columns.length || mapping.columns.length > 250) errors.push("The mapping must contain 1 to 250 XO fields.");
  const orders = new Set<number>();
  const headers = new Set<string>();
  for (const column of mapping.columns) {
    if (!Number.isInteger(column.order) || column.order < 1 || orders.has(column.order)) errors.push(`Invalid or duplicate order: ${column.order}.`);
    orders.add(column.order);
    const header = column.header.trim().toLowerCase();
    if (!header || headers.has(header)) errors.push(`Missing or duplicate XO field: ${column.header || "(blank)"}.`);
    headers.add(header);
    if (column.status !== "Ready" && column.status !== "Review") errors.push(`Invalid status for ${column.header}.`);
    if (column.status === "Review") {
      if (column.sourceCode || column.fixedValue !== null || column.ruleCode) errors.push(`Clear executable values from review field ${column.header}.`);
      continue;
    }
    if (column.sourceCode && !XO_SOURCE_CODES.has(column.sourceCode) && !/^spec:[A-Za-z][A-Za-z0-9 /-]{0,79}$/.test(column.sourceCode)) errors.push(`Unknown ERP source for ${column.header}: ${column.sourceCode}.`);
    if ((column.sourceCode === null) === (column.fixedValue === null)) errors.push(`Set one ERP source or fixed value for ${column.header}.`);
    if (column.ruleCode !== (ruleBySource.get(column.sourceCode ?? "") ?? null)) errors.push(`Invalid rule for ${column.header}.`);
  }
  return errors;
}

export async function parseXoMappingWorkbook(bytes: Buffer): Promise<XoMapping> {
  const workbook = XLSX.read(bytes, { type: "buffer", sheets: "XO Mapping", cellFormula: true });
  const sheet = workbook.Sheets["XO Mapping"];
  if (!sheet) throw new Error("The workbook needs an 'XO Mapping' sheet.");
  for (let index = 0; index < expectedHeaders.length; index += 1) {
    if (text(sheet, `${String.fromCharCode(65 + index)}2`) !== expectedHeaders[index]) throw new Error(`Column ${index + 1} must be '${expectedHeaders[index]}'.`);
  }
  const lastRow = XLSX.utils.decode_range(sheet["!ref"] ?? "A1").e.r + 1;
  if (lastRow > 252) throw new Error("The mapping can contain at most 250 fields.");
  const columns: XoMappingColumn[] = [];
  for (let rowNumber = 3; rowNumber <= lastRow; rowNumber += 1) {
    if (!text(sheet, `B${rowNumber}`)) continue;
    const fixedValue = scalar(sheet, `C${rowNumber}`);
    columns.push({
      order: Number(scalar(sheet, `A${rowNumber}`)),
      header: text(sheet, `B${rowNumber}`),
      fixedValue: fixedValue === "" ? null : fixedValue,
      erpField: text(sheet, `D${rowNumber}`),
      transformation: text(sheet, `E${rowNumber}`),
      note: text(sheet, `F${rowNumber}`),
      sourceCode: text(sheet, `G${rowNumber}`) || null,
      ruleCode: text(sheet, `H${rowNumber}`) || null,
      status: text(sheet, `I${rowNumber}`) as "Ready" | "Review",
    });
  }
  const mapping = { version: 1, uploadedAt: new Date().toISOString(), columns };
  const errors = validateXoMapping(mapping);
  if (errors.length) throw new Error(errors[0]);
  return mapping;
}

export function parseSavedXoMapping(value: unknown): XoMapping | null {
  if (!value || typeof value !== "object") return null;
  const mapping = value as XoMapping;
  if (mapping.fileName !== undefined && (typeof mapping.fileName !== "string" || mapping.fileName.length > 255)) return null;
  if (!Array.isArray(mapping.columns) || !mapping.columns.every((column) => column && typeof column === "object" && typeof column.erpField === "string" && typeof column.transformation === "string" && typeof column.note === "string")) return null;
  return validateXoMapping(mapping).length ? null : mapping;
}

export function createSavedXoMappingWorkbook(mapping: XoMapping): Buffer {
  const workbook = XLSX.utils.book_new();
  const rows = [
    ["XO Logic product data mapping"],
    expectedHeaders,
    ...[...mapping.columns].sort((left, right) => left.order - right.order).map((column) => [
      column.order, column.header, column.fixedValue, column.erpField,
      column.transformation, column.note, column.sourceCode, column.ruleCode, column.status,
    ]),
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "XO Mapping");
  return XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });
}

export function xoValue(column: XoMappingColumn, sources: Record<string, string | number | boolean | null>): string | number {
  const sourceCode = column.sourceCode?.startsWith("spec:")
    ? `spec:${column.sourceCode.slice(5).replace(/[^a-z0-9]/gi, "").toLowerCase()}` : column.sourceCode;
  const value = column.fixedValue ?? (sourceCode ? sources[sourceCode] : null);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value ?? "";
}
