import { Fragment } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import { type VendorQaSnapshot, vendorQaGeneratedAt, vendorQaVersion } from "@/lib/vendor-qa-report-snapshot";
import { InspectionPointCounts } from "./inspection-point-summary";

const css = `
  .qa-vendor-document { background:#fff; color:#282522; font: 13px/1.35 Arial,"Microsoft YaHei",sans-serif; padding:26px; border:1px solid #ded7cc; width:100%; max-width:1100px; min-width:0; margin:14px auto 0; overflow-wrap:anywhere; }
  .qa-vendor-document * { box-sizing:border-box; }
  .qa-vendor-doc-header { border-bottom:2px solid #795830; margin-bottom:15px; padding-bottom:12px; }
  .qa-vendor-brand { color:#795830; font-size:12px; font-weight:700; display:flex; align-items:center; gap:12px; }
  .qa-vendor-logo { width:auto; max-width:148px; height:32px; object-fit:contain; }
  .qa-vendor-document h1 { margin:4px 0; font-size:26px; }
  .qa-vendor-document h2 { margin:0 0 6px; font-size:17px; }
  .qa-vendor-document h3 { margin:12px 0 4px; font-size:14px; }
  .qa-vendor-document p { margin:3px 0; }
  .qa-vendor-meta { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px 16px; margin:10px 0 0; }
  .qa-vendor-meta dt { color:#58636c; font-size:11px; font-weight:700; }
  .qa-vendor-meta dd { margin:2px 0 0; font-weight:700; }
  .qa-vendor-table-wrap { overflow-x:auto; }
  .qa-vendor-table { border-collapse:collapse; width:100%; }
  .qa-vendor-table th,.qa-vendor-table td { text-align:left; vertical-align:top; border-bottom:1px solid #ded7cc; padding:5px 6px; font-size:11px; }
  .qa-vendor-table th { background:#f5f1e9; color:#4f5b64; font-weight:700; }
  .qa-vendor-table .qa-number { text-align:right; font-variant-numeric:tabular-nums; }
  .qa-vendor-table .qa-ident { white-space:nowrap; }
  .qa-vendor-document h2,.qa-vendor-document h3,.qa-vendor-table thead { break-after:avoid; }
  .qa-vendor-product { margin-top:15px; border-top:1px solid #ded7cc; padding-top:10px; }
  .qa-vendor-product-intro { break-inside:avoid; break-after:avoid; }
  .qa-vendor-summary { display:block; color:#58636c; font-size:11px; }
  .qa-vendor-requirements { background:#fbf5ea; border:1px solid #ded7cc; margin:6px 0; padding:5px 8px; }
  .qa-vendor-requirements ul { margin:3px 0; padding-left:16px; }
  .qa-vendor-table tr:not(.qa-vendor-evidence-row) { break-inside:avoid; }
  .qa-vendor-table tr[data-result=fail] td { background:#fff4ef; }
  .qa-vendor-table thead { display:table-header-group; }
  .qa-vendor-evidence { display:flex; flex-wrap:wrap; gap:5px 12px; }
  .qa-vendor-evidence figure { width:128px; margin:3px 0; break-inside:avoid; }
  .qa-vendor-evidence img { display:block; width:128px; height:90px; object-fit:contain; background:#f7f5f0; border:1px solid #ded7cc; }
  .qa-vendor-evidence figcaption { color:#58636c; font-size:10px; margin-top:3px; }
  @media screen and (max-width:700px) { .qa-vendor-document { padding:14px; } .qa-vendor-meta{grid-template-columns:repeat(2,minmax(0,1fr));} .qa-vendor-table { min-width:580px; } }
  @page { size:A4 landscape; margin:12mm 11mm 15mm; @bottom-center { content:"Page " counter(page) " of " counter(pages); color:#58636c; font:9pt Arial,sans-serif; } }
  @media print {
    .qa-vendor-document { max-width:none; margin:0; padding:0; border:0; }
    .qa-vendor-table-wrap { overflow:visible; }
    .qa-vendor-table { min-width:0; }
    .qa-vendor-document { print-color-adjust:exact; -webkit-print-color-adjust:exact; }
  }
`;

