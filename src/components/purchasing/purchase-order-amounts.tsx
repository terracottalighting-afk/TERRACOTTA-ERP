import { expectedImportTariff } from "@/lib/purchasing";
import { formatVendorPrice } from "@/lib/vendor-price-currency";

export type PurchaseOrderAmountsData = {
  currency: string;
  subtotal_amount: number;
  freight_amount: number;
  total_amount: number;
};

export function PurchaseOrderAmounts({ order, tariffRatePercent }: { order: PurchaseOrderAmountsData; tariffRatePercent?: number }) {
  const tariff = tariffRatePercent === undefined ? null : expectedImportTariff(order.subtotal_amount, tariffRatePercent);

  return (
    <article className="info-panel">
      <h3>Purchase Order Amounts</h3>
      <dl>
        <div><dt>Product Subtotal</dt><dd>{formatVendorPrice(order.subtotal_amount, order.currency)}</dd></div>
        <div><dt>Expected Freight Cost</dt><dd>{formatVendorPrice(order.freight_amount, order.currency)}</dd></div>
        <div><dt>PO Total</dt><dd>{formatVendorPrice(order.total_amount, order.currency)}</dd></div>
        {tariff !== null ? <>
          <div><dt>Expected Import Tariff ({tariffRatePercent}%)</dt><dd>{formatVendorPrice(tariff, order.currency)}</dd></div>
          <div><dt>Estimated Landed Total</dt><dd>{formatVendorPrice(order.total_amount + tariff, order.currency)}</dd></div>
        </> : null}
      </dl>
    </article>
  );
}
