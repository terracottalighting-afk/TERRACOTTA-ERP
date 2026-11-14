"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { ProductPerformanceBreakdown, ProductPerformancePeriod, ProductPerformanceSummary } from "@/lib/product-performance";

type ProductOption = { id: string; sku: string; name: string };

export type ProductPerformanceReportProps = {
  product: ProductOption | null;
  results: ProductOption[];
  query: string;
  period: ProductPerformancePeriod;
  from: string;
  to: string;
  error: string | null;
  summary: ProductPerformanceSummary | null;
  currency: string;
  mixedCurrencies: boolean;
  invoiceLineCount: number;
  creditLineCount: number;
  unlinkedCreditCount: number;
  purchasedOrderedPieces: number;
  purchasedDeliveredPieces: number;
};

const periods: { value: ProductPerformancePeriod; label: string }[] = [
  { value: "3y", label: "3 years" },
  { value: "2y", label: "2 years" },
  { value: "1y", label: "1 year" },
  { value: "6m", label: "6 months" },
  { value: "3m", label: "3 months" },
  { value: "custom", label: "Custom" },
];

function reportHref(productId: string, period: ProductPerformancePeriod, from: string, to: string) {
  const params = new URLSearchParams({ module: "reports", report_category: "products", report_tab: "performance", report_product: productId, report_period: period });
  if (period === "custom") {
    params.set("report_from", from);
    params.set("report_to", to);
  }
  return `/?${params}`;
}

function money(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
}

function percent(value: number | null) {
  return value === null ? "—" : `${numberFormatter.format(Math.round(value * 10) / 10)}%`;
}

function Breakdown({ title, rows, currency, mixedCurrencies }: { title: string; rows: ProductPerformanceBreakdown[]; currency: string; mixedCurrencies: boolean }) {
  return <section className="product-performance-section">
    <h4>{title}</h4>
    <div className="table-wrap"><table>
      <thead><tr><th>Group</th><th>Net amount</th><th>Amount share</th><th>Net pieces</th><th>Piece share</th></tr></thead>
      <tbody>{rows.length ? rows.map((row) => <tr key={row.label}>
        <th scope="row">{row.label}</th>
        <td>{mixedCurrencies ? "—" : money(row.amount, currency)}</td>
        <td>{mixedCurrencies ? "—" : percent(row.amountPercent)}</td>
        <td>{numberFormatter.format(row.pieces)}</td>
        <td>{percent(row.piecesPercent)}</td>
      </tr>) : <tr><td colSpan={5}>No sales in this period.</td></tr>}</tbody>
    </table></div>
  </section>;
}

