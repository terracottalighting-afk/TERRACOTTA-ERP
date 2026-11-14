"use client";

import Link from "next/link";
import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { getClaimsReport, ClaimsSort } from "@/lib/claims-report-data";
import type { ProductPerformancePeriod } from "@/lib/product-performance";

type Props = {
  data: Awaited<ReturnType<typeof getClaimsReport>> | null;
  error: string | null;
  from: string;
  period: ProductPerformancePeriod;
  sort: ClaimsSort;
  to: string;
};

export function ClaimsReport({ data, error, from, period, sort, to }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  return <div className="claims-report">
    <form action="/" className="best-sellers-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="products" />
      <input name="report_tab" type="hidden" value="claims" />
      <label>Time period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as ProductPerformancePeriod)} value={selectedPeriod}>
        <option value="2y">2 years</option><option value="1y">1 year</option><option value="6m">6 months</option><option value="3m">3 months</option><option value="custom">Custom</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label><label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <label>Rank by<select defaultValue={sort} name="report_sort"><option value="claims">Number of claim cases</option><option value="defect_rate">Defect pieces per sold piece</option></select></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <div className="claims-heading"><h4>Customer claims by product</h4><p>{dateLabel(from)} – {dateLabel(to)} · {numberFormatter.format(data.claimCases)} claim cases · {numberFormatter.format(data.defectCases)} product defect cases · Ranked by {sort === "claims" ? "claim cases" : "defect rate"}</p></div>
      <div className="table-wrap"><table className="claims-table"><thead><tr><th>Rank</th><th>SKU</th><th>Product</th><th>Claim cases</th><th>Claimed pieces</th><th>Defect cases</th><th>Defect pieces</th><th>Net sold pieces</th><th>Defect rate</th></tr></thead><tbody>
        {data.rows.length ? data.rows.map((row, index) => <tr key={row.productId}><td>{index + 1}</td><td><Link href={`/?module=products&product=${row.productId}`}>{row.sku}</Link></td><td>{row.name}</td><td>{numberFormatter.format(row.claims)}</td><td>{numberFormatter.format(row.claimedPieces)}</td><td>{numberFormatter.format(row.defectClaims)}</td><td>{numberFormatter.format(row.defectPieces)}</td><td>{numberFormatter.format(row.soldPieces)}</td><td>{row.defectRate === null ? "—" : `${numberFormatter.format(Math.round(row.defectRate * 1000) / 10)}%`}</td></tr>) : <tr><td colSpan={9}>No submitted customer claims in this period.</td></tr>}
      </tbody></table></div>
      <p className="product-performance-method">Each RGA counts once per product as a claim case. Product Defect RGAs also count as defect cases; defect pieces use their requested quantities. Draft, cancelled, and rejected RGAs are excluded. Defect rate = defect pieces claimed during the selected period divided by net pieces sold during the same period; display orders are excluded from sales and return credits reduce sold pieces. A rate is unavailable when net sold pieces are zero or negative. Claims may relate to sales from an earlier period, so the rate can exceed 100%.</p>
    </> : null}
  </div>;
}
