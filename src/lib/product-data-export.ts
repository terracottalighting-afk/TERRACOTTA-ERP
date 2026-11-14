export type ProductExportColumn = {
  id: string;
  sourceCode: string;
  header: string;
  order: number;
  required: boolean;
  fallback: string;
  custom: boolean;
};

export type ProductExportProfile = {
  id: string;
  name: string;
  sheetName: string;
  columns: ProductExportColumn[];
  version: number;
  updatedAt: string;
};

export type ProductExportSample = {
  id: string;
  sku: string;
  values: Record<string, string>;
};

export function parseProductExportProfile(value: unknown): ProductExportProfile | null {
  if (!value || typeof value !== "object") return null;
  const profile = value as Partial<ProductExportProfile>;
  if (typeof profile.id !== "string" || typeof profile.name !== "string" || typeof profile.sheetName !== "string" || !Array.isArray(profile.columns)) return null;
  const columns = profile.columns.filter((column): column is ProductExportColumn =>
    !!column && typeof column === "object" && typeof column.id === "string" && typeof column.sourceCode === "string" && typeof column.header === "string" && Number.isInteger(column.order) && typeof column.required === "boolean" && typeof column.fallback === "string" && typeof column.custom === "boolean");
  if (columns.length !== profile.columns.length) return null;
  return { id: profile.id, name: profile.name, sheetName: profile.sheetName, columns, version: Number(profile.version) || 1, updatedAt: typeof profile.updatedAt === "string" ? profile.updatedAt : "" };
}

export function validateProductExportProfile(profile: Pick<ProductExportProfile, "name" | "sheetName" | "columns">, sourceCodes: Set<string>): string[] {
  const errors: string[] = [];
  if (!profile.name.trim() || profile.name.length > 80) errors.push("Enter a platform name of 80 characters or fewer.");
  if (!profile.sheetName.trim() || profile.sheetName.length > 31 || /[\[\]:*?/\\]/.test(profile.sheetName)) errors.push("Enter an Excel sheet name of 1 to 31 characters without [ ] : * ? / or backslash.");
  if (!profile.columns.length) errors.push("Include at least one output column.");
  if (profile.columns.length > 250) errors.push("A platform sheet can contain at most 250 columns.");
  const ids = new Set<string>();
  const names = new Set<string>();
  const orders = new Set<number>();
  for (const column of profile.columns) {
    const name = column.header.trim().toLocaleLowerCase();
    if (!column.id || ids.has(column.id)) errors.push("Output columns must have unique IDs.");
    ids.add(column.id);
    if (!sourceCodes.has(column.sourceCode) && column.sourceCode !== "constant") errors.push(`Choose an available ERP attribute for ${column.header || "an output column"}.`);
    if (!name || column.header.length > 100) errors.push("Each included column needs an export name of 100 characters or fewer.");
    if (names.has(name)) errors.push(`Export column name "${column.header}" is used more than once.`);
    names.add(name);
    if (!Number.isInteger(column.order) || column.order < 1 || column.order > 250) errors.push("Order numbers must be whole numbers from 1 to 250.");
    if (orders.has(column.order)) errors.push(`Order number ${column.order} is used more than once.`);
    orders.add(column.order);
    if (column.sourceCode === "constant" && !column.fallback.trim()) errors.push(`Enter a fixed value for ${column.header || "an output column"}.`);
    if (column.fallback.length > 500) errors.push("Default or fixed values must be 500 characters or fewer.");
  }
  return [...new Set(errors)];
}

export function productExportPreview(columns: ProductExportColumn[], sample: ProductExportSample) {
  return [...columns].sort((a, b) => a.order - b.order).map((column) => {
    const sourceValue = column.sourceCode === "constant" ? "" : sample.values[column.sourceCode] ?? "";
    const value = sourceValue || column.fallback;
    return { header: column.header, value, missing: column.required && !value.trim() };
  });
}
