import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { InspectionReport, InspectionReportIssue } from "@/lib/inspection-report";
import { inspectionAreaProgressLabels, InspectionPointCounts } from "./inspection-point-summary";

const generatedAtFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium", timeStyle: "long", timeZone: "America/Chicago",
});

export const reportCss = `
  .inspection-report-document { background: #fff; border: 1px solid #d9dee3; color: #20262d; font-family: Arial, "Microsoft YaHei", sans-serif; margin: 0 auto; max-width: 1000px; padding: 32px; }
  .inspection-report-document * { box-sizing: border-box; }
  .inspection-report-document h1 { font-size: 26px; margin: 4px 0 8px; }
  .inspection-report-document h2 { font-size: 17px; margin: 0; }
  .inspection-report-document h3 { font-size: 15px; margin: 0 0 8px; }
  .inspection-report-eyebrow { color: #0f766e; font-size: 12px; font-weight: 700; text-transform: uppercase; }
  .inspection-report-header { border-bottom: 2px solid #0f766e; margin-bottom: 24px; padding-bottom: 18px; }
  .inspection-report-header p { color: #63707c; margin: 0; }
  .inspection-report-status { margin-top: 10px; padding: 7px 10px; border: 1px solid #d9dee3; border-radius: 4px; break-inside: avoid; }
  .inspection-report-status[data-preliminary] { background: #fbf5ea; border-color: #e2cfaa; }
  .inspection-report-status h2 { margin: 0 0 3px; font-size: 16px; }
  .inspection-report-status p { font-size: 12px; }
  .inspection-report-metadata { display: grid; gap: 10px 22px; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 18px 0 0; }
  .inspection-report-metadata div { min-width: 0; }
  .inspection-report-metadata dt { color: #63707c; font-size: 11px; font-weight: 700; margin-bottom: 3px; }
  .inspection-report-metadata dd { font-size: 13px; font-weight: 700; margin: 0; overflow-wrap: anywhere; }
  .inspection-report-section { margin-top: 24px; }
  .inspection-report-section > h2 { border-bottom: 1px solid #d9dee3; margin-bottom: 8px; padding-bottom: 8px; }
  .inspection-report-issues > h2 { break-after: avoid; }
  .inspection-report-issue { border: 1px solid #ddd5c8; border-radius: 5px; margin: 0 0 7px; padding: 8px 10px; font-size: 12px; overflow-wrap: anywhere; break-inside: avoid; }
  .inspection-report-issue-title { align-items: baseline; display: flex; flex-wrap: wrap; gap: 2px 12px; justify-content: space-between; margin-bottom: 4px; }
  .inspection-report-issue-title h3 { margin: 0; font-size: 13px; }
  .inspection-report-issue-area { color: #526170; font-size: 11px; }
  .inspection-report-issue-details { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 4px 12px; margin: 0; }
  .inspection-report-issue-details dt { color: #526170; font-size: 11px; font-weight: 700; }
  .inspection-report-issue-details dd { margin: 2px 0 5px; white-space: pre-wrap; }
  .inspection-report-issue-details dd:last-child { margin-bottom: 0; }
  .inspection-report-issue-details ul { padding-left: 16px; margin: 0; }
  @media screen and (max-width: 620px) { .inspection-report-issue-details { grid-template-columns: minmax(0, 1fr); } }
  .inspection-report-table { border-collapse: collapse; table-layout: fixed; width: 100%; }
  .inspection-report-table th, .inspection-report-table td { border-bottom: 1px solid #d9dee3; font-size: 11px; padding: 8px 7px; text-align: left; vertical-align: top; white-space: normal; overflow-wrap: anywhere; }
  .inspection-report-table th { background: #f4f6f7; color: #526170; font-size: 10px; }
  .inspection-report-summary th:first-child { width: 26%; }
  .inspection-report-summary th:last-child { width: 20%; }
  .inspection-report-summary th:not(:first-child), .inspection-report-summary td:not(:first-child) { text-align: center; }
  .inspection-report-table .inspection-report-follow-up { color: #526170; display: block; font-weight: normal; margin-top: 2px; }
  .inspection-report-overall-summary th:first-child { width: 16%; }
  .inspection-report-overall-summary th:last-child { width: 22%; }
  .inspection-report-overall-summary th:not(:first-child), .inspection-report-overall-summary td:not(:first-child) { text-align: center; }
  .inspection-report-sku-summary h3 { border-bottom: 1px solid #d9dee3; margin: 0 0 8px; padding-bottom: 8px; }
  .inspection-report-area { break-inside: avoid-page; margin-top: 22px; }
  .inspection-report-area h3 { background: #f4f6f7; border-bottom: 1px solid #d9dee3; padding: 9px; }
  .inspection-report-area-summary { color: #63707c; font-size: 11px; margin: 0 0 8px; }
  .inspection-report-points th:nth-child(1) { width: 27%; }
  .inspection-report-points th:nth-child(2) { width: 28%; }
  .inspection-report-points th:nth-child(3) { width: 27%; }
  .inspection-report-points th:nth-child(4) { width: 14%; }
  .inspection-report-points th:nth-child(5) { width: 10%; }
  .inspection-report-points tr[data-result="fail"] td { background: #fff1f0; }
  .inspection-report-points tr[data-result="fail"] td:first-child { border-left: 4px solid #b42318; }
  .inspection-report-table tr { break-inside: avoid; }
  .inspection-report-result { font-weight: 700; }
  .inspection-report-result[data-result="pass"], .inspection-report-result[data-result="passed"] { color: #16703c; }
  .inspection-report-result[data-result="failed"], .inspection-report-result[data-result="fail"], .inspection-report-result[data-result="action needed"] { color: #b42318; }
  @media (max-width: 700px) { .inspection-report-document { padding: 18px; } .inspection-report-metadata { grid-template-columns: repeat(2, minmax(0, 1fr)); } .inspection-report-table { min-width: 620px; } .inspection-report-table-wrap { overflow-x: auto; } }
  @media print {
    @page { size: A4 landscape; margin: 12mm; }
    .inspection-report-document { border: 0; max-width: none; padding: 0; }
    .inspection-report-status { print-color-adjust: exact; }
    .inspection-report-table { min-width: 0; }
    .inspection-report-area { break-inside: auto; }
    .inspection-report-area h3, .inspection-report-area-summary, .inspection-report-table thead { break-after: avoid; }
    .inspection-report-points th:nth-child(1) { width: 23%; }
    .inspection-report-points th:nth-child(2) { width: 36%; }
    .inspection-report-points th:nth-child(3) { width: 17%; }
    .inspection-report-points th:nth-child(4) { width: 14%; }
    .inspection-report-points th:nth-child(5) { width: 10%; }
  }
`;

