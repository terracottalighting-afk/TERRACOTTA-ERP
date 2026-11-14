import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { OverallInspectionReport } from "@/lib/inspection-report";
import { reportCss } from "./inspection-report-document";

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
        <div><dt>Total SKU Items Inspected</dt><dd>{report.inspectedSkuCount}</dd></div>
        <div><dt>PO SKUs Not Inspected Yet</dt><dd>{report.notInspectedSkuCount}</dd></div>
      </dl>
    </header>
    <section className="inspection-report-section">
      <h2>Inspected SKU Summary</h2>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-overall-summary">
        <thead><tr><th>SKU</th><th>Total in PO</th><th>Total Sampled</th><th>Areas Passed</th><th>Areas Failed</th><th>Overall Status</th></tr></thead>
        <tbody>{report.products.length ? report.products.map((product) => <tr key={product.lineId}>
          <td>{product.sku}</td><td>{numberFormatter.format(product.orderedQuantity)}</td><td>{product.sampledQuantity === null ? "Not recorded" : numberFormatter.format(product.sampledQuantity)}</td><td>{product.passedAreas}</td><td>{product.failedAreas}</td><td className="inspection-report-result" data-result={product.overall.toLowerCase()}>{product.overall}</td>
        </tr>) : <tr><td colSpan={6}>No SKU inspection results have been recorded.</td></tr>}</tbody>
      </table></div>
    </section>
    {report.products.map((product) => <section className="inspection-report-section inspection-report-sku-summary" key={product.lineId}>
      <h3>{product.sku} · {product.productName}</h3>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-summary">
        <thead><tr><th>Inspection Area</th><th>Total Inspection Points</th><th>Inspected Num</th><th>Passed Num</th><th>Failed Num</th><th>Overall</th></tr></thead>
        <tbody>{product.areas.map((area) => <tr key={area.id}>
          <td>{area.name}</td><td>{area.summary.total}</td><td>{area.summary.inspected}</td><td>{area.summary.passed}</td><td>{area.summary.failed}</td><td className="inspection-report-result" data-result={area.summary.overall.toLowerCase()}>{area.summary.overall}</td>
        </tr>)}</tbody>
      </table></div>
    </section>)}
  </article>;
}
