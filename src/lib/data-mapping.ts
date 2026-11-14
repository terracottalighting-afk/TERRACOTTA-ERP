import * as XLSX from "xlsx";
import { XO_SOURCE_CODES, type XoMapping } from "@/lib/xo-logic-mapping";
import type { ProductExportProfile } from "@/lib/product-data-export";
import type { DraftColumn, ExportDataset, ExportMappingDraft } from "@/lib/export-mapping-draft";

export const DATA_MAPPING_PREFIX = "data_mapping:";
export type DataMapping = ExportMappingDraft & { id: string; fileName: string };
export type MappingSource = { code: string; label: string; kind: "stored" | "calculated" };

const customerFields = ["account_number", "name", "legal_name", "status", "currency", "default_discount_percent", "tax_code", "website", "main_phone", "main_email", "purchase_contact_name", "purchase_email", "billing_contact_name", "billing_email", "legacy_account_id", "notes"];
const inventoryFields = ["product_id", "product_packing_box_id", "warehouse_id", "warehouse_location_id", "inventory_condition", "quantity_on_hand", "quantity_allocated", "quantity_available", "last_movement_at"];
const calculatedProductSources = new Set(["boxes.count", "boxes.total_gross_weight_lb", "boxes.total_cubic_ft", "box1.cubic_ft", "box2.dimensions", "images.stock.primary", "images.stock.second", "images.stock.third", "images.stock.fourth"]);

export function mappingSources(dataset: ExportDataset): MappingSource[] {
  if (dataset === "customer") return customerFields.map((field) => ({ code: `customer.${field}`, label: `Customer / ${field.replaceAll("_", " ")}`, kind: "stored" }));
  if (dataset === "inventory") return inventoryFields.map((field) => ({ code: `inventory.${field}`, label: `Inventory / ${field.replaceAll("_", " ")}`, kind: "stored" }));
  return [...XO_SOURCE_CODES].sort().map((code) => ({ code, label: code.replaceAll(".", " / ").replaceAll("_", " "), kind: calculatedProductSources.has(code) ? "calculated" : "stored" }));
}

export function emptyMapping(id: string, dataset: ExportDataset, platform: string, fileName: string): DataMapping {
  return { id, dataset, platform, fileName, version: 0, updatedAt: "", columns: [] };
}

export function seedFromXo(id: string, mapping: XoMapping, draft: ExportMappingDraft | null): DataMapping {
  const columns: DraftColumn[] = draft?.columns ?? mapping.columns.map((column) => ({
    id: `00000000-0000-4000-8000-${column.order.toString(16).padStart(12, "0")}`,
    order: column.order, header: column.header,
    method: column.status === "Review" ? "manual" : column.sourceCode ? "field" : "fixed",
    sourceCode: column.sourceCode ?? "", fixedValue: String(column.fixedValue ?? ""), expression: "",
  }));
  return { ...emptyMapping(id, "product", "XO Logic", "XO Logic Products.xlsx"), columns };
}

const legacySources: Record<string, string> = {
  product_sku: "product.sku", product_name: "product.name", product_description: "product.description",
  product_brand_name: "brand.name", product_category_name: "taxonomy.category", product_collection: "product.collection",
  product_default_price: "pricing.dn", product_currency: "product.currency",
};

export function seedFromLegacy(profile: ProductExportProfile): DataMapping {
  const available = new Set(mappingSources("product").map((source) => source.code));
  return {
    ...emptyMapping(profile.id, "product", profile.name, `${profile.sheetName}.xlsx`),
    columns: profile.columns.map((column) => {
      const code = legacySources[column.sourceCode] ?? column.sourceCode;
      const method = column.sourceCode === "constant" ? "fixed" : available.has(code) ? "field" : "manual";
      return { id: /^[0-9a-f-]{36}$/i.test(column.id) ? column.id : crypto.randomUUID(), order: column.order, header: column.header, method, sourceCode: method === "field" ? code : "", fixedValue: column.fallback, expression: "" };
    }),
  };
}