export function InspectionReportDocument({ report, revision, generatedAt }: {
  report: InspectionReport;
  revision: string;
  generatedAt: string;
}) {
  const preliminary = !report.finalizedAt;
  const { overall, incomplete } = report.summary;
  const unconfirmedCount = report.areas.reduce((total, area) => total + area.unconfirmedCount, 0);
  const outcome = overall === "Failed" ? (preliminary ? "Failed · Inspection incomplete" : "Failed")
    : overall === "Pass" && !incomplete && !unconfirmedCount ? (preliminary ? "Checklist passed · Awaiting finalization" : "Passed")
    : "Inspection incomplete";
  return <article className="inspection-report-document" data-report-revision={revision}>
    <style>{reportCss}</style>
    <header className="inspection-report-header">
      <span className="inspection-report-eyebrow">Ex-Factory QA</span>
      <h1>Inspection Report</h1>
      <p>{report.sku} · {report.productName} · {report.inspectionNumber}</p>
      <section className="inspection-report-status" aria-label="Inspection status" data-preliminary={preliminary || undefined}>
        <h2>{preliminary ? "Preliminary — inspection incomplete" : `Final result · ${outcome}`}</h2>
        {preliminary ? <strong className="inspection-report-result" data-result={overall.toLowerCase()}>{outcome}</strong> : null}
        <p><InspectionPointCounts summary={report.summary} /></p>
        {unconfirmedCount ? <p>{unconfirmedCount} {unconfirmedCount === 1 ? "point needs" : "points need"} SKU applicability verification.</p> : null}
      </section>
      <dl className="inspection-report-metadata">
        <div><dt>Vendor Name</dt><dd>{report.vendorName}</dd></div>
        <div><dt>PO Number</dt><dd>{report.poNumber}</dd></div>
        <div><dt>Product SKU</dt><dd>{report.sku}</dd></div>
        <div><dt>Units Ordered</dt><dd>{numberFormatter.format(report.orderedQuantity)}</dd></div>
        <div><dt>Physical Units Sampled</dt><dd>{report.sampledQuantity === null ? "Sample quantity not recorded" : numberFormatter.format(report.sampledQuantity)}</dd></div>
        <div><dt>Inspection Date</dt><dd>{report.inspectionDate ? dateLabel(report.inspectionDate) : "Not recorded"}</dd></div>
        <div><dt>Finalization</dt><dd>{report.finalizedAt ? `Finalized ${dateLabel(report.finalizedAt)}` : "Not finalized"}</dd></div>
        <div><dt>Report Generated</dt><dd><time dateTime={generatedAt}>{generatedAtFormat.format(new Date(generatedAt))}</time></dd></div>
      </dl>
    </header>
    <section className="inspection-report-section">
      <h2>Inspection Summary</h2>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-summary">
        <thead><tr><th>Inspection Area</th><th>Applicable Points</th><th>Initial Checks Recorded</th><th>Initial Checks Pending</th><th>Points Passed</th><th>Unresolved Failures</th><th>Result and Follow-up</th></tr></thead>
        <tbody>{report.areas.map((area) => {
          const { followUp } = inspectionAreaProgressLabels(area);
          return <tr key={area.id}>
            <td>{area.name}</td><td>{area.summary.total}</td><td>{area.initialRecorded}</td><td>{area.summary.total - area.initialRecorded}</td>
            <td>{area.summary.passed}</td><td>{area.summary.failed}</td>
            <td className="inspection-report-result" data-result={area.status.toLowerCase()}>
              {area.status}
              {followUp.map((label) => <span className="inspection-report-follow-up" key={label}>{label}</span>)}
            </td>
          </tr>;
        })}</tbody>
      </table></div>
    </section>
    <section className="inspection-report-section inspection-report-issues" aria-labelledby="inspection-report-issues-heading">
      <h2 id="inspection-report-issues-heading">Issues requiring action</h2>
      {report.issues.length ? report.issues.map((issue) => <InspectionReportIssueCard issue={issue} key={issue.id} />)
        : <p className="inspection-report-area-summary">No unresolved inspection failures.</p>}
    </section>
    {report.areas.map((area) => {
      const { initial, followUp } = inspectionAreaProgressLabels(area);
      return <section className="inspection-report-area" key={area.id}>
      <h3>{area.name}</h3>
      <p className="inspection-report-area-summary">
        {area.id !== "legacy-rounds" ? `${[initial, ...followUp].join(" · ")} · ` : ""}
        <strong className="inspection-report-result" data-result={area.status.toLowerCase()}>{area.status}</strong>
      </p>
      <div className="inspection-report-table-wrap"><table className="inspection-report-table inspection-report-points">
        <thead><tr><th>Inspection Point</th><th>Expected Value or Result</th><th>Observed Result</th><th>Round</th><th>Result</th></tr></thead>
        <tbody>{area.points.map((point) => <tr data-result={point.status === "FAIL" ? "fail" : undefined} key={`${point.id}-${point.round}`}><td>{point.name}</td><td>{point.expected || "Not set"}</td><td>{point.observed || "No result recorded"}</td><td>{point.round > 1 ? `Retest — Round ${point.round}` : "Round 1"}</td><td className="inspection-report-result" data-result={point.status.toLowerCase()}>{point.status}</td></tr>)}</tbody>
      </table></div>
    </section>;
    })}
  </article>;
}

