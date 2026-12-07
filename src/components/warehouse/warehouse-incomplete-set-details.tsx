import { numberFormatter } from "@/lib/formatters";
import type { inventorySetsByWarehouse } from "@/lib/inventory-incomplete-sets";
import { isQuarantineZone } from "@/lib/inventory-quantity";
import type { WarehouseDashboardData } from "@/lib/warehouse-dashboard";

type StockBalance = WarehouseDashboardData["inventory"][number];
type SetBalance = StockBalance & { usableForSets: boolean };
export type WarehouseSetDetails = ReturnType<typeof inventorySetsByWarehouse<SetBalance>>[number];

function conditionLabel(row: SetBalance) {
  const condition = String(row.condition).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  if (isQuarantineZone(row.zoneCode)) return `Quarantine · ${condition}`;
  return condition;
}

function BalanceLocations({ balances }: { balances: SetBalance[] }) {
  if (!balances.length) return <span className="warehouse-sku-quantity-detail">No stock</span>;
  return <ul className="warehouse-box-locations">
    {[...balances].sort((a, b) => a.locationLabel.localeCompare(b.locationLabel)).map((row) => <li key={row.id}>
      <strong>{row.locationLabel}</strong> · {conditionLabel(row)} · {numberFormatter.format(row.onHand)} {row.onHand === 1 ? "box" : "boxes"}
      {!row.usableForSets ? <span className="warehouse-box-excluded"> · Excluded from sets</span> : null}
    </li>)}
  </ul>;
}

export function WarehouseIncompleteSetDetails({ sku, warehouses, boxTypeLabel }: {
  sku: string;
  warehouses: WarehouseSetDetails[];
  boxTypeLabel: (row: StockBalance) => string;
}) {
  return <div className="warehouse-set-details">
    {warehouses.map((warehouse) => <section className="warehouse-set-location" key={warehouse.warehouseId}>
      <h4>{warehouse.warehouseName}{warehouse.warehouseInactive ? " (inactive)" : ""}</h4>
      <p>{numberFormatter.format(warehouse.completeSets)} complete {warehouse.completeSets === 1 ? "set" : "sets"} · {numberFormatter.format(warehouse.unmatched)} unmatched usable {warehouse.unmatched === 1 ? "box" : "boxes"}</p>
      <div aria-label={`${sku} box requirements at ${warehouse.warehouseName}`} className="table-wrap" role="region" tabIndex={0}>
        <table className="warehouse-inventory-table warehouse-required-box-table">
          <caption className="sr-only">Required boxes for {sku} at {warehouse.warehouseName}</caption>
          <thead><tr>
            <th scope="col">Required box</th><th scope="col">Per set</th><th scope="col">Stock by location and condition</th>
            <th scope="col">Total on hand</th><th scope="col">Excluded</th><th scope="col">Used in capacity</th><th scope="col">Unmatched usable</th>
          </tr></thead>
          <tbody>{warehouse.requiredBoxes.map((box) => <tr key={box.id}>
            <th scope="row">{box.label}</th><td>{numberFormatter.format(box.quantityPerSet)}</td>
            <td><BalanceLocations balances={box.locations} /></td>
            <td>{numberFormatter.format(box.total)}</td><td>{numberFormatter.format(box.excluded)}</td>
            <td>{numberFormatter.format(box.used)}</td><td>{numberFormatter.format(box.unmatched)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {warehouse.otherBalances.length ? (
        <div className="warehouse-set-other-balances">
          <strong>Stock outside the required box types</strong>
          <ul>{warehouse.otherBalances.map((row) => <li key={row.id}>
            {boxTypeLabel(row)} · {row.locationLabel} · {conditionLabel(row)} · {numberFormatter.format(row.onHand)} on hand
          </li>)}</ul>
        </div>
      ) : null}
    </section>)}
  </div>;
}
