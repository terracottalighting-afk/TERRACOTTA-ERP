export const RGA_HISTORY_FIELDS = {
  query: "rga_history_q",
  number: "rga_history_number",
  customer: "rga_history_customer",
  rga: "rga_history_rga",
  po: "rga_history_po",
  from: "rga_history_from",
  to: "rga_history_to",
  usage: "rga_history_usage",
  orderStatus: "rga_history_order_status",
  shipmentStatus: "rga_history_shipment_status",
} as const;

const dashboardKeys = ["rga_tab", "rga_order", "rga_q", "rga_resolution", "rga_page", "rga_page_size", ...Object.values(RGA_HISTORY_FIELDS)] as const;

export function rgaDashboardState(value?: string) {
  if (typeof value !== "string") return undefined;
  const input = new URLSearchParams(value);
  if (input.get("module") !== "rga") return undefined;
  const output = new URLSearchParams({ module: "rga" });
  for (const key of dashboardKeys) {
    const filter = input.get(key);
    if (filter) output.set(key, filter);
  }
  return output.toString();
}
