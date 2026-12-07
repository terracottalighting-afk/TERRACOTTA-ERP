import type { PurchaseOrderQaStatus } from "./purchasing";

export const containerQaApprovalPermission = "purchasing.container.qa_exception.approve";

export type QaLoadingDecision = {
  container_id: string;
  po_line_id: string;
  decision: "override" | "resolve";
  qa_status: PurchaseOrderQaStatus;
  approved_quantity: number | string | null;
  reason: string;
  recorded_at: string;
};

export function approvedQaLoadingQuantity(decisions: QaLoadingDecision[], containerId: string, lineId: string, status: PurchaseOrderQaStatus) {
  return decisions.reduce((quantity, decision) => (
    decision.decision === "override" && decision.container_id === containerId && decision.po_line_id === lineId && decision.qa_status === status
      ? Math.max(quantity, Number(decision.approved_quantity)) : quantity
  ), 0);
}

export type QaLoadedLine = {
  id: string;
  vendor_purchase_order_line_id: string;
  quantity_packed: number;
  container: { id: string; container_number: string; loaded_date: string; actual_loading_date: string | null };
};
