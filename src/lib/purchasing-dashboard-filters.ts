export function isIncomingContainer(container: { loaded_date: string | null; container_status: string }) {
  return Boolean(container.loaded_date)
    && !["draft", "booked", "delivered", "delivered_with_exceptions", "cancelled", "closed"].includes(container.container_status);
}

export function isActivePurchaseOrder(order: { status: string; vendor_confirmed_at: string | null; loading: { ordered: number; exited: number } }) {
  const inProduction = order.status === "in_production" || (order.status === "open" && Boolean(order.vendor_confirmed_at));
  return inProduction && order.loading.ordered > order.loading.exited;
}
