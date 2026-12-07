import Link from "next/link";
import { numberFormatter } from "@/lib/formatters";
import { orderDetailHref } from "@/lib/order-navigation";

export function InventoryStockMetrics({ onHand, available, secondary, availableLabel = "Available" }: {
  onHand: number;
  available: number;
  availableLabel?: string;
  secondary: { label: string; quantity: number; href?: string };
}) {
  return (
    <dl className="product-stock-metrics">
      <div><dt>On Hand</dt><dd>{numberFormatter.format(onHand)}</dd></div>
      <div><dt>{secondary.label}</dt><dd>{secondary.href ? (
        <Link className="table-link" href={secondary.href} aria-label={`View orders reserving ${numberFormatter.format(secondary.quantity)} sets`}>
          {numberFormatter.format(secondary.quantity)}
        </Link>
      ) : numberFormatter.format(secondary.quantity)}</dd></div>
      <div><dt>{availableLabel}</dt><dd>{numberFormatter.format(available)}</dd></div>
    </dl>
  );
}

export type WarehouseStockSummary = {
  warehouseId: string;
  warehouseName: string;
  eligibleSets: number;
  legacyReduction: number;
  reserved: number;
  available: number;
};

export type StockReservationOrder = {
  warehouseId: string;
  orderId: string;
  orderNumber: string;
  sets: number;
};

export function WarehouseStockAvailability({ stock, orders }: { stock: WarehouseStockSummary[]; orders: StockReservationOrder[] }) {
  return <section id="product-order-reservations" className="data-section">
    <div className="section-title"><h3>Availability by fulfillment warehouse</h3></div>
      {stock.length ? <div className="table-wrap"><table>
        <thead><tr>
          <th scope="col">Warehouse</th>
          <th scope="col">Eligible before reservations</th>
          <th scope="col">Reserved for unshipped orders</th>
          <th scope="col">Available to sell</th>
        </tr></thead>
        <tbody>{stock.map((warehouse) => {
          const warehouseOrders = orders.filter((order) => order.warehouseId === warehouse.warehouseId);
          return <tr key={warehouse.warehouseId}>
            <th scope="row">{warehouse.warehouseName}</th>
            <td>{numberFormatter.format(warehouse.eligibleSets)}
              {warehouse.legacyReduction > 0 ? <div className="inventory-summary-note">{numberFormatter.format(warehouse.legacyReduction)} excluded for legacy reconciliation</div> : null}
            </td>
            <td>{numberFormatter.format(warehouse.reserved)}
              {warehouseOrders.length ? <ul>{warehouseOrders.map((order) => <li key={order.orderId}>
                <Link className="table-link" href={orderDetailHref(order.orderId)}>{order.orderNumber}</Link>
                {" · "}{numberFormatter.format(order.sets)}
              </li>)}</ul> : null}
            </td>
            <td><strong>{numberFormatter.format(warehouse.available)}</strong></td>
          </tr>;
        })}</tbody>
      </table></div> : <p className="inventory-summary-note">No warehouse stock or reservations recorded.</p>}
  </section>;
}
