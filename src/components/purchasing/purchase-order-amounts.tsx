import { estimatedLandedTotal, expectedImportTariff, poDiscrepancy } from "@/lib/purchasing";
import { formatVendorPrice } from "@/lib/vendor-price-currency";

export type PurchaseOrderAmountsData = {
  financialMismatch?: boolean;
  tariffRatePercent?: number;
  currency: string;
  subtotal_amount: number;
  freight_amount: number;
  total_amount: number;
};

export function PurchaseOrderAmounts({ order, tariffRatePercent, compact }: { compact?:boolean; order: PurchaseOrderAmountsData; tariffRatePercent?: number }) {
  if (order.financialMismatch) return <div role="alert" className="form-alert">{poDiscrepancy}</div>;
  const tariff = tariffRatePercent === undefined ? null : expectedImportTariff(order.subtotal_amount, tariffRatePercent);

  return (
    <article className={compact?"pod-section pod-money":"info-panel"}>
      <h3>{compact?"Financial Summary":"Purchase Order Amounts"}</h3>
      <dl>
        <div><dt>{compact?"Merchandise Subtotal":"Product Subtotal"}</dt><dd>{formatVendorPrice(order.subtotal_amount, order.currency)}</dd></div>
        <div><dt>{compact?"Expected Freight":"Expected Freight Cost"}</dt><dd>{formatVendorPrice(order.freight_amount, order.currency)}</dd></div>
        <div><dt>PO Total</dt><dd>{formatVendorPrice(order.total_amount, order.currency)}</dd></div>
        {tariff !== null ? <>
          <div><dt>{compact?"Est. Import Tariff":"Expected Import Tariff"} ({tariffRatePercent}%)</dt><dd>{formatVendorPrice(tariff, order.currency)}</dd></div>
          <div><dt>{compact?"Est. Landed Cost":"Estimated Landed Total"}</dt><dd>{formatVendorPrice(estimatedLandedTotal(order.total_amount, tariff), order.currency)}</dd></div>
        </> : null}
      </dl>
    </article>
  );
}
