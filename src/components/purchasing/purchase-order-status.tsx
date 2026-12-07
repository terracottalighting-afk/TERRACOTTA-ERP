import { dateLabel, numberFormatter } from "@/lib/formatters";
import { containerDetailHref } from "@/lib/purchasing-navigation";
import type { QaLoadedLine, QaLoadingDecision } from "@/lib/container-qa-exceptions";
import { poLoadingSummary } from "@/lib/po-loading";
import type { PurchaseOrderQaStatus } from "@/lib/purchasing";

const statusLabel = (status: string) => ({
  draft: "Draft",
  ready_for_review: "Ready for Review",
  for_vendor_confirmation: "For Vendor Confirmation",
  in_production: "In Production",
  closed: "Closed",
}[status] ?? status.replaceAll("_", " "));

export type PurchaseOrderWorkflow = {
  lines: {
    id: string;
    sku: string;
    production_status: string;
    quantity_ordered: number;
    quantity_exited_factory: number;
    qa_status: PurchaseOrderQaStatus;
  }[];
  inspectionRecorded: boolean;
  qaUnavailable: boolean;
  loadedLines?: QaLoadedLine[];
  decisions?: QaLoadingDecision[];
  firstResultDates?: Record<string, string>;
  purchasingOrigin?: string;
  resolution?: { purchaseOrderId: string; action: (formData: FormData) => Promise<void> };
};

type LoadingException = {
  line: PurchaseOrderWorkflow["lines"][number];
  index: number;
  shipment?: QaLoadedLine;
  override?: QaLoadingDecision;
  resolved?: QaLoadingDecision;
  firstResultAfterLoading?: string;
};

export function PurchaseOrderStatus({ status, workflow }: { status: string; workflow?: PurchaseOrderWorkflow }) {
  if (!workflow) return <div className="purchase-order-status" role="status"><span>Current Order Status</span><strong>{statusLabel(status)}</strong></div>;

  const { lines, inspectionRecorded, qaUnavailable, loadedLines = [], decisions = [], firstResultDates = {}, purchasingOrigin, resolution } = workflow;
  const loading = poLoadingSummary(lines);
  const activeLines = lines.filter((line) => line.production_status !== "cancelled");
  const passedLines = activeLines.filter((line) => line.qa_status === "pass").length;
  const hasFailedLine = activeLines.some((line) => line.qa_status === "failed");
  const exceptions = lines.flatMap<LoadingException>((line, index) => {
    if (line.quantity_exited_factory <= 0) return [];
    const shipments = loadedLines.filter((loaded) => loaded.vendor_purchase_order_line_id === line.id);
    if (!shipments.length && line.qa_status !== "pass") return [{ line, index }];
    return shipments.flatMap((shipment) => {
      const history = decisions.filter((entry) => entry.po_line_id === line.id && entry.container_id === shipment.container.id);
      const override = history.find((entry) => entry.decision === "override" && Number(entry.approved_quantity) >= Number(shipment.quantity_packed));
      const resolved = history.find((entry) => entry.decision === "resolve");
      const firstResult = firstResultDates[line.id];
      const loadingDate = shipment.container.actual_loading_date ?? shipment.container.loaded_date;
      const firstResultAfterLoading = firstResult && [loadingDate, shipment.container.loaded_date].every((date) => firstResult.slice(0, 10) > date)
        ? firstResult : undefined;
      if (line.qa_status === "pass" && !override && !resolved && !firstResultAfterLoading) return [];
      return [{ line, index, shipment, override, resolved, firstResultAfterLoading }];
    });
  });
  const qaStatus = qaUnavailable ? "Unavailable"
    : !activeLines.length ? "No products to inspect"
    : !inspectionRecorded ? "Not started"
    : passedLines === activeLines.length ? "Passed"
    : hasFailedLine ? "Failed" : "In progress";

  return (
    <section className="po-workflow-status" aria-label="Purchase order workflow">
      <dl>
        <div>
          <dt>PO Stage</dt>
          <dd>{statusLabel(status)}</dd>
          <small>{status === "closed" ? "The purchasing workflow is closed. Inspection results are tracked separately." : "Current stage of the purchasing workflow."}</small>
        </div>
        <div>
          <dt>Factory Loading</dt>
          <dd>{loading.status}</dd>
          <small>{numberFormatter.format(loading.exited)} of {numberFormatter.format(loading.ordered)} units recorded as loaded, excluding cancelled lines.</small>
        </div>
        <div>
          <dt>Ex-Factory QA</dt>
          <dd>{qaStatus}</dd>
          {!qaUnavailable && inspectionRecorded && activeLines.length > 0 ? <small>{numberFormatter.format(passedLines)} of {numberFormatter.format(activeLines.length)} product lines passed</small> : null}
          <small>Current recorded inspection results. Loading requires a QA Pass or a recorded, authorized override.</small>
        </div>
      </dl>
      {exceptions.length ? (
        <section className="po-workflow-exception" aria-label="QA loading exceptions">
          <strong>QA Loading Exceptions</strong>
          <ul>{exceptions.map(({ line, index, shipment, override, resolved, firstResultAfterLoading }) => {
            const currentPass = line.qa_status === "pass" && !qaUnavailable;
            return <li key={shipment?.id ?? line.id}>
              <strong>PO line {index + 1} · {line.sku}</strong>
              {" · "}<strong>{resolved || currentPass ? "Resolved" : "Unresolved"}</strong>
              {" · "}{qaUnavailable ? "QA results unavailable" : line.qa_status === "failed" ? "QA Failed" : currentPass ? "Current QA Pass" : "No recorded QA Pass"}
              {shipment ? <p>
                <a className="table-link" href={containerDetailHref(shipment.container.id, "products", purchasingOrigin)}>{shipment.container.container_number}</a>
                {" · "}{numberFormatter.format(Number(shipment.quantity_packed))} units
                {" · Actual loading: "}{dateLabel(shipment.container.actual_loading_date)}
                {" · Recorded Loaded date: "}{dateLabel(shipment.container.loaded_date)}
              </p> : <p>Loading date unavailable for this PO line.</p>}
              {firstResultAfterLoading ? <p>First recorded inspection result: {dateLabel(firstResultAfterLoading)}.</p> : null}
              {override ? <p>Loading override recorded {dateLabel(override.recorded_at)}: {override.reason}</p> : null}
              {resolved ? <p>Resolution recorded {dateLabel(resolved.recorded_at)}: {resolved.reason}</p> : null}
              {shipment && resolution && !resolved && !currentPass && !qaUnavailable ? (
                <details className="container-qa-override-form">
                  <summary>Record Exception Resolution</summary>
                  <form action={resolution.action}>
                    <input type="hidden" name="container_id" value={shipment.container.id} />
                    <input type="hidden" name="purchase_order_id" value={resolution.purchaseOrderId} />
                    <input type="hidden" name="purchase_order_line_id" value={line.id} />
                    <input type="hidden" name="decision" value="resolve" />
                    <label>Resolution notes<textarea name="reason" rows={2} maxLength={1000} required /></label>
                    <button className="small-action" type="submit">Save Resolution</button>
                  </form>
                </details>
              ) : null}
            </li>;
          })}</ul>
        </section>
      ) : null}
    </section>
  );
}