export function validateDataMapping(value: unknown, allowEmpty = false): string[] {
  if (!value || typeof value !== "object") return ["Invalid data mapping."];
  const mapping = value as DataMapping;
  const errors: string[] = [];
  if (typeof mapping.id !== "string" || !/^[0-9a-f-]{36}$/i.test(mapping.id)) errors.push("Invalid mapping ID.");
  if (!["product", "customer", "inventory"].includes(mapping.dataset)) errors.push("Choose a supported data type.");
  if (typeof mapping.platform !== "string" || mapping.platform.length > 80) errors.push("Platform name must be 80 characters or fewer.");
  if (typeof mapping.fileName !== "string" || !/^[^\\/:*?"<>|\r\n]{1,120}\.xlsx$/i.test(mapping.fileName)) errors.push("Enter a valid XLSX export file name.");
  if (!Number.isInteger(mapping.version) || mapping.version < 0) errors.push("Invalid mapping version.");
  if (!Array.isArray(mapping.columns) || mapping.columns.length > 250 || (!allowEmpty && !mapping.columns.length)) return [...errors, "Add 1 to 250 output fields."];
  const available = new Set(["product", "customer", "inventory"].includes(mapping.dataset) ? mappingSources(mapping.dataset).map((source) => source.code) : []);
  const headers = new Set<string>();
  const orders = new Set<number>();
  const ids = new Set<string>();
  for (const column of mapping.columns) {
    if (!column || typeof column !== "object") { errors.push("Invalid output field."); continue; }
    if (typeof column.id !== "string" || !/^[0-9a-f-]{36}$/i.test(column.id) || ids.has(column.id)) errors.push("Output field IDs must be unique.");
    ids.add(column.id);
    if (!Number.isInteger(column.order) || column.order < 1 || orders.has(column.order)) errors.push("Output field order must be unique positive numbers.");
    orders.add(column.order);
    const header = typeof column.header === "string" ? column.header.trim() : "";
    if (!header || header.length > 100 || headers.has(header.toLowerCase())) errors.push(`Invalid or duplicate output field: ${header}.`);
    headers.add(header.toLowerCase());
    if (column.method === "field") {
      if (!available.has(column.sourceCode)) errors.push(`Choose a supported source for ${header}.`);
    } else if (column.method === "fixed") {
      if (typeof column.fixedValue !== "string" || column.fixedValue.length > 500) errors.push(`Invalid fixed value for ${header}.`);
    } else if (column.method === "compose") {
      if (typeof column.expression !== "string" || !column.expression.trim() || column.expression.length > 500) errors.push(`Invalid composition for ${header}.`);
      else {
        const tokens = [...column.expression.matchAll(/\{([^{}]+)\}/g)];
        if (!tokens.length || tokens.some((match) => !available.has(match[1])) || /[{}]/.test(column.expression.replace(/\{[^{}]+\}/g, ""))) errors.push(`Use valid {source.code} tokens for ${header}.`);
      }
    } else if (column.method !== "manual") errors.push(`Invalid mapping method for ${header}.`);
  }
  return errors;
}

export function parseDataMapping(value: unknown): DataMapping | null {
  return validateDataMapping(value, true).length ? null : value as DataMapping;
}

const headers = ["Order", "Output Field", "Method", "ERP Source Code", "Fixed Value", "Composition"];

export function createMappingWorkbook(mapping: DataMapping): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Lighting ERP Data Mapping v1"], ["Dataset", mapping.dataset], ["Platform", mapping.platform], ["Export File Name", mapping.fileName], [], headers,
    ...mapping.columns.map((column) => [column.order, column.header, column.method, column.sourceCode, column.fixedValue, column.expression]),
  ]);
  sheet["!cols"] = [{ wch: 10 }, { wch: 36 }, { wch: 14 }, { wch: 38 }, { wch: 38 }, { wch: 70 }];
  return XLSX.write({ SheetNames: ["Mapping"], Sheets: { Mapping: sheet } }, { bookType: "xlsx", type: "buffer" }) as Buffer;
}

export function parseMappingWorkbook(bytes: Buffer, target: DataMapping): DraftColumn[] {
  const workbook = XLSX.read(bytes, { type: "buffer", cellFormula: true, sheets: "Mapping" });
  const sheet = workbook.Sheets.Mapping;
  if (!sheet) throw new Error("The workbook needs a Mapping sheet.");
  const cell = (address: string) => { const item = sheet[address]; if (item?.f || item?.t === "e") throw new Error(`Formula or error cell ${address} is not allowed.`); return item?.v ?? ""; };
  if (cell("A1") !== "Lighting ERP Data Mapping v1" || cell("A2") !== "Dataset" || cell("A3") !== "Platform" || cell("A4") !== "Export File Name") throw new Error("Use the Lighting ERP mapping template.");
  if (cell("B2") !== target.dataset || String(cell("B3")) !== target.platform || String(cell("B4")) !== target.fileName) throw new Error("Workbook dataset, platform, or export file name does not match this mapping.");
  if (headers.some((header, index) => cell(`${String.fromCharCode(65 + index)}6`) !== header)) throw new Error("Mapping column headers do not match the template.");
  const last = XLSX.utils.decode_range(sheet["!ref"] ?? "A1").e.r + 1;
  if (last > 256) throw new Error("A mapping can have at most 250 output fields.");
  const columns: DraftColumn[] = [];
  for (let row = 7; row <= last; row += 1) {
    if (!String(cell(`B${row}`)).trim()) continue;
    columns.push({ id: crypto.randomUUID(), order: Number(cell(`A${row}`)), header: String(cell(`B${row}`)).trim(), method: String(cell(`C${row}`)) as DraftColumn["method"], sourceCode: String(cell(`D${row}`)), fixedValue: String(cell(`E${row}`)), expression: String(cell(`F${row}`)) });
  }
  const errors = validateDataMapping({ ...target, columns });
  if (errors.length) throw new Error(errors[0]);
  return columns;
}
