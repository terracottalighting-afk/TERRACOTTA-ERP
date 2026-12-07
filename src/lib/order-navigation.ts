const listKeys = [
  "module", "order_status", "order_shipping_status", "order_customer", "order_ready", "order_backorder",
  "order_summary", "order_advanced", "order_page_size", "order_q", "order_customer_name", "order_date_from",
  "order_date_to", "order_sku", "order_territory", "order_rep", "order_page", "order_sort", "order_dir",
] as const;

export function orderListState(value?: string) {
  if (!value || typeof value !== "string") return undefined;
  const input = new URLSearchParams(value);
  const listModule = input.get("module");
  if (listModule !== "orders" && listModule !== "quotes") return undefined;
  const output = new URLSearchParams();
  for (const key of listKeys) {
    const stored = input.get(key);
    if (stored) output.set(key, stored);
  }
  return output.toString();
}

export function orderListHref(state: string | undefined, isQuote = false) {
  return "/?" + (orderListState(state) ?? (isQuote ? "module=quotes" : "module=orders"));
}

export function withOrderNavigation(href: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams(href.slice(2));
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  return "/?" + query.toString();
}

export function orderDetailHref(orderId: string, state?: string, tab?: string, returnCustomerId?: string) {
  return withOrderNavigation("/?module=orders", {
    order: orderId,
    order_tab: tab === "shipments" || tab === "rga" || tab === "profile" ? tab : undefined,
    order_list: orderListState(state),
    return_customer: returnCustomerId,
  });
}