export function VendorQaReportDocument({ report, imageUrls }: { report: VendorQaSnapshot; imageUrls: Record<string, string> }) {
  const qty = (amount: number | null) => amount == null ? "Not recorded" : numberFormatter.format(amount);
  return <article className="qa-vendor-document">
    <style>{css}</style>
    <header className="qa-vendor-doc-header">
      <div className="qa-vendor-brand">{report.logoUrl ? <img alt="ERP logo" className="qa-vendor-logo" src={report.logoUrl} /> : "Lighting ERP"}</div>
      <h1>Ex-Factory QA Report</h1>
      <dl className="qa-vendor-meta">
        <div><dt>Vendor</dt><dd>{report.vendorName}</dd></div>
        <div><dt>Purchase Order</dt><dd>{report.poNumber}</dd></div>
        <div><dt>Inspection</dt><dd>{report.inspectionNumber}</dd></div>
        <div><dt>Inspection Date</dt><dd>{dateLabel(report.inspectionDate)}</dd></div>
        <div><dt>Report Status</dt><dd>{report.status}</dd></div>
        {report.stage ? <div><dt>Report Stage</dt><dd>{report.stage}</dd></div> : null}
        <div><dt>Report Version</dt><dd>{vendorQaVersion(report.version)}</dd></div>
        <div><dt>Generated</dt><dd>{vendorQaGeneratedAt(report.generatedAt)}</dd></div>
      </dl>
    </header>
    <section>
      <h2>Product Summary</h2>
      <div className="qa-vendor-table-wrap"><table className="qa-vendor-table">
        <thead><tr><th>SKU</th><th>Product</th><th className="qa-number">Ordered Units</th><th className="qa-number">Sampled Units</th><th className="qa-number">Applicable Points</th><th className="qa-number">Completed</th><th className="qa-number">Passed</th><th className="qa-number">Failed</th><th className="qa-number">Pending</th><th>QA Result</th><th>Unresolved Issues</th></tr></thead>
        <tbody>{report.products.map((product) => <tr key={product.lineId}>
          <th className="qa-ident" scope="row">{product.sku}</th><td>{product.name}</td><td className="qa-number">{qty(product.ordered)}</td><td className="qa-number">{qty(product.sampled)}</td>
          <td className="qa-number">{qty(product.summary.total)}</td><td className="qa-number">{qty(product.summary.inspected)}</td><td className="qa-number">{qty(product.summary.passed)}</td><td className="qa-number">{qty(product.summary.failed)}</td><td className="qa-number">{qty(product.summary.pending)}</td><td>{product.status}</td><td>{product.unresolved.length}</td>
        </tr>)}</tbody>
      </table></div>
    </section>
    {report.products.map((product) => <section className="qa-vendor-product" key={product.lineId}>
      <div className="qa-vendor-product-intro">
        <h2>{product.sku} · {product.name}</h2>
        <p><strong>{product.status}</strong>{product.inspectionDate ? ` · Inspected ${dateLabel(product.inspectionDate)}` : ""}</p>
        {product.requirements ? <>
          <p className="qa-vendor-summary">{qty(product.ordered)} ordered units{product.sampled != null ? ` · ${qty(product.sampled)} sampled` : ""}</p>
          <p className="qa-vendor-summary"><InspectionPointCounts summary={product.summary} /></p>
          <VendorQaOpenRequirements requirements={product.requirements} unresolved={product.unresolved} />
        </> : <>
          <p className="qa-vendor-summary">{qty(product.ordered)} ordered units · {qty(product.sampled)} sampled · {product.summary.inspected} of {product.summary.total} applicable points completed</p>
          {product.unresolved.length ? <p><strong>Unresolved issues</strong> · {product.unresolved.join("; ")}</p> : null}
        </>}
      </div>
      {product.areas.map((area) => <section key={area.id}>
        <h3>{area.name}</h3>
        <div className="qa-vendor-table-wrap"><table className="qa-vendor-table">
          <thead><tr><th style={{ width: "25%" }}>Inspection Point</th><th style={{ width: "23%" }}>Expected Result</th><th style={{ width: "24%" }}>Observation / Reason</th><th style={{ width: "12%" }}>Round</th><th>Result</th></tr></thead>
          <tbody>{area.points.map((point) => <Fragment key={point.id}>
            <tr data-result={point.result.toLowerCase()}>
              <td>{point.name}</td><td>{point.expected || "—"}</td><td>{point.observation || "—"}</td>
              <td>{point.round && point.round > 1 ? `Retest · Round ${point.round}` : point.round ? "Round 1" : "—"}</td><td><strong>{point.result}</strong></td>
            </tr>
            {point.correctiveAction || point.responsiblePerson || point.evidence.length || point.photoRequired ? <tr className="qa-vendor-evidence-row"><td colSpan={5}>
              {point.correctiveAction ? <p><strong>Corrective action</strong> · {point.correctiveAction}</p> : null}
              {point.responsiblePerson ? <p><strong>Responsible person</strong> · {point.responsiblePerson}</p> : null}
              {point.photoRequired ? <p>No image attached · Required evidence</p> : null}
              {point.evidence.length ? <div className="qa-vendor-evidence">{point.evidence.map((image) => <figure key={image.id}>
                <img alt={image.caption} data-qa-evidence src={imageUrls[image.id]} /><figcaption>{image.caption}</figcaption>
              </figure>)}</div> : null}
            </td></tr> : null}
          </Fragment>)}</tbody>
        </table></div>
      </section>)}
    </section>)}
  </article>;
}

function VendorQaOpenRequirements({ requirements, unresolved }: {
  requirements: NonNullable<VendorQaSnapshot["products"][number]["requirements"]>;
  unresolved: string[];
}) {
  const { pending, unconfirmed, missingSample, noChecklist, missingPhotos } = requirements;
  if (!pending && !unconfirmed && !missingSample && !noChecklist && !unresolved.length && !missingPhotos.length) return null;
  return <div className="qa-vendor-requirements">
    <strong>Open inspection requirements</strong>
    <ul>
      {missingSample ? <li>Sample quantity not recorded</li> : null}
      {noChecklist ? <li>No applicable checklist configured</li> : null}
      {pending ? <li>{pending} pending applicable {pending === 1 ? "point" : "points"}</li> : null}
      {unconfirmed ? <li>Applicability unconfirmed for {unconfirmed} {unconfirmed === 1 ? "point" : "points"}</li> : null}
      {unresolved.length ? <li>{unresolved.length} unresolved {unresolved.length === 1 ? "failure" : "failures"} · {unresolved.join(" · ")}</li> : null}
      {missingPhotos.map((photo) => <li key={photo.roundId}>Required evidence missing · {photo.point} · Round {photo.round}</li>)}
    </ul>
  </div>;
}
