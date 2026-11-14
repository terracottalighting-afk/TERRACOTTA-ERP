export type ProductExportFilters = {
  brandId?: string;
  status: "all" | "pending" | "active" | "inactive" | "discontinued" | "deleted";
  sellable: "all" | "yes" | "no";
  ecommerceOnly: "all" | "yes" | "no";
};

const statuses = new Set(["all", "pending", "active", "inactive", "discontinued", "deleted"]);
const binaryChoices = new Set(["all", "yes", "no"]);

export function parseProductExportFilters(params: URLSearchParams): ProductExportFilters {
  const brandId = params.get("brand_id")?.trim() || undefined;
  const status = params.get("status") || "active";
  const sellable = params.get("sellable") || "all";
  const ecommerceOnly = params.get("ecommerce_only") || "all";
  if (brandId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(brandId)) {
    throw new Error("Choose a valid brand.");
  }
  if (!statuses.has(status) || !binaryChoices.has(sellable) || !binaryChoices.has(ecommerceOnly)) {
    throw new Error("Choose valid product export filters.");
  }
  return { brandId, status, sellable, ecommerceOnly } as ProductExportFilters;
}
