"use client";

import Link from "next/link";
import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { ProductPerformancePeriod } from "@/lib/product-performance";
import type { CustomerPerformanceRow } from "@/lib/customer-performance-data";

type Props = {
  accountTypes: { id: string; name: string }[];
  territories: { id: string; name: string }[];
  rows: CustomerPerformanceRow[] | null;
  currencies: string[];
  unlinkedCredits: number;
  error: string | null;
  accountTypeId: string;
  territoryId: string;
  showroom: string;
  period: ProductPerformancePeriod;
  from: string;
  to: string;
  sort: "desc" | "asc";
};

export function CustomerPerformanceReport({ accountTypes, territories, rows, currencies, unlinkedCredits, error, accountTypeId, territoryId, showroom, period, from, to, sort }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  const params = new URLSearchParams({ module: "reports", report_category: "customers", report_tab: "performance", report_period: period, report_sort: sort === "desc" ? "asc" : "desc" });
  if (accountTypeId) params.set("report_account_type", accountTypeId);
  if (territoryId) params.set("report_territory", territoryId);
  if (showroom !== "all") params.set("report_showroom", showroom);
  if (period === "custom") { params.set("report_from", from); params.set("report_to", to); }
  const mixedCurrencies = currencies.length > 1;
  return <div className="customer-performance-report">
    <form action="/" className="best-sellers-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="customers" />
      <input name="report_tab" type="hidden" value="performance" />
      <input name="report_sort" type="hidden" value={sort} />
      <label>Account type<select defaultValue={accountTypeId} name="report_account_type"><option value="">All account types</option>{accountTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
      <label>Territory<select defaultValue={territoryId} name="report_territory"><option value="">All territories</option>{territories.map((territory) => <option key={territory.id} value={territory.id}>{territory.name}</option>)}</select></label>
      <label>Sales period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as ProductPerformancePeriod)} value={selectedPeriod}>
        <option value="2y">2 years</option><option value="1y">1 year</option><option value="6m">6 months</option><option value="3m">3 months</option><option value="custom">Custom period</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label><label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <label>Primary showroom<select defaultValue={showroom} name="report_showroom"><option value="all">All</option><option value="yes">Yes</option><option value="no">No</option></select></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {rows ? <>
      <p className="customer-performance-summary">{numberFormatter.format(rows.length)} customers · Sales from {dateLabel(from)} through {dateLabel(to)} · Shipped displays: all time · {sort === "desc" ? "Highest sales first" : "Lowest sales first"}</p>
      {mixedCurrencies ? <p className="form-error" role="alert">Sales include multiple currencies. Amounts have not been converted; compare and sort customers within the same currency only.</p> : null}
      {unlinkedCredits ? <p className="form-error" role="alert">{numberFormatter.format(unlinkedCredits)} credit {unlinkedCredits === 1 ? "line was" : "lines were"} omitted because its original regular order could not be verified.</p> : null}
      <div className="table-wrap"><table className="customer-performance-table data-table"><thead><tr>
        <th scope="col">Customer</th><th scope="col">Account Type</th><th scope="col">Sales Rep Agency</th><th scope="col">Displays Shipped</th><th scope="col"><Link aria-label={`Sort total amount ${sort === "desc" ? "lowest" : "highest"} first`} href={`/?${params}`}>Total Amount Sold <span aria-hidden="true">{sort === "desc" ? "↓" : "↑"}</span></Link></th>
      </tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.id}>
        <td><Link className="table-link" href={`/?customer=${row.id}`}>{row.name}</Link></td>
        <td>{row.accountType}</td>
        <td>{row.agencies.length ? row.agencies.map((agency, index) => <span key={agency.id}>{index ? ", " : ""}<Link className="table-link" href={`/?module=sales-rep-agency&agency=${agency.id}`}>{agency.name}</Link></span>) : "Not assigned"}</td>
        <td>{numberFormatter.format(row.displaysShipped)}</td>
        <td>{new Intl.NumberFormat("en-US", { style: "currency", currency: row.currency }).format(row.amount)}</td>
      </tr>) : <tr><td colSpan={5}>No customers match these filters.</td></tr>}</tbody></table></div>
      <p className="fieldset-note">Sales are net invoiced product amounts from regular orders after posted product credits; display orders, freight, and tax are excluded. Primary showroom reflects current active enrollment. Display count includes recorded shipments across all dates.</p>
    </> : null}
  </div>;
}
