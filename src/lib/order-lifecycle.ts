export type DerivedOrderStatus = "open" | "partially_shipped" | "pending_invoicing" | "partial_closed" | "closed";

export function deriveOrderLifecycleStatus({ invoiced, invoiceRequired, required, shipped }: { invoiced: number; invoiceRequired: boolean; required: number; shipped: number }): DerivedOrderStatus {
  const requiredQuantity = Math.max(0, required);
  const shippedQuantity = Math.max(0, shipped);
  const invoicedQuantity = Math.max(0, invoiced);
  if (shippedQuantity <= 0) return "open";
  if (shippedQuantity >= requiredQuantity) {
    return !invoiceRequired || invoicedQuantity >= requiredQuantity ? "closed" : "pending_invoicing";
  }
  if (!invoiceRequired) return "partially_shipped";
  return invoicedQuantity >= shippedQuantity ? "partial_closed" : "pending_invoicing";
}