export function ProductPerformanceReport({ report }: { report: ProductPerformanceReportProps }) {
  const router = useRouter();
  const [selectedPeriod, setSelectedPeriod] = useState<ProductPerformancePeriod>(report.period);
  const [searchTerm, setSearchTerm] = useState(report.query);
  const [suggestions, setSuggestions] = useState<ProductOption[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState(false);

  useEffect(() => {
    const term = searchTerm.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/reports/product-suggestions?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Search failed");
        const data = (await response.json()) as { products: ProductOption[] };
        setSuggestions(data.products);
        setSuggestionsError(false);
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setSuggestionsError(true);
        }
      } finally {
        if (!controller.signal.aborted) setSuggestionsLoading(false);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [searchTerm]);

  const chooseSuggestion = (item: ProductOption) => {
    setSuggestionsOpen(false);
    setSearchTerm("");
    setSuggestions([]);
    setActiveSuggestion(-1);
    router.push(reportHref(item.id, report.period, report.from, report.to));
  };

  return <div className="product-performance-report">
    <div className="product-performance-toolbar">
      <form action="/" method="get" className="product-performance-search">
        <input name="module" type="hidden" value="reports" />
        <input name="report_category" type="hidden" value="products" />
        <input name="report_tab" type="hidden" value="performance" />
        <label htmlFor="performance-product-search">Find a product</label>
        <div><div className="product-performance-search-field" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSuggestionsOpen(false); }}>
          <input
            aria-activedescendant={suggestionsOpen && activeSuggestion >= 0 ? `performance-suggestion-${activeSuggestion}` : undefined}
            aria-autocomplete="list"
            aria-controls="performance-product-suggestions"
            aria-expanded={suggestionsOpen && searchTerm.trim().length >= 2}
            autoComplete="off"
            id="performance-product-search"
            name="report_product_q"
            onChange={(event) => {
              const value = event.target.value;
              setSearchTerm(value);
              setSuggestions([]);
              setActiveSuggestion(-1);
              setSuggestionsLoading(value.trim().length >= 2);
              setSuggestionsError(false);
              setSuggestionsOpen(value.trim().length >= 2);
            }}
            onFocus={() => { if (searchTerm.trim().length >= 2) setSuggestionsOpen(true); }}
            onKeyDown={(event) => {
              if (event.key === "Escape") { setSuggestionsOpen(false); return; }
              if (!suggestionsOpen || !suggestions.length) return;
              if (event.key === "ArrowDown") { event.preventDefault(); setActiveSuggestion((index) => (index + 1) % suggestions.length); }
              if (event.key === "ArrowUp") { event.preventDefault(); setActiveSuggestion((index) => index <= 0 ? suggestions.length - 1 : index - 1); }
              if (event.key === "Enter" && activeSuggestion >= 0) { event.preventDefault(); chooseSuggestion(suggestions[activeSuggestion]); }
            }}
            placeholder="Search SKU or product name"
            role="combobox"
            type="search"
            value={searchTerm}
          />
          {suggestionsOpen && searchTerm.trim().length >= 2 ? <div className="product-performance-suggestions" id="performance-product-suggestions" role="listbox">
            {suggestionsLoading ? <div className="product-performance-suggestion-status" role="status">Searching…</div> : suggestionsError ? <div className="product-performance-suggestion-status" role="status">Suggestions unavailable. Use Search.</div> : suggestions.length ? suggestions.map((item, index) => <button
              aria-selected={activeSuggestion === index}
              className={activeSuggestion === index ? "is-active" : ""}
              id={`performance-suggestion-${index}`}
              key={item.id}
              onClick={() => chooseSuggestion(item)}
              role="option"
              type="button"
            ><strong>{item.sku}</strong><span>{item.name}</span></button>) : <div className="product-performance-suggestion-status" role="status">No matching products.</div>}
          </div> : null}
        </div><button className="secondary-action secondary-action--light" type="submit">Search</button></div>
      </form>
      {report.product ? <form action="/" method="get" className="product-performance-period">
        <input name="module" type="hidden" value="reports" />
        <input name="report_category" type="hidden" value="products" />
        <input name="report_tab" type="hidden" value="performance" />
        <input name="report_product" type="hidden" value={report.product.id} />
        <label>Time period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as ProductPerformancePeriod)} value={selectedPeriod}>{periods.map((period) => <option key={period.value} value={period.value}>{period.label}</option>)}</select></label>
        {selectedPeriod === "custom" ? <><label>From<input defaultValue={report.period === "custom" ? report.from : ""} name="report_from" required type="date" /></label><label>Through<input defaultValue={report.period === "custom" ? report.to : ""} name="report_to" required type="date" /></label></> : null}
        <button className="secondary-action secondary-action--light" type="submit">Apply</button>
      </form> : null}
    </div>
    {report.query.trim() ? <div className="product-performance-matches"><strong>Search results</strong>{report.results.length ? <div>{report.results.map((item) => <Link aria-current={report.product?.id === item.id ? "page" : undefined} href={reportHref(item.id, report.period, report.from, report.to)} key={item.id}><strong>{item.sku}</strong><span>{item.name}</span></Link>)}</div> : <p>No products match that search.</p>}</div> : null}
    {report.error ? <p className="form-error" role="alert">{report.error}</p> : null}
    {!report.product ? <p className="reports-context-note">Search by SKU or product name, then select a product to view its sales performance.</p> : null}
    {report.product && report.summary && !report.error ? <>
      <div className="product-performance-title"><div><h4><Link href={`/?module=products&product=${report.product.id}`}>{report.product.sku}</Link> {report.product.name}</h4><span>{dateLabel(report.from)} – {dateLabel(report.to)}</span></div></div>
      {report.mixedCurrencies ? <p className="form-error" role="alert">This product has sales in multiple currencies. Amounts and amount shares are hidden; pieces remain available.</p> : null}
      {report.unlinkedCreditCount ? <p className="form-error" role="alert">{numberFormatter.format(report.unlinkedCreditCount)} credit {report.unlinkedCreditCount === 1 ? "line was" : "lines were"} excluded because the original non-display sale could not be verified.</p> : null}
      <section className="product-performance-section product-performance-overall">
        <h4>Overall performance</h4>
        <div className="product-performance-metrics">
          <div><span>Net sales amount</span><strong>{report.mixedCurrencies ? "—" : money(report.summary.net.amount, report.currency)}</strong></div>
          <div><span>Net pieces</span><strong>{numberFormatter.format(report.summary.net.pieces)}</strong></div>
          <div><span>Days to sell a piece</span><strong>{report.summary.daysPerPiece === null ? "—" : numberFormatter.format(Math.round(report.summary.daysPerPiece * 10) / 10)}</strong></div>
          <div><span>Purchased pieces ordered</span><strong>{numberFormatter.format(report.purchasedOrderedPieces)}</strong></div>
          <div><span>Purchased pieces delivered</span><strong>{numberFormatter.format(report.purchasedDeliveredPieces)}</strong></div>
        </div>
        <p>{report.mixedCurrencies ? "" : `Invoiced ${money(report.summary.sales.amount, report.currency)}; credited ${money(report.summary.credits.amount, report.currency)}. `}Sold {numberFormatter.format(report.summary.sales.pieces)} pieces; {numberFormatter.format(report.summary.credits.pieces)} returned. {numberFormatter.format(report.invoiceLineCount)} sales lines and {numberFormatter.format(report.creditLineCount)} credit lines.</p>
      </section>
      <Breakdown currency={report.currency} mixedCurrencies={report.mixedCurrencies} rows={report.summary.territories} title="Territories" />
      <Breakdown currency={report.currency} mixedCurrencies={report.mixedCurrencies} rows={report.summary.accountTypes} title="Customer account types" />
      <Breakdown currency={report.currency} mixedCurrencies={report.mixedCurrencies} rows={report.summary.showrooms} title="Primary showroom" />
      <p className="product-performance-method">Based on issued invoices from regular orders dated within the period, less posted product credits dated within the period. RGA and return credits reduce pieces; other product credits reduce amount only. Days per piece = calendar days in the period divided by net pieces. Purchased pieces ordered use non-cancelled vendor purchase orders dated within the period; delivered pieces use posted warehouse receipts dated within the period, including container receipts. Territory uses the invoice or original order snapshot; account type uses the current customer record. Primary showroom is determined by the sale location and its recorded enrollment dates.</p>
    </> : null}
  </div>;
}
