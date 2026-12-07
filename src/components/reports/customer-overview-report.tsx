import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { CustomerOverviewData, CustomerOverviewGroup } from "@/lib/customer-overview-data";

type Props = { data: CustomerOverviewData | null; error: string | null };

function Share({ value }: { value: number }) {
  return <span className="customer-overview-share"><strong>{value.toFixed(1)}%</strong><span aria-hidden="true" className="customer-overview-meter"><i style={{ width: `${Math.min(value, 100)}%` }} /></span></span>;
}

function GroupsTable({ groups, accountTypes }: { groups: CustomerOverviewGroup[]; accountTypes: boolean }) {
  return <div className="table-wrap"><table className="customer-overview-table data-table"><colgroup>
    {accountTypes ? <><col style={{ width: "40%" }} /><col style={{ width: "19%" }} /><col style={{ width: "19%" }} /><col style={{ width: "22%" }} /></>
      : <><col style={{ width: "50%" }} /><col style={{ width: "25%" }} /><col style={{ width: "25%" }} /></>}
  </colgroup><thead><tr>
    <th scope="col">{accountTypes ? "Account Type" : "Sales Rep Territory"}</th>
    <th scope="col">Total Accounts</th>
    {accountTypes ? <th scope="col">Accounts with Orders</th> : null}
    <th scope="col">% of All Accounts</th>
  </tr></thead><tbody>{groups.map((group) => <tr key={group.id}>
    <th scope="row">{group.name}</th>
    <td>{numberFormatter.format(group.accounts)}</td>
    {accountTypes ? <td>{numberFormatter.format(group.activeAccounts)}</td> : null}
    <td><Share value={group.percentOfAll} /></td>
  </tr>)}</tbody></table></div>;
}

export function CustomerOverviewReport({ data, error }: Props) {
  return <div className="customer-overview-report">
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <section className="customer-overview-section">
        <div className="customer-overview-heading">
          <h4>Accounts by Account Type</h4>
          <p>Order activity period <strong><time dateTime={data.from}>{dateLabel(data.from)}</time> through <time dateTime={data.to}>{dateLabel(data.to)}</time></strong></p>
        </div>
        <div className="customer-overview-metrics">
          <article><span>Total Accounts</span><strong>{numberFormatter.format(data.totalAccounts)}</strong><small className="report-metric-note">All customer accounts, regardless of status.</small></article>
          <article><span>Accounts with Orders</span><strong>{numberFormatter.format(data.activeAccounts)}</strong><small className="report-metric-note">Accounts with at least one qualifying order in this period, regardless of lifecycle status.</small></article>
          <article><span>Accounts with Orders (% of All Accounts)</span><strong>{data.activePercent.toFixed(1)}%</strong><small className="report-metric-note">Accounts with orders divided by total accounts.</small></article>
        </div>
        <p className="report-metric-note">Qualifying orders can be open, partially shipped, shipped, pending invoicing, partially closed, or closed. Deleted orders are excluded.</p>
        <GroupsTable accountTypes groups={data.accountTypes} />
      </section>
      <section className="customer-overview-section">
        <div className="customer-overview-heading"><h4>Accounts by Sales Rep Territory</h4><p>Uses current primary assignments on active locations, falling back to the location territory. Accounts can count in more than one territory.</p></div>
        <GroupsTable accountTypes={false} groups={data.territories} />
      </section>
    </> : null}
  </div>;
}
