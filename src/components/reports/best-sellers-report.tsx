"use client";

import Link from "next/link";
import { useState } from "react";
import { sendBestSellersReportAction } from "@/app/reports/best-sellers/actions";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { BestSellersData } from "@/lib/best-sellers-data";
import type { ProductPerformancePeriod } from "@/lib/product-performance";

type Props = {
  brandId: string;
  brands: { id: string; name: string }[];
  data: BestSellersData | null;
  emailConfigured: boolean;
  emailError?: string;
  error: string | null;
  from: string;
  period: ProductPerformancePeriod;
  sent: boolean;
  sort: "pieces" | "amount";
  territories: { id: string; name: string }[];
  territoryId: string;
  to: string;
};

export function BestSellersReport({ brandId, brands, data, emailConfigured, emailError, error, from, period, sent, sort, territories, territoryId, to }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  const [includePieces, setIncludePieces] = useState(false);
  const [includeAmount, setIncludeAmount] = useState(false);
  const params = new URLSearchParams({ report_period: period, report_sort: sort });
  if (territoryId) params.set("report_territory", territoryId);
  if (brandId) params.set("report_brand", brandId);
  if (period === "custom") { params.set("report_from", from); params.set("report_to", to); }
  if (includePieces) params.set("include_pieces", "1");
  if (includeAmount) params.set("include_amount", "1");
  const pdfHref = `/reports/best-sellers/pdf?${params}`;
  return <div className="best-sellers-report">
    <form action="/" className="best-sellers-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="products" />
      <input name="report_tab" type="hidden" value="best-sellers" />
      <label>Time period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as ProductPerformancePeriod)} value={selectedPeriod}>
        <option value="2y">2 years</option><option value="1y">1 year</option><option value="6m">6 months</option><option value="3m">3 months</option><option value="custom">Custom</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label><label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <label>Territory<select defaultValue={territoryId} name="report_territory"><option value="">All territories</option>{territories.map((territory) => <option key={territory.id} value={territory.id}>{territory.name}</option>)}</select></label>
      <label>Brand<select defaultValue={brandId} name="report_brand"><option value="">All brands</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
      <label>Rank by<select defaultValue={sort} name="report_sort"><option value="pieces">Net pieces sold</option><option value="amount">Net sales amount</option></select></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <fieldset className="best-sellers-pdf-options"><legend>PDF columns</legend><label><input checked={includePieces} onChange={(event) => setIncludePieces(event.target.checked)} type="checkbox" /> Include pieces sold</label><label><input checked={includeAmount} onChange={(event) => setIncludeAmount(event.target.checked)} type="checkbox" /> Include sales amount</label><span>These choices apply to downloaded and emailed PDFs. The dashboard keeps both columns.</span></fieldset>
      <div className="best-sellers-heading"><div><h4>Top 15 best sellers</h4><p>{dateLabel(from)} – {dateLabel(to)} · {brands.find((item) => item.id === brandId)?.name ?? "All brands"} · {territories.find((item) => item.id === territoryId)?.name ?? "All territories"} · Ranked by {sort === "amount" && !data.mixedCurrencies ? "amount" : "pieces"}</p></div><a className="secondary-action secondary-action--light" href={pdfHref}>Download PDF</a></div>
      {data.mixedCurrencies ? <p className="form-error" role="alert">Sales use multiple currencies. Amounts are hidden, and ranking uses pieces.</p> : null}
      {data.unlinkedCredits ? <p className="form-error" role="alert">{numberFormatter.format(data.unlinkedCredits)} credit {data.unlinkedCredits === 1 ? "line was" : "lines were"} excluded because the original regular sale could not be verified.</p> : null}
      <div className="table-wrap"><table className="best-sellers-table"><thead><tr><th>Rank</th><th>SKU</th><th>Product</th><th>Net pieces sold</th><th>Net sales amount</th></tr></thead><tbody>
        {data.rows.length ? data.rows.map((row, index) => <tr key={row.productId}><td>{index + 1}</td><td><Link href={`/?module=products&product=${row.productId}`}>{row.sku}</Link></td><td>{row.name}</td><td>{numberFormatter.format(row.pieces)}</td><td>{data.mixedCurrencies ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: data.currency }).format(row.amount)}</td></tr>) : <tr><td colSpan={5}>No qualifying sales in this period.</td></tr>}
      </tbody></table></div>
      <form action={sendBestSellersReportAction} className="best-sellers-email">
        <input name="report_period" type="hidden" value={period} /><input name="report_from" type="hidden" value={from} /><input name="report_to" type="hidden" value={to} /><input name="report_territory" type="hidden" value={territoryId} /><input name="report_brand" type="hidden" value={brandId} /><input name="report_sort" type="hidden" value={sort} /><input name="include_pieces" type="hidden" value={includePieces ? "1" : "0"} /><input name="include_amount" type="hidden" value={includeAmount ? "1" : "0"} />
        <label>Email PDF to<input autoComplete="email" disabled={!emailConfigured} name="recipient_email" placeholder="name@example.com" required type="email" /></label><button className="secondary-action secondary-action--light" disabled={!emailConfigured} type="submit">Email PDF</button>
      </form>
      {!emailConfigured ? <p className="fieldset-note">Email delivery is not configured on this server.</p> : null}
      {sent ? <p className="form-success" role="status">Best Sellers PDF sent.</p> : null}
      {emailError ? <p className="form-error" role="alert">{emailError}</p> : null}
      <p className="product-performance-method">Net sales use issued invoices from regular orders, less posted product credits in the selected period. Display orders are excluded. Returns reduce pieces and amount; other claims and credits reduce amount only. Territory follows the original sale. Products need a positive value for the selected ranking to appear.</p>
    </> : null}
  </div>;
}
