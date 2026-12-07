import { normalizeRowsPerPage, requestedPageNumber } from "./list-pagination";

const locationFilterKeys = ["inventory_q", "inventory_aisle", "inventory_section", "inventory_brand"] as const;
const productFilterKeys = ["inventory_category", "inventory_subcategory", "inventory_boxes"] as const;
const listPreferenceKeys = ["inventory_page", "inventory_page_size", "inventory_sort"] as const;

export const WAREHOUSE_LIST_STATE_KEYS = [...locationFilterKeys, ...productFilterKeys, ...listPreferenceKeys];

export function warehouseListFilters(view: string | null): readonly (typeof WAREHOUSE_LIST_STATE_KEYS)[number][] {
  if (view === "inventory" || view === "sku_inventory" || view === "incomplete_sets") return [...locationFilterKeys, ...productFilterKeys];
  if (view === "parts_inventory") return locationFilterKeys;
  if (view === "quarantine" || view === "demolished" || view === "parts_quarantine" || view === "parts_demolished") return ["inventory_q"] as const;
  return [];
}

export function warehouseListStateKeys(view: string | null) {
  const filters = warehouseListFilters(view);
  if (filters.includes("inventory_aisle")) return [...filters, ...listPreferenceKeys];
  return filters.length ? [...filters, "inventory_page", "inventory_page_size"] as const : filters;
}

export const WAREHOUSE_BOX_COUNT_OPTIONS = ["all", "1", "2", "3", "4", "5"] as const;

export function readWarehouseInventoryState(params: Pick<URLSearchParams, "get">) {
  const requestedBoxCount = params.get("inventory_boxes");
  return {
    warehouseId: params.get("warehouse_id") ?? "",
    search: params.get("inventory_q") ?? "",
    aisleId: params.get("inventory_aisle") ?? "",
    sectionId: params.get("inventory_section") ?? "",
    brandId: params.get("inventory_brand") ?? "",
    categoryId: params.get("inventory_category") ?? "",
    subcategoryId: params.get("inventory_subcategory") ?? "",
    boxCount: WAREHOUSE_BOX_COUNT_OPTIONS.find((option) => option === requestedBoxCount),
    page: requestedPageNumber(params.get("inventory_page") ?? undefined),
    pageSize: normalizeRowsPerPage(params.get("inventory_page_size") ?? undefined),
    descending: params.get("inventory_sort") === "sku_desc",
  };
}

export function warehouseInventoryReturnState(value?: string) {
  if (typeof value !== "string" || !value) return undefined;
  const input = new URLSearchParams(value);
  const tab = input.get("warehouse_tab");
  if (input.get("module") !== "warehouse" || !tab || !warehouseListFilters(tab).length) return undefined;

  const output = new URLSearchParams({ module: "warehouse", warehouse_tab: tab === "sku_inventory" ? "inventory" : tab });
  for (const key of ["warehouse_id", ...warehouseListFilters(tab)]) {
    if (tab === "sku_inventory" && (key === "inventory_aisle" || key === "inventory_section")) continue;
    if (key === "inventory_boxes") continue;
    const setting = input.get(key);
    if (setting) output.set(key, setting);
  }
  const keys = warehouseListStateKeys(tab);
  const { page, pageSize, descending, boxCount } = readWarehouseInventoryState(input);
  if (keys.includes("inventory_page") && page !== 1) output.set("inventory_page", String(page));
  if (keys.includes("inventory_page_size") && pageSize !== 10) output.set("inventory_page_size", String(pageSize));
  if (keys.includes("inventory_sort") && descending) output.set("inventory_sort", "sku_desc");
  if (keys.includes("inventory_boxes") && boxCount) output.set("inventory_boxes", boxCount);
  return output.toString();
}

export function warehouseProductsReturnState(value?: string) {
  const state = warehouseInventoryReturnState(value);
  if (!state) return undefined;
  const view = new URLSearchParams(state).get("warehouse_tab");
  return view === "inventory" || view === "incomplete_sets" || view === "quarantine" || view === "demolished" ? state : undefined;
}
