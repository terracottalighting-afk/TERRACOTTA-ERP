import { XO_SOURCE_CODES, type XoMapping } from "@/lib/xo-logic-mapping";

export const XO_PRODUCT_DRAFT_KEY = "export_mapping_draft:xo_logic:product";
export type ExportDataset = "product" | "customer" | "inventory";
export type DraftColumn = {
  id: string;
  order: number;
  header: string;
  method: "field" | "fixed" | "compose" | "manual";
  sourceCode: string;
  fixedValue: string;
  expression: string;
};
export type ExportMappingDraft = {
  platform: string;
  dataset: ExportDataset;
  version: number;
  updatedAt: string;
  columns: DraftColumn[];
};

export const productDraftSources = [...XO_SOURCE_CODES].sort().map((code) => ({ code, label: code.replaceAll(".", " / ").replaceAll("_", " ") }));

export function xoMappingToDraft(mapping: XoMapping): ExportMappingDraft {
  return {
    platform: "XO Logic", dataset: "product", version: 0, updatedAt: mapping.uploadedAt,
    columns: [...mapping.columns].sort((a, b) => a.order - b.order).map((column) => ({
      id: `00000000-0000-4000-8000-${column.order.toString(16).padStart(12, "0")}`, order: column.order, header: column.header,
      method: column.status === "Review" ? "manual" : column.sourceCode ? "field" : "fixed",
      sourceCode: column.sourceCode ?? "", fixedValue: String(column.fixedValue ?? ""), expression: "",
    })),
  };
}

export function validateExportMappingDraft(value: unknown): string[] {
  if (!value || typeof value !== "object") return ["Invalid mapping draft."];
  const draft = value as ExportMappingDraft;
  if (draft.platform !== "XO Logic" || draft.dataset !== "product" || !Array.isArray(draft.columns) || draft.columns.length < 1 || draft.columns.length > 250) return ["Invalid XO Product mapping draft."];
  const errors: string[] = [];
  const headers = new Set<string>();
  const orders = new Set<number>();
  const ids = new Set<string>();
  for (const column of draft.columns) {
    if (!column || typeof column !== "object" || typeof column.id !== "string" || !/^[0-9a-f-]{36}$/i.test(column.id)) { errors.push("Invalid column identifier."); continue; }
    if (ids.has(column.id)) errors.push("Duplicate column identifier.");
    ids.add(column.id);
    if (!Number.isInteger(column.order) || column.order < 1 || orders.has(column.order)) errors.push(`Invalid order for ${column.header}.`);
    orders.add(column.order);
    const header = typeof column.header === "string" ? column.header.trim() : "";
    if (!header || header.length > 100 || headers.has(header.toLowerCase())) errors.push(`Invalid or duplicate output field: ${header}.`);
    headers.add(header.toLowerCase());
    if (column.method === "field") {
      if (typeof column.sourceCode !== "string" || !XO_SOURCE_CODES.has(column.sourceCode)) errors.push(`Choose a supported ERP field for ${column.header}.`);
    } else if (column.method === "fixed") {
      if (typeof column.fixedValue !== "string" || column.fixedValue.length > 500) errors.push(`Invalid fixed value for ${column.header}.`);
    } else if (column.method === "compose") {
      if (typeof column.expression !== "string" || !column.expression.trim() || column.expression.length > 500) errors.push(`Enter a composition for ${column.header}.`);
      else {
        const tokens = [...column.expression.matchAll(/\{([^{}]+)\}/g)];
        if (!tokens.length || tokens.some((match) => !XO_SOURCE_CODES.has(match[1])) || /[{}]/.test(column.expression.replace(/\{[^{}]+\}/g, ""))) errors.push(`Use valid {ERP.field} tokens for ${column.header}.`);
      }
    } else if (column.method !== "manual") errors.push(`Invalid mapping method for ${column.header}.`);
  }
  return errors;
}

export function parseExportMappingDraft(value: unknown): ExportMappingDraft | null {
  if (validateExportMappingDraft(value).length) return null;
  return value as ExportMappingDraft;
}
