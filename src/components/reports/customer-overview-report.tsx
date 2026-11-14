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
    {accountTypes ? <th scope="col">Active Accounts</th> : null}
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
        <div className="customer-overview-heading"><h4>Accounts by Account Type</h4><p>Order activity: {dateLabel(data.from)}–{dateLabel(data.to)}</p></div>
        <div className="customer-overview-metrics">
          <article><span>Total Accounts</span><strong>{numberFormatter.format(data.totalAccounts)}</strong></article>
          <article><span>Active Accounts</span><strong>{numberFormatter.format(data.activeAccounts)}</strong></article>
          <article><span>Active Share of All Accounts</span><strong>{data.activePercent.toFixed(1)}%</strong></article>
        </div>
        <GroupsTable accountTypes groups={data.accountTypes} />
      </section>
      <section className="customer-overview-section">
        <div className="customer-overview-heading"><h4>Accounts by Sales Rep Territory</h4><p>Current primary territory assignments, with the location territory used where no primary assignment exists.</p></div>
        <GroupsTable accountTypes={false} groups={data.territories} />
      </section>
      <p className="fieldset-note">An active account has at least one placed order in the last 12 months; drafts, cancelled orders, and deleted orders are excluded. All customer accounts, including inactive accounts, are included in the totals. An account with locations in multiple territories appears once in each territory, so territory percentages can add to more than 100%.</p>
    </> : null}
  </div>;
}