function InspectionReportIssueCard({ issue }: { issue: InspectionReportIssue }) {
  return <section className="inspection-report-issue">
    <header className="inspection-report-issue-title">
      <div><div className="inspection-report-issue-area">{issue.area}</div><h3>{issue.point}</h3></div>
      <strong>{issue.retestStatus}</strong>
    </header>
    <dl className="inspection-report-issue-details">
      <div>
        <dt>Round {issue.failedRound} result and observation</dt>
        <dd><strong className="inspection-report-result" data-result="fail">Fail</strong> · {issue.observation?.trim() || "No observation recorded"}</dd>
        <dt>Evidence</dt>
        <dd><ul>{issue.evidence.map((round) => <li key={round.round}>
          Round {round.round} · {round.files.length ? `${round.files.length} attached · ${round.files.join(", ")}`
            : round.missingRequired ? "Required photo missing" : "No image attached"}
          {round.unavailable ? " · Evidence file unavailable" : ""}
        </li>)}</ul></dd>
      </div>
      <div>
        {issue.correctiveAction?.trim() || issue.responsiblePerson?.trim() ? <>
          <dt>Corrective action</dt><dd>{issue.correctiveAction?.trim() || "Action needed"}</dd>
          <dt>Responsible person</dt><dd>{issue.responsiblePerson?.trim() || "Unassigned"}</dd>
        </> : <>
          <dt>Correction and responsibility</dt><dd>No corrective action or responsible person recorded.</dd>
        </>}
      </div>
    </dl>
  </section>;
}
