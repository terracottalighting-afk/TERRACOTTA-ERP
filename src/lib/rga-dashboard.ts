export const RGA_STATUS_QUEUES = [
  { key: "all", label: "All RGAs" },
  { key: "pending", label: "Pending", statuses: ["draft", "pending_review"] },
  { key: "approved", label: "Approved", statuses: ["authorized", "awaiting_return", "received", "awaiting_credit_memo"] },
  { key: "closed", label: "Closed", statuses: ["resolved", "closed", "cancelled", "rejected"] },
] as const;

export const RGA_RESOLUTION_QUEUES = [
  { key: "credit-memo", label: "Credit Memo Pending", statuses: ["waiting_for_credit_memo"], resolution: "credit" },
  { key: "replacement-orders", label: "Replacement Pending", statuses: ["waiting_for_replacement_order", "replacement_order_created"], resolution: "replacement" },
] as const;

export const RGA_QUEUES = [...RGA_STATUS_QUEUES, ...RGA_RESOLUTION_QUEUES];

type RgaResolution = "credit" | "replacement";
type RgaSearchRow = {
  approved_resolution_type: RgaResolution | null;
  requested_resolution_type: RgaResolution;
  status: string;
  rga_number: string;
  customer_name_snapshot: string;
  original_customer_po_number_snapshot: string | null;
};

export function rgaResolutionType(row: Pick<RgaSearchRow, "approved_resolution_type" | "requested_resolution_type">) {
  return row.approved_resolution_type ?? row.requested_resolution_type;
}

export function canIssueRgaCredit(status: string, approved: RgaResolution | null, hasMemo: boolean, hasCreditLines: boolean) {
  return approved === "credit" && ["authorized", "awaiting_credit_memo"].includes(status) && !hasMemo && hasCreditLines;
}

export function canCreateRgaReplacement(status: string, approved: RgaResolution | null, hasOrder: boolean, hasReplacementLines: boolean) {
  return approved === "replacement" && ["authorized", "awaiting_return", "received"].includes(status) && !hasOrder && hasReplacementLines;
}

export function rgaDashboardStatus(status: string, approvedResolution: RgaResolution | null, hasCreditMemo: boolean, replacementOrderStatus?: string) {
  if (status !== "authorized") return status;
  if (approvedResolution === "credit") return hasCreditMemo ? "closed" : "waiting_for_credit_memo";
  if (approvedResolution !== "replacement") return status;
  if (!replacementOrderStatus) return "waiting_for_replacement_order";
  return ["partially_shipped", "shipped", "closed"].includes(replacementOrderStatus) ? "closed" : "replacement_order_created";
}

export function rgaResolutionMessage(status: string, approved: RgaResolution | null, records: {
  hasIssuedMemo: boolean;
  hasReplacementOrder: boolean;
  awaitingShipment: boolean;
}) {
  if (status === "draft" || status === "pending_review") return "Pending RGA review";
  if (status === "cancelled" || status === "rejected") return null;
  const completed = status === "closed" || status === "resolved";
  if (approved === "credit" && !records.hasIssuedMemo) {
    return completed ? "Review needed: no issued credit memo is linked." : "Credit memo pending";
  }
  if (approved === "replacement") {
    if (!records.hasReplacementOrder) {
      return completed ? "Review needed: no active replacement order is linked." : "Replacement order pending";
    }
    if (records.awaitingShipment) {
      return completed ? "Review needed: a linked replacement order has not shipped." : "Shipment pending";
    }
  }
  if (completed && !approved) return "Review needed: the approved resolution is missing.";
  return null;
}

export function rgaDashboardView<T extends RgaSearchRow>(rows: T[], queueKey?: string, resolution?: string, search?: string) {
  const selectedQueue = RGA_QUEUES.find((queue) => queue.key === queueKey) ?? RGA_STATUS_QUEUES[0];
  const selectedResolution = resolution === "credit" || resolution === "replacement" ? resolution : undefined;
  const query = search?.trim() ?? "";
  const searchTerm = query.toLowerCase();
  const matchesFilters = rows.filter((row) => {
    return (!selectedResolution || rgaResolutionType(row) === selectedResolution)
      && (!searchTerm || [row.rga_number, row.customer_name_snapshot, row.original_customer_po_number_snapshot]
        .some((value) => value?.toLowerCase().includes(searchTerm)));
  });
  const queueRows = new Map(RGA_QUEUES.map((queue) => [
    queue.key,
    matchesFilters.filter((row) => !("statuses" in queue) || (
      queue.statuses.some((status) => status === row.status)
      && (!("resolution" in queue) || row.approved_resolution_type === queue.resolution)
    )),
  ]));

  return { selectedQueue, selectedResolution, query, queueRows };
}
