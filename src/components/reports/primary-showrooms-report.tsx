"use client";

import Link from "next/link";
import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { PrimaryShowroomReportAccount } from "@/lib/primary-showrooms-report-data";

type Props = {
  accounts: PrimaryShowroomReportAccount[] | null;
  territories: { id: string; name: string }[];
  territoryId: string;
  expiresBy: string;
  from: string;
  to: string;
  error: string | null;
};

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}

export function PrimaryShowroomsReport({ accounts, territories, territoryId, expiresBy, from, to, error }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const showroomCount = accounts?.reduce((sum, account) => sum + account.showrooms.length, 0) ?? 0;
  return <div className="primary-showrooms-report">
    <form action="/" className="best-sellers-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="customers" />
      <input name="report_tab" type="hidden" value="showroom" />
      <label>Sales agency territory<select defaultValue={territoryId} name="report_territory"><option value="">All territories</option>{territories.map((territory) => <option key={territory.id} value={territory.id}>{territory.name}</option>)}</select></label>
      <label>Expires on or before<input defaultValue={expiresBy} name="report_expires_by" type="date" /></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {accounts ? <>
      <p className="customer-performance-summary">{numberFormatter.format(showroomCount)} primary {showroomCount === 1 ? "showroom" : "showrooms"} across {numberFormatter.format(accounts.length)} {accounts.length === 1 ? "account" : "accounts"} · Shipped sales: {dateLabel(from)}–{dateLabel(to)}</p>
      <p className="report-metric-note">Counts one non-cancelled enrollment per matching location. Shipped sales use regular-order packing lists by ship date.</p>
      <div className="table-wrap"><table className="primary-showrooms-table data-table"><thead><tr><th scope="col">Account / Showroom</th><th scope="col">Primary Showrooms / Status</th><th scope="col">Showroom Address</th><th scope="col">Current Displays</th><th scope="col">Expire Date</th><th scope="col">Sales, Last 12 Months</th></tr></thead><tbody>
        {accounts.length ? accounts.map((account) => <FragmentRow account={account} expanded={expanded.has(account.id)} key={account.id} onToggle={() => toggle(account.id)} />) : <tr><td colSpan={6}>No primary showrooms match these filters.</td></tr>}
      </tbody></table></div>
      <p className="fieldset-note">The expiration filter includes showrooms with an expiration date on or before the chosen date. Current displays use active displays counted toward the primary showroom program.</p>
    </> : null}
  </div>;
}

function FragmentRow({ account, expanded, onToggle }: { account: PrimaryShowroomReportAccount; expanded: boolean; onToggle: () => void }) {
  return <>
    <tr className="primary-showrooms-account-row"><th scope="row"><Link className="table-link" href={`/?customer=${account.id}`}>{account.name}</Link></th><td><button aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} ${account.showrooms.length} primary showrooms for ${account.name}`} className="primary-showrooms-count" onClick={onToggle} type="button">{numberFormatter.format(account.showrooms.length)} <span aria-hidden="true">{expanded ? "▾" : "▸"}</span></button></td><td colSpan={4}></td></tr>
    {expanded ? account.showrooms.map((showroom) => <tr className="primary-showrooms-location-row" key={showroom.id}>
      <td><Link className="table-link" href={`/?module=primary-showroom&customer=${account.id}&primary_showroom=${showroom.id}`}>{showroom.name}</Link></td>
      <td>{showroom.status.replaceAll("_", " ")}</td>
      <td>{showroom.address}</td>
      <td>{numberFormatter.format(showroom.displayCount)}</td>
      <td>{showroom.expirationDate ? dateLabel(showroom.expirationDate) : "Not set"}</td>
      <td>{showroom.salesAmounts.length ? showroom.salesAmounts.map((item) => money(item.amount, item.currency)).join(" · ") : money(0, "USD")}</td>
    </tr>) : null}
  </>;
}
