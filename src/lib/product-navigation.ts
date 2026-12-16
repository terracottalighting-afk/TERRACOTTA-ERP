import { warehouseInventoryReturnState, warehouseProductsReturnState } from "./warehouse-inventory-navigation";

export const PRODUCT_LIST_KEYS = [
  "q", "advanced", "product_brand", "product_view", "product_metric",
  "product_category", "product_subcategory", "product_eligibility",
  "product_finish", "product_lights", "product_page", "product_page_size",
  "product_status", "product_style",
] as const;

export const PRODUCT_DETAIL_TABS = [
  { key: "profile", label: "Profile" },
  { key: "specs", label: "Specs" },
  { key: "packing", label: "Packing / Boxes" },
  { key: "images", label: "Images" },
  { key: "inventory", label: "Inventory / Locations" },
  { key: "demolished", label: "Damaged / Unsellable" },
  { key: "parts", label: "Parts" },
  { key: "documents", label: "Documents" },
  { key: "channel", label: "Channel Data" },
  { key: "vendors", label: "Vendors" },
] as const;

export type ProductTab = (typeof PRODUCT_DETAIL_TABS)[number]["key"];
export type ProductEditReturn = { listState?: string; tab?: ProductTab; warehouseReturn?: string };

export function productListState(value?: string) {
  if (typeof value !== "string") return undefined;
  const input = new URLSearchParams(value);
  const moduleName = input.get("module");
  if (moduleName !== "products" && moduleName !== "discontinued-products") return undefined;

  const output = new URLSearchParams({ module: moduleName });
  for (const key of PRODUCT_LIST_KEYS) {
    const setting = input.get(key);
    if (setting) output.set(key, setting);
  }
  return output.toString();
}

export function productListHref(state?: string) {
  return `/?${productListState(state) ?? "module=products"}`;
}

export function productDetailHref(productId: string, listState?: string, tab?: string, warehouseReturn?: string) {
  const params = new URLSearchParams({ module: "products", product: productId });
  if (listState) params.set("product_list", listState);
  if (tab) params.set("product_tab", tab);
  if (warehouseReturn) params.set("warehouse_return", warehouseReturn);
  return `/?${params}`;
}

export function linkedPartHref(partId: string, parent: { productId: string; listState?: string }, tab?: string) {
  const params = new URLSearchParams({ module: "product-parts", part: partId, product_parent: parent.productId });
  if (parent.listState) params.set("product_list", parent.listState);
  if (tab) params.set("product_tab", tab);
  return `/?${params}`;
}

export function partDetailHref(partId: string, tab: string, warehouseReturn?: string) {
  const params = new URLSearchParams({ module: "product-parts", part: partId, product_tab: tab });
  if (warehouseReturn) params.set("warehouse_return", warehouseReturn);
  return `/?${params}`;
}

export type PartProfileReturn = { tab?: string; parentId?: string };

export const PART_DETAIL_TABS = [
  { key: "profile", label: "Profile" },
  { key: "images", label: "Images" },
  { key: "inventory", label: "Inventory / Locations" },
  { key: "parents", label: "Parent Products" },
] as const;

export function partEditorReturn(partId: string, context: ProductEditReturn, origin: PartProfileReturn) {
  const tab = PART_DETAIL_TABS.find(({ key }) => key === origin.tab) ?? PART_DETAIL_TABS[0];
  return {
    href: origin.parentId
      ? linkedPartHref(partId, { productId: origin.parentId, listState: context.listState }, tab.key)
      : partDetailHref(partId, tab.key, context.warehouseReturn),
    label: tab.key === "profile" ? "Part Profile" : tab.label,
  };
}

export function partPriceEditorHref(partId: string, context: ProductEditReturn, origin: PartProfileReturn) {
  return productEditHref("edit-part-price", partId, context, {
    product_tab: origin.tab ?? "profile",
    ...(origin.parentId ? { product_parent: origin.parentId } : {}),
  });
}

export function partParentEditorHref(partId: string, context: ProductEditReturn, parentId?: string) {
  const params = new URLSearchParams({ module: "edit-part-parents", part: partId });
  if (parentId) params.set("product_parent", parentId);
  if (context.listState) params.set("product_list", context.listState);
  if (context.warehouseReturn) params.set("warehouse_return", context.warehouseReturn);
  return `/?${params}`;
}

export function productEditReturn(listState?: string, tab?: string, warehouseReturn?: string): ProductEditReturn {
  return {
    listState: productListState(listState),
    tab: PRODUCT_DETAIL_TABS.find((item) => item.key === tab)?.key,
    warehouseReturn: warehouseInventoryReturnState(warehouseReturn),
  };
}

export function productEditReturnFromForm(form: FormData) {
  return productEditReturn(String(form.get("product_list") ?? ""), String(form.get("product_return_tab") ?? ""), String(form.get("warehouse_return") ?? ""));
}

export function productEditHref(module: string, productId: string, context: ProductEditReturn, options: Record<string, string> = {}) {
  const params = new URLSearchParams({ module, product: productId, ...options });
  if (context.listState) params.set("product_list", context.listState);
  if (context.tab) params.set("product_return_tab", context.tab);
  if (context.warehouseReturn) params.set("warehouse_return", context.warehouseReturn);
  return `/?${params}`;
}

export function productStockAndPartsHref(productId: string, setupFlow?: boolean) {
  return productEditHref("edit-product-inventory", productId, {}, setupFlow ? { setup: "product", setup_completed: "images" } : {});
}

export function productInventoryReviewHref(productId: string, context: ProductEditReturn, setupFlow = false) {
  const href = productDetailHref(productId, context.listState, "inventory", context.warehouseReturn);
  return setupFlow ? `${href}&setup=product` : href;
}

export function productEditorReturn(productId: string, context: ProductEditReturn, fallbackTab: ProductTab) {
  const tab = context.tab ?? fallbackTab;
  return {
    href: productDetailHref(productId, context.listState, tab, context.warehouseReturn),
    label: PRODUCT_DETAIL_TABS.find((item) => item.key === tab)?.label ?? "Product Detail",
  };
}

export function inventoryEditorReturn(productId: string, context: ProductEditReturn, returnToPart = false) {
  if (returnToPart) {
    return { href: partDetailHref(productId, "inventory", context.warehouseReturn), label: "Inventory / Locations" };
  }
  const warehouse = warehouseProductsReturnState(context.warehouseReturn);
  if (warehouse) {
    return { href: `/?${warehouse}&warehouse_restore_scroll=1`, label: "Warehouse Products" };
  }
  return productEditorReturn(productId, { ...context, tab: "inventory" }, "inventory");
}

