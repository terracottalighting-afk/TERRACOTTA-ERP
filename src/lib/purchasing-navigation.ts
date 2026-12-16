import type { ContainerScheduleField } from "./container-schedule";

const purchasingListKeys = [
  "purchasing_tab", "purchasing_po_status", "purchasing_po_q", "purchasing_po_page", "purchasing_po_page_size", "purchasing_container_status", "purchasing_container_q", "purchasing_invoice_status",
  "purchasing_vendor_status", "purchasing_vendor_q", "purchasing_report", "purchasing_report_from", "purchasing_report_to",
  "purchasing_product_from", "purchasing_product_to", "purchasing_product_sort", "purchasing_product_q",
] as const;
const vendorTabs = new Set(["profile", "terms", "products", "purchase-orders", "containers", "invoices", "credit-demands", "balance"]);
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export function purchasingListState(value?: string) {
  if (!value || typeof value !== "string" || value.length > 2500) return undefined;
  const input = new URLSearchParams(value.replace(/^\/\?/, ""));
  if (input.get("module") !== "purchasing") return undefined;
  const state = new URLSearchParams({ module: "purchasing" });
  for (const key of purchasingListKeys) {
    const filter = input.get(key);
    if (filter) state.set(key, filter.slice(0, 250));
  }
  return state.toString();
}

export function purchasingReturnState(value?: string) {
  const list = purchasingListState(value);
  if (list || !value || typeof value !== "string" || value.length > 3000) return list;
  const input = new URLSearchParams(value.replace(/^\/\?/, ""));
  const po=input.get("purchase_order"), section=input.get("po_tab");
  if(input.get("module")==="vendor-purchase-order" && po && uuid.test(po) && section && ["containers","ex_factory_qa","profile","order_products","batches","history","receiving"].includes(section)){
    const state=new URLSearchParams({module:"vendor-purchase-order",purchase_order:po,po_tab:section});
    const prior=input.get("purchasing_return");
    if(prior && ["vendor","purchasing"].includes(new URLSearchParams(prior).get("module")??"")){
      const safe=purchasingReturnState(prior);
      if(safe)state.set("purchasing_return",safe);
    }
    return state.toString();
  }
  const vendor = input.get("vendor");
  const tab = input.get("vendor_tab");
  if (input.get("module") !== "vendor" || !vendor || !uuid.test(vendor) || !tab || !vendorTabs.has(tab)) return undefined;
  const state = new URLSearchParams({ module: "vendor", vendor, vendor_tab: tab });
  const vendorOrigin = purchasingListState(input.get("purchasing_return") ?? undefined);
  if (vendorOrigin) state.set("purchasing_return", vendorOrigin);
  return state.toString();
}

export function withPurchasingReturn(href: string, origin?: string) {
  const state = purchasingReturnState(origin);
  if (!state) return href;
  const [path, hash] = href.split("#", 2);
  const query = new URLSearchParams(path.slice(2));
  query.set("purchasing_return", state);
  return `/?${query}${hash ? `#${hash}` : ""}`;
}

export function vendorPurchasingHref(vendor: string, tab = "profile", origin?: string) {
  return withPurchasingReturn(`/?${new URLSearchParams({ module: "vendor", vendor, vendor_tab: tab })}`, purchasingListState(origin));
}

export function purchasingBackHref(origin: string | undefined, fallback: "vendors" | "purchase-orders" | "containers") {
  return `/?${purchasingReturnState(origin) ?? `module=purchasing&purchasing_tab=${fallback}`}`;
}

const containerTabs = new Set(["profile", "products", "delivery_report", "documents", "vendor_invoices", "service_invoices", "credit_demands"]);

export function containerDetailHref(containerId: string, tab?: string, origin?: string) {
  const query = new URLSearchParams({ module: "container-detail", container: containerId, container_tab: tab && containerTabs.has(tab) ? tab : "products" });
  return withPurchasingReturn(`/?${query}`, origin);
}

export function containerScheduleEditHref(containerId: string, origin?: string, field?: ContainerScheduleField) {
  const query = new URLSearchParams({ module: "container", container: containerId, container_edit_mode: "1", container_edit: "schedule" });
  return withPurchasingReturn(`/?${query}${field ? `#container-${field}` : ""}`, origin);
}

