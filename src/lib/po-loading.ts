export type PoLoadingLine = {
  vendor_purchase_order_id: string;
  quantity_ordered: number | string;
  quantity_exited_factory: number | string | null;
  production_status: string | null;
};

export function poLoadingSummary(lines: Omit<PoLoadingLine, "vendor_purchase_order_id">[]) {
  const active = lines.filter((line) => line.production_status !== "cancelled");
  const ordered = active.reduce((sum, line) => sum + Number(line.quantity_ordered), 0);
  const exited = active.reduce((sum, line) => sum + Number(line.quantity_exited_factory ?? 0), 0);
  const status = active.length > 0 && active.every((line) => Number(line.quantity_exited_factory ?? 0) >= Number(line.quantity_ordered))
    ? "Fully Loaded"
    : exited > 0 ? "Partially Loaded" : "Not Loaded";
  return { ordered, exited, status };
}
