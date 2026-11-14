import Link from "next/link";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { BackorderProduct } from "@/lib/backordered-items";

export function BackorderedItemsReport({ rows, error }: { rows: BackorderProduct[] | null; error: string | null }) {
  return <div className="backordered-items-report">
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {rows ? <>
      <p className="reports-context-note">{numberFormatter.format(rows.length)} backordered {rows.length === 1 ? "SKU" : "SKUs"} · Oldest backorder first</p>
      <div className="table-wrap"><table className="data-table backordered-items-table"><thead><tr>
        <th scope="col">SKU</th><th scope="col">Total backordered</th><th scope="col">ETA</th><th scope="col">Customer PO #</th>
      </tr></thead><tbody>
        {rows.length ? rows.map((row) => <tr key={row.productId}>
          <td><Link className="table-link" href={`/?module=products&product=${row.productId}`}>{row.sku}</Link><small>{row.productName}</small></td>
          <td>{numberFormatter.format(row.totalBackordered)}</td>
          <td>{row.eta ? dateLabel(row.eta) : "Not assigned"}</td>
          <td><div className="backordered-po-list">{row.customerPos.map((po) => <span key={po.orderId}>
            <Link className="table-link" href={`/?module=orders&order=${po.orderId}`}>{po.customerPo}</Link>
            <small>{po.salesOrderNumber} · {numberFormatter.format(po.quantity)} backordered</small>
          </span>)}</div></td>
        </tr>) : <tr><td colSpan={4}>No items are currently backordered.</td></tr>}
      </tbody></table></div>
      <p className="fieldset-note">Backordered quantity is the unshipped, uncancelled demand on open orders that is not covered by reserved stock or current sellable stock. Available stock is applied to the oldest open orders first. ETA is the next incoming date recorded for the SKU; individual customer PO numbers open their original sales orders.</p>
    </> : null}
  </div>;
}
