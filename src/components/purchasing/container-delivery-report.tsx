import { dateLabel, numberFormatter } from "@/lib/formatters";
import { warehouseReceiptDateLabel } from "@/lib/container-schedule";

export type DeliveryReportLine = {
  id: string;
  vendor_name: string;
  sku: string;
  name: string;
  quantity_packed: number;
  quantity_received: number;
};

export type DeliveryReportException = {
  id: string;
  lineId: string;
  status: string;
  expected: number;
  delivered: number;
  deliveryDate: string;
  closedAt: string | null;
  closedBy: string | null;
  resolutionNote: string | null;
};

export function ContainerDeliveryReport({ completedAt, completedBy, deliveryDate, exceptions, lines }: {
  completedAt: string | null;
  completedBy: string | null;
  deliveryDate: string | null;
  exceptions: DeliveryReportException[];
  lines: DeliveryReportLine[];
}) {
  const exceptionByLine = new Map(exceptions.map((exception) => [exception.lineId, exception]));
  const expectedUnits = lines.reduce((total, line) => total + line.quantity_packed, 0);
  const deliveredUnits = lines.reduce((total, line) => total + line.quantity_received, 0);

  return <article className="data-section" role="tabpanel">
    <div className="section-title warehouse-delivery-title">
      <h3>Delivery Report</h3>
      <span>{completedAt ? "Quantity Reconciliation Complete" : "Receiving in progress"}</span>
    </div>
    <dl className="warehouse-delivery-summary">
      <div><dt>{warehouseReceiptDateLabel}</dt><dd>{dateLabel(deliveryDate)}</dd></div>
      <div><dt>Completed By</dt><dd>{completedBy ?? "Not completed"}</dd></div>
      <div><dt>Expected Units</dt><dd>{numberFormatter.format(expectedUnits)}</dd></div>
      <div><dt>Delivered Units</dt><dd>{numberFormatter.format(deliveredUnits)}</dd></div>
      <div><dt>Quantity Exceptions</dt><dd>{numberFormatter.format(exceptions.length)}</dd></div>
    </dl>
    {lines.length ? <div className="table-wrap"><table><thead><tr><th>Vendor</th><th>SKU</th><th>Product</th><th>Expected</th><th>Delivered</th><th>Difference</th><th>Exception Status</th></tr></thead><tbody>{lines.map((line) => { const exception = exceptionByLine.get(line.id); return <tr key={line.id}><td>{line.vendor_name}</td><td>{line.sku}</td><td>{line.name}</td><td>{numberFormatter.format(line.quantity_packed)}</td><td>{numberFormatter.format(line.quantity_received)}</td><td>{numberFormatter.format(line.quantity_received - line.quantity_packed)}</td><td>{exception ? exception.status === "closed" ? `Closed${exception.resolutionNote ? `: ${exception.resolutionNote}` : ""}` : "Open" : completedAt ? "Matched" : "Pending"}</td></tr>; })}</tbody></table></div> : <p className="fieldset-note">No products were loaded into this container.</p>}
  </article>;
}
