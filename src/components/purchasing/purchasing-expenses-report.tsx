import Link from "next/link";
import { withPurchasingReturn } from "@/lib/purchasing-navigation";
import { ContainerScheduleDisplay } from "@/components/purchasing/container-schedule-display";
import { containerScheduleSummary } from "@/lib/container-schedule";
import { dateLabel, money, numberFormatter } from "@/lib/formatters";
import { purchasingExpenseTotals, type PurchasingExpenseRow } from "@/lib/purchasing-expenses";

export type PurchasingExpensesReportData = {
  from: string;
  to: string;
  error: string | null;
  rows: PurchasingExpenseRow[];
};

export function PurchasingExpensesReport({ report }: { report: PurchasingExpensesReportData }) {
  const origin = `/?${new URLSearchParams({ module: "purchasing", purchasing_tab: "reports", purchasing_report: "expenses", purchasing_report_from: report.from, purchasing_report_to: report.to })}`;
  const totals = purchasingExpenseTotals(report.rows);
  return <section className="purchasing-report">
    <article className="data-section">
      <form action="/" className="purchasing-expenses-filters" method="get">
        <input name="module" type="hidden" value="purchasing" />
        <input name="purchasing_tab" type="hidden" value="reports" />
        <input name="purchasing_report" type="hidden" value="expenses" />
        <label>Factory Exit From<input defaultValue={report.from} name="purchasing_report_from" required type="date" /></label>
        <label>Factory Exit Through<input defaultValue={report.to} name="purchasing_report_to" required type="date" /></label>
        <div className="purchasing-expenses-actions">
          <button className="small-action" type="submit">Apply</button>
          <Link className="purchasing-expenses-reset" href="/?module=purchasing&purchasing_tab=reports">Last 12 Months</Link>
        </div>
      </form>
      {report.error ? <p className="form-error" role="alert">{report.error}</p> : null}
      <div className="table-wrap"><table className="purchasing-expenses-table">
        <thead><tr><th>Container Number</th><th>Factory Exit Date</th><th>Arrival / Delivery</th><th>Vendor Invoices</th><th>Customs Broker</th><th>Freight Agency</th><th>Trucking</th><th>Total Cost</th></tr></thead>
        <tbody>{report.rows.length ? report.rows.map((row) => <tr key={row.id}>
          <td><Link className="text-action" href={withPurchasingReturn(`/?module=container-detail&container=${row.id}`, origin)}>{row.container_number}</Link></td>
          <td>{dateLabel(row.loaded_date)}</td><td><ContainerScheduleDisplay schedule={containerScheduleSummary(row)} /></td>
          <td>{money(row.vendorAmount)}</td><td>{money(row.customsAmount)}</td><td>{money(row.freightAmount)}</td><td>{money(row.truckingAmount)}</td><td><strong>{money(row.totalAmount)}</strong></td>
        </tr>) : <tr><td colSpan={8}>{report.error ? "Choose a valid loading-date range." : "No invoiced containers in this loading-date range."}</td></tr>}</tbody>
        <tfoot><tr><th colSpan={3}>{numberFormatter.format(totals.count)} containers</th><th>{money(totals.vendorAmount)}</th><th>{money(totals.customsAmount)}</th><th>{money(totals.freightAmount)}</th><th>{money(totals.truckingAmount)}</th><th>{money(totals.totalAmount)}</th></tr></tfoot>
      </table></div>
    </article>
  </section>;
}
