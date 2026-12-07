import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { OverallInspectionReport } from "@/lib/inspection-report";
import { reportCss } from "./inspection-report-document";
import { InspectionProductResult } from "./inspection-point-summary";

export function OverallInspectionReportDocument({ report }: { report: OverallInspectionReport }) {
  return <article className="inspection-report-document">
    <style>{reportCss}</style>
    <header className="inspection-report-header">
      <span className="inspection-report-eyebrow">Ex-Factory QA</span>
      <h1>Overall Inspection Report</h1>
      <dl className="inspection-report-metadata">
        <div><dt>Vendor Name</dt><dd>{report.vendorName}</dd></div>
        <div><dt>PO Number</dt><dd>{report.poNumber}</dd></div>
        <div><dt>Inspection Date</dt><dd>{report.inspectionDate ? dateLabel(report.inspectionDate) : "Not recorded"}</dd></div>
        <div><dt>PO Lines With Completed Points</dt><dd>{report.inspectedSkuCount}</dd></div>
        <div><dt>PO Lines Without Completed Points</dt><dd>{report.notInspectedSkuCount}</dd></div>
      </dl>
    </header>
    <section className="inspection-report-section">
      <h2>Product Line Inspection Summary</h2>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-overall-summary">
        <thead><tr><th>SKU</th><th>Units Ordered</th><th>Physical Units Sampled</th><th>Applicable Points</th><th>Points Completed</th><th>Points Pending</th><th>Points Passed</th><th>Points Failed</th><th>Inspection Status</th></tr></thead>
        <tbody>{report.products.length ? report.products.map((product) => <tr key={product.lineId}>
          <td>{product.sku}</td><td>{numberFormatter.format(product.orderedQuantity)}</td>
          <td>{product.sampledQuantity === null ? "Sample quantity not recorded" : numberFormatter.format(product.sampledQuantity)}</td>
          <td>{product.summary.total}</td><td>{product.summary.inspected}</td><td>{product.summary.pending}</td><td>{product.summary.passed}</td><td>{product.summary.failed}</td>
          <td><InspectionProductResult summary={product.summary} /></td>
        </tr>) : <tr><td colSpan={9}>No products have been added for inspection yet.</td></tr>}</tbody>
      </table></div>
    </section>
    {report.products.map((product) => <section className="inspection-report-section inspection-report-sku-summary" key={product.lineId}>
      <h3>{product.sku} · {product.productName}</h3>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-summary">
        <thead><tr><th>Inspection Area</th><th>Applicable Points</th><th>Points Completed</th><th>Points Pending</th><th>Points Passed</th><th>Points Failed</th><th>Result</th></tr></thead>
        <tbody>{product.areas.map((area) => <tr key={area.id}>
          <td>{area.name}</td><td>{area.summary.total}</td><td>{area.summary.inspected}</td><td>{area.summary.pending}</td><td>{area.summary.passed}</td><td>{area.summary.failed}</td><td className="inspection-report-result" data-result={area.summary.overall.toLowerCase()}>{area.summary.overall}</td>
        </tr>)}</tbody>
      </table></div>
    </section>)}
  </article>;
}
