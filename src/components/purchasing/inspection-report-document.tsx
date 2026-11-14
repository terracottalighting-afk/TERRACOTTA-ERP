import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { InspectionReport } from "@/lib/inspection-report";

export const reportCss = `
  .inspection-report-document { background: #fff; border: 1px solid #d9dee3; color: #20262d; font-family: Arial, "Microsoft YaHei", sans-serif; margin: 0 auto; max-width: 1000px; padding: 32px; }
  .inspection-report-document * { box-sizing: border-box; }
  .inspection-report-document h1 { font-size: 26px; margin: 4px 0 8px; }
  .inspection-report-document h2 { font-size: 17px; margin: 0; }
  .inspection-report-document h3 { font-size: 15px; margin: 0 0 8px; }
  .inspection-report-eyebrow { color: #0f766e; font-size: 12px; font-weight: 700; text-transform: uppercase; }
  .inspection-report-header { border-bottom: 2px solid #0f766e; margin-bottom: 24px; padding-bottom: 18px; }
  .inspection-report-header p { color: #63707c; margin: 0; }
  .inspection-report-metadata { display: grid; gap: 10px 22px; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 18px 0 0; }
  .inspection-report-metadata div { min-width: 0; }
  .inspection-report-metadata dt { color: #63707c; font-size: 11px; font-weight: 700; margin-bottom: 3px; }
  .inspection-report-metadata dd { font-size: 13px; font-weight: 700; margin: 0; overflow-wrap: anywhere; }
  .inspection-report-section { margin-top: 24px; }
  .inspection-report-section > h2 { border-bottom: 1px solid #d9dee3; margin-bottom: 8px; padding-bottom: 8px; }
  .inspection-report-table { border-collapse: collapse; table-layout: fixed; width: 100%; }
  .inspection-report-table th, .inspection-report-table td { border-bottom: 1px solid #d9dee3; font-size: 11px; padding: 8px 7px; text-align: left; vertical-align: top; white-space: normal; overflow-wrap: anywhere; }
  .inspection-report-table th { background: #f4f6f7; color: #526170; font-size: 10px; }
  .inspection-report-summary th:first-child { width: 34%; }
  .inspection-report-summary th:not(:first-child), .inspection-report-summary td:not(:first-child) { text-align: center; }
  .inspection-report-overall-summary th:first-child { width: 24%; }
  .inspection-report-overall-summary th:not(:first-child), .inspection-report-overall-summary td:not(:first-child) { text-align: center; }
  .inspection-report-sku-summary h3 { border-bottom: 1px solid #d9dee3; margin: 0 0 8px; padding-bottom: 8px; }
  .inspection-report-area { break-inside: avoid-page; margin-top: 22px; }
  .inspection-report-area h3 { background: #f4f6f7; border-bottom: 1px solid #d9dee3; padding: 9px; }
  .inspection-report-area-summary { color: #63707c; font-size: 11px; margin: 0 0 8px; }
  .inspection-report-points th:nth-child(1) { width: 27%; }
  .inspection-report-points th:nth-child(2) { width: 28%; }
  .inspection-report-points th:nth-child(3) { width: 27%; }
  .inspection-report-points th:nth-child(4) { width: 8%; }
  .inspection-report-points th:nth-child(5) { width: 10%; }
  .inspection-report-points tr[data-result="fail"] td { background: #fff1f0; }
  .inspection-report-points tr[data-result="fail"] td:first-child { border-left: 4px solid #b42318; }
  .inspection-report-table tr { break-inside: avoid; }
  .inspection-report-result { font-weight: 700; }
  .inspection-report-result[data-result="pass"] { color: #16703c; }
  .inspection-report-result[data-result="failed"], .inspection-report-result[data-result="fail"] { color: #b42318; }
  @media (max-width: 700px) { .inspection-report-document { padding: 18px; } .inspection-report-metadata { grid-template-columns: repeat(2, minmax(0, 1fr)); } .inspection-report-table { min-width: 620px; } .inspection-report-table-wrap { overflow-x: auto; } }
  @media print {
    @page { size: A4 landscape; margin: 12mm; }
    .inspection-report-document { border: 0; max-width: none; padding: 0; }
    .inspection-report-table { min-width: 0; }
    .inspection-report-area { break-inside: auto; }
    .inspection-report-points th:nth-child(1) { width: 23%; }
    .inspection-report-points th:nth-child(2) { width: 43%; }
    .inspection-report-points th:nth-child(3) { width: 17%; }
    .inspection-report-points th:nth-child(4) { width: 7%; }
    .inspection-report-points th:nth-child(5) { width: 10%; }
  }
`;

export function InspectionReportDocument({ report }: { report: InspectionReport }) {
  return <article className="inspection-report-document">
    <style>{reportCss}</style>
    <header className="inspection-report-header">
      <span className="inspection-report-eyebrow">Ex-Factory QA</span>
      <h1>Inspection Report</h1>
      <p>{report.sku} · {report.productName} · {report.inspectionNumber}</p>
      <dl className="inspection-report-metadata">
        <div><dt>Vendor Name</dt><dd>{report.vendorName}</dd></div>
        <div><dt>PO Number</dt><dd>{report.poNumber}</dd></div>
        <div><dt>Product SKU</dt><dd>{report.sku}</dd></div>
        <div><dt>Ordered Number</dt><dd>{numberFormatter.format(report.orderedQuantity)}</dd></div>
        <div><dt>Sampled Number for Inspection</dt><dd>{report.sampledQuantity === null ? "Not recorded" : numberFormatter.format(report.sampledQuantity)}</dd></div>
        <div><dt>Inspection Date</dt><dd>{report.inspectionDate ? dateLabel(report.inspectionDate) : "Not recorded"}</dd></div>
      </dl>
    </header>
    <section className="inspection-report-section">
      <h2>Inspection Summary</h2>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-summary">
        <thead><tr><th>Inspection Area</th><th>Total Points</th><th>Inspected</th><th>Passed</th><th>Failed</th><th>Overall</th></tr></thead>
        <tbody>{report.areas.map((area) => <tr key={area.id}><td>{area.name}</td><td>{area.summary.total}</td><td>{area.summary.inspected}</td><td>{area.summary.passed}</td><td>{area.summary.failed}</td><td className="inspection-report-result" data-result={area.summary.overall.toLowerCase()}>{area.summary.overall}</td></tr>)}</tbody>
      </table></div>
    </section>
    {report.areas.map((area) => <section className="inspection-report-area" key={area.id}>
      <h3>{area.name}</h3>
      <p className="inspection-report-area-summary">{area.summary.inspected} of {area.summary.total} inspected · {area.summary.passed} passed · {area.summary.failed} failed · Overall: <strong className="inspection-report-result" data-result={area.summary.overall.toLowerCase()}>{area.summary.overall}</strong></p>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-points">
        <thead><tr><th>Inspection Point</th><th>Expected Value or Result</th><th>Observed Result</th><th>Round</th><th>Result</th></tr></thead>
        <tbody>{area.points.map((point) => <tr data-result={point.status === "FAIL" ? "fail" : undefined} key={`${point.id}-${point.round}`}><td>{point.name}</td><td>{point.expected || "Not set"}</td><td>{point.observed || "Not inspected"}</td><td>{point.round}</td><td className="inspection-report-result" data-result={point.status.toLowerCase()}>{point.status}</td></tr>)}</tbody>
      </table></div>
    </section>)}
  </article>;
}
