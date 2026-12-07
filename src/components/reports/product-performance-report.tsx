"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState, useTransition } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import { inclusiveDays, type ProductPerformanceBreakdown, type ProductPerformancePeriod, type ProductPerformanceSummary } from "@/lib/product-performance";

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
  const [isPending, startTransition] = useTransition();
  const [searchTerm, setSearchTerm] = useState(report.query);
  const [suggestions, setSuggestions] = useState<ProductOption[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState(false);

  const navigate = (href: string) => {
    if (isPending) return;
    setSuggestionsOpen(false);
    startTransition(() => router.push(href, { scroll: false }));
  };

  const submitFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string") params.append(name, value);
    }
    navigate(`/?${params}`);
  };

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
    if (isPending) return;
    setSearchTerm("");
    setSuggestions([]);
    setActiveSuggestion(-1);
    navigate(reportHref(item.id, report.period, report.from, report.to));
  };

  return <div className="product-performance-report">
    <div className="product-performance-toolbar">
      <form action="/" method="get" className="product-performance-search" onSubmit={submitFilters}>
        <input name="module" type="hidden" value="reports" />
        <input name="report_category" type="hidden" value="products" />
        <input name="report_tab" type="hidden" value="performance" />
        {report.product ? <input name="report_product" type="hidden" value={report.product.id} /> : null}
        <input name="report_period" type="hidden" value={report.period} />
        {report.period === "custom" ? <>
          <input name="report_from" type="hidden" value={report.from} />
          <input name="report_to" type="hidden" value={report.to} />
        </> : null}
        <label htmlFor="performance-product-search">Find a product</label>
        <div><div className="product-performance-search-field" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSuggestionsOpen(false); }}>
          <input
            aria-activedescendant={suggestionsOpen && activeSuggestion >= 0 ? `performance-suggestion-${activeSuggestion}` : undefined}
            aria-autocomplete="list"
            aria-controls="performance-product-suggestions"
            aria-expanded={suggestionsOpen && searchTerm.trim().length >= 2}
            autoComplete="off"
            disabled={isPending}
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
        </div><button className="secondary-action secondary-action--light" disabled={isPending} type="submit">Search</button></div>
      </form>
      {report.product ? <PeriodForm key={`${report.product.id}:${report.period}:${report.from}:${report.to}`} productId={report.product.id} report={report} isPending={isPending} onSubmit={submitFilters} /> : null}
    </div>
    {report.query.trim() ? <div className="product-performance-matches"><strong>Search results</strong>{report.results.length ? <div>{report.results.map((item) => {
      const href = reportHref(item.id, report.period, report.from, report.to);
      return <Link aria-current={report.product?.id === item.id ? "page" : undefined} href={href} key={item.id} onNavigate={(event) => { event.preventDefault(); navigate(href); }} prefetch={false}><strong>{item.sku}</strong><span>{item.name}</span></Link>;
    })}</div> : <p>No products match that search.</p>}</div> : null}
    <div className="product-performance-status" role="status">{isPending ? "Updating report…" : ""}</div>
    {report.error ? <p className="form-error" role="alert">{report.error}</p> : null}
    {!report.product ? <p className="reports-context-note">Search by SKU or product name, then select a product to view its sales performance.</p> : null}
    {report.product && report.summary && !report.error ? <section aria-busy={isPending} aria-labelledby="performance-report-title">
      <header className="product-performance-title">
        <span>Currently displayed product</span>
        <h4 id="performance-report-title"><Link href={`/?module=products&product=${report.product.id}`}>{report.product.sku}</Link> <span>{report.product.name}</span></h4>
        <p>Applied date range <strong><time dateTime={report.from}>{dateLabel(report.from)}</time> – <time dateTime={report.to}>{dateLabel(report.to)}</time></strong></p>
      </header>
      {report.mixedCurrencies ? <p className="form-error" role="alert">This product has sales in multiple currencies. Amounts and amount shares are hidden; pieces remain available.</p> : null}
      {report.unlinkedCreditCount ? <p className="form-error" role="alert">{numberFormatter.format(report.unlinkedCreditCount)} credit {report.unlinkedCreditCount === 1 ? "line was" : "lines were"} excluded because the original non-display sale could not be verified.</p> : null}
      <section className="product-performance-section product-performance-overall">
        <h4>Overall performance</h4>
        <div className="product-performance-metrics">
          <div><span>Net sales amount</span><strong>{report.mixedCurrencies ? "—" : money(report.summary.net.amount, report.currency)}</strong><small className="report-metric-note">Regular sales by invoice date, less posted product credits by issue date.</small></div>
          <div><span>Net pieces</span><strong>{numberFormatter.format(report.summary.net.pieces)}</strong><small className="report-metric-note">Invoiced pieces less return and RGA-linked credited pieces in the period.</small></div>
          <div>
            <span>Calendar Days per Net Piece Sold</span>
            <strong>{report.summary.daysPerPiece === null ? "—" : numberFormatter.format(Math.round(report.summary.daysPerPiece * 10) / 10)}</strong>
            <small className="report-metric-note">
              {report.summary.daysPerPiece !== null
                ? `${numberFormatter.format(inclusiveDays(report.from, report.to))} calendar days in the selected period ÷ ${numberFormatter.format(report.summary.net.pieces)} net pieces sold.`
                : report.summary.net.pieces === 0
                  ? "No net pieces sold in the selected period."
                  : "Net pieces sold are negative in the selected period."}
            </small>
          </div>
          <div><span>Purchased pieces ordered</span><strong>{numberFormatter.format(report.purchasedOrderedPieces)}</strong><small className="report-metric-note">Submitted or later by PO date, excluding cancelled orders, lines, and production.</small></div>
          <div><span>Purchased pieces delivered</span><strong>{numberFormatter.format(report.purchasedDeliveredPieces)}</strong><small className="report-metric-note">Pieces on posted PO and container receipts by received date.</small></div>
        </div>
        <p>{report.mixedCurrencies ? "" : `Invoiced ${money(report.summary.sales.amount, report.currency)}; credited ${money(report.summary.credits.amount, report.currency)}. `}Sold {numberFormatter.format(report.summary.sales.pieces)} pieces; {numberFormatter.format(report.summary.credits.pieces)} credited. {numberFormatter.format(report.invoiceLineCount)} sales lines and {numberFormatter.format(report.creditLineCount)} credit lines.</p>
      </section>
      <Breakdown currency={report.currency} mixedCurrencies={report.mixedCurrencies} rows={report.summary.territories} title="Territories" />
      <Breakdown currency={report.currency} mixedCurrencies={report.mixedCurrencies} rows={report.summary.accountTypes} title="Customer account types" />
      <Breakdown currency={report.currency} mixedCurrencies={report.mixedCurrencies} rows={report.summary.showrooms} title="Primary showroom" />
      <p className="product-performance-method">Territory uses the invoice or original order snapshot; account type uses the current customer record. Primary showroom is determined by the sale location and its recorded enrollment dates.</p>
    </section> : null}
  </div>;
}

function PeriodForm({ productId, report, isPending, onSubmit }: {
  productId: string;
  report: Pick<ProductPerformanceReportProps, "period" | "from" | "to">;
  isPending: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [selectedPeriod, setSelectedPeriod] = useState(report.period);
  return <form action="/" method="get" className="product-performance-period" onSubmit={onSubmit}>
    <input name="module" type="hidden" value="reports" />
    <input name="report_category" type="hidden" value="products" />
    <input name="report_tab" type="hidden" value="performance" />
    <input name="report_product" type="hidden" value={productId} />
    <label>Time period<select disabled={isPending} name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as ProductPerformancePeriod)} value={selectedPeriod}>{periods.map((period) => <option key={period.value} value={period.value}>{period.label}</option>)}</select></label>
    {selectedPeriod === "custom" ? <><label>From<input defaultValue={report.period === "custom" ? report.from : ""} disabled={isPending} name="report_from" required type="date" /></label><label>Through<input defaultValue={report.period === "custom" ? report.to : ""} disabled={isPending} name="report_to" required type="date" /></label></> : null}
    <button className="secondary-action secondary-action--light" disabled={isPending} type="submit">Apply</button>
  </form>;
}
