import Link from "next/link";

import { StatusBadge } from "@/components/ui";
import type { AgencyPackingList } from "@/lib/agency-order-packing-lists";
import { dateLabel } from "@/lib/formatters";

export function AgencyOrderPackingLists({ orderNumber, packingLists }: {
  orderNumber: string;
  packingLists: AgencyPackingList[];
}) {
  return (
    <div className="agency-order-packing-panel">
      {packingLists.length ? (
        <table className="data-table agency-order-packing-table">
          <caption className="sr-only">Packing lists for {orderNumber}</caption>
          <thead>
            <tr>
              <th scope="col">Packing List No.</th>
              <th scope="col">Shipped Date</th>
              <th scope="col">Brand Invoices</th>
            </tr>
          </thead>
          <tbody>
            {packingLists.map((packingList) => (
              <tr key={packingList.id}>
                <td>
                  <Link className="table-link" href={"/?module=packing-list-document&packing_list=" + packingList.id}>
                    {packingList.packing_list_number}
                  </Link>
                </td>
                <td>{packingList.ship_date ? dateLabel(packingList.ship_date) : "Not shipped"}</td>
                <td>
                  {packingList.invoices.length ? (
                    <ul className="agency-packing-invoices" role="list">
                      {packingList.invoices.map((invoice) => (
                        <li key={invoice.id}>
                          <span>{invoice.brand_name_snapshot}</span>
                          <Link className="table-link" href={"/?module=invoice-document&invoice=" + invoice.id}>
                            {invoice.invoice_number}
                          </Link>
                          <StatusBadge tone={invoice.payment_status === "paid" ? "good" : "warn"} value={invoice.payment_status} />
                          {invoice.invoice_status === "void" ? <StatusBadge value="Void" /> : null}
                        </li>
                      ))}
                    </ul>
                  ) : "No invoice yet"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="fieldset-note">No packing lists yet</p>}
    </div>
  );
}
