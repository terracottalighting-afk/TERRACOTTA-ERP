import Link from "next/link";
import { Fragment } from "react";

import { InvoicePostSubmitButton } from "@/components/financial/invoice-post-submit-button";
import { InvoiceWorkflowBreadcrumb } from "@/components/financial/invoice-workflow-breadcrumb";
import { dateLabel, money } from "@/lib/formatters";
import { invoiceCommissionAmount } from "@/lib/invoice-commission";
import { invoiceDueDate } from "@/lib/invoice-due-date";
import { requiresFreeFreightOverride } from "@/lib/invoice-freight-allocation";
import { invoiceDraftHref, readInvoiceCommissionOverrides, type InvoiceDraftQuery } from "@/lib/invoice-setup-draft";

type InvoiceAllocationMap = Record<string, number>;

type InvoiceQueuePackingList = {
  brandSummaries: {
    brand_id: string;
    brand_name: string;
    lineTotals: number[];
    subtotal_amount: number;
  }[];
  customer_name: string;
  customer_po_number_snapshot: string;
  dropship_fee_amount: number;
  freight_shipment: { id: string; freight_shipment_number: string } | null;
  id: string;
  packing_list_number: string;
  sales_order_id: string;
  sales_order_number: string | null;
  ship_date: string | null;
  shipping_fee: number;
  commission: {
    agencyName: string | null;
    agencyDefaultPercent?: number;
    defaultPayable: boolean;
    eligible: boolean;
    territoryLabel: string | null;
    unavailableReason: string | null;
  };
};

export async function InvoiceConfirmationPage({
  draftQuery,
  loadPackingLists,
  packingListId,
  parseInvoiceAllocations,
  saveAction,
}: {
  draftQuery: InvoiceDraftQuery;
  loadPackingLists: () => Promise<InvoiceQueuePackingList[]>;
  packingListId?: string;
  parseInvoiceAllocations: (
    value: string | undefined,
  ) => InvoiceAllocationMap | null;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  const packingLists = await loadPackingLists();
  const packingList = packingLists.find((item) => item.id === packingListId);
  const invoiceDate = draftQuery.invoice_date || new Date().toISOString().slice(0, 10);
  const paymentTerms = draftQuery.invoice_payment_terms;
  const paymentDays = Number(draftQuery.invoice_payment_days);
  const freightCharge = Number(draftQuery.invoice_customer_freight);
  const freightOverrideReason = draftQuery.invoice_freight_override_reason?.trim() ?? "";
  const freeFreightOverride = packingList &&
    requiresFreeFreightOverride(Number(packingList.shipping_fee), freightCharge);
  const freightAllocations = parseInvoiceAllocations(draftQuery.invoice_freight_allocations);
  const dropshipAllocations = parseInvoiceAllocations(draftQuery.invoice_dropship_allocations);
  const taxAllocations = parseInvoiceAllocations(draftQuery.invoice_tax_allocations);
  const commissionOverrides = readInvoiceCommissionOverrides(draftQuery.invoice_commission_overrides);
  const setupUrl = invoiceDraftHref("invoice-create", packingListId, draftQuery);
  const backToSetup = (
    <Link className="secondary-action secondary-action--light" href={setupUrl}>
      Back to Invoice Setup
    </Link>
  );
  const multipleBrands = packingList ? packingList.brandSummaries.length > 1 : true;
  const breadcrumb = <InvoiceWorkflowBreadcrumb currentPage="Confirm Invoices" listPage={draftQuery.financial_page} />;
  const pageHeader = (
    <header className="invoice-confirmation-header">
      <h1>Confirm Brand-specific Invoice{multipleBrands ? "s" : ""}</h1>
      {packingList ? (
        <dl className="invoice-create-source">
          <div>
            <dt>Packing List</dt>
            <dd><Link className="subtle-link" href={`/?module=packing-list-document&packing_list=${packingList.id}`}>{packingList.packing_list_number}</Link></dd>
          </div>
          <div>
            <dt>Shipment</dt>
            <dd>
              {packingList.freight_shipment ? (
                <Link className="subtle-link" href={`/?module=shipment-detail&shipment=${packingList.freight_shipment.id}`}>
                  {packingList.freight_shipment.freight_shipment_number}
                </Link>
              ) : "Not linked"}
            </dd>
          </div>
          <div><dt>Customer</dt><dd>{packingList.customer_name}</dd></div>
          <div>
            <dt>Sales Order</dt>
            <dd>
              {packingList.sales_order_number ? (
                <Link className="subtle-link" href={`/?module=orders&order=${packingList.sales_order_id}`}>{packingList.sales_order_number}</Link>
              ) : "Not available"}
            </dd>
          </div>
          <div><dt>Customer PO</dt><dd>{packingList.customer_po_number_snapshot.trim() || "Not set"}</dd></div>
        </dl>
      ) : null}
    </header>
  );
  if (
    !packingList ||
    !Number.isInteger(paymentDays) ||
    paymentDays < 0 ||
    !Number.isFinite(freightCharge) ||
    freightCharge < 0 ||
    (freeFreightOverride && (!freightOverrideReason || freightOverrideReason.length > 500)) ||
    !freightAllocations ||
    !dropshipAllocations ||
    !taxAllocations ||
    !commissionOverrides ||
    Object.values(commissionOverrides).some(({ percent }) =>
      percent !== null && (!Number.isFinite(percent) || percent < 0 || percent > 100),
    )
  ) {
    return <>
      {breadcrumb}
      <section className="dashboard-panel invoice-confirmation-panel">
        {pageHeader}
        <div className="form-alert">
          The invoice setup could not be confirmed. Return to invoice setup and
          try again.
        </div>
        <div className="form-actions invoice-confirmation-actions">{backToSetup}</div>
      </section>
    </>;
  }

  const dueDate = invoiceDueDate(packingList.ship_date, paymentDays, invoiceDate);
  const hasDropshipFee = Number(packingList.dropship_fee_amount ?? 0) > 0;
  const brandRows = packingList.brandSummaries.map((brand) => {
    const freight = Number(freightAllocations[brand.brand_id] ?? 0);
    const dropship = hasDropshipFee ? Number(dropshipAllocations[brand.brand_id] ?? 0) : 0;
    const tax = Number(taxAllocations[brand.brand_id] ?? 0);
    const commission = commissionOverrides[brand.brand_id];
    const paysCommission =
      packingList.commission.eligible &&
      (commission?.payable ?? packingList.commission.defaultPayable);
    const rate = Math.round(
      (commission?.percent ?? packingList.commission.agencyDefaultPercent ?? 0) * 100,
    ) / 100;
    return {
      ...brand,
      freight,
      dropship,
      tax,
      paysCommission,
      rate,
      commissionPayable: paysCommission ? invoiceCommissionAmount(brand.lineTotals, rate) : 0,
      invoiceTotal: brand.subtotal_amount + freight + dropship + tax,
    };
  });
  const combinedInvoiceTotal = brandRows.reduce((cents, row) => cents + Math.round(row.invoiceTotal * 100), 0) / 100;
  const totalCommissionPayable = brandRows.reduce((cents, row) => cents + Math.round(row.commissionPayable * 100), 0) / 100;
  const invoiceReview = {
    invoiceDate,
    shipmentDate: packingList.ship_date,
    dueDate,
    brands: Object.fromEntries(brandRows.map((row) => [row.brand_id, {
      subtotal: row.subtotal_amount.toFixed(2),
      freight: row.freight.toFixed(2),
      dropship: row.dropship.toFixed(2),
      tax: row.tax.toFixed(2),
      invoiceTotal: row.invoiceTotal.toFixed(2),
      commissionPayable: row.paysCommission,
      commissionAmount: row.commissionPayable.toFixed(2),
      commissionRate: row.paysCommission ? row.rate : null,
      commissionPayee: row.paysCommission ? packingList.commission.agencyName : null,
    }])),
  };
  return <>
    {breadcrumb}
    <section className="dashboard-panel invoice-confirmation-panel">
      {pageHeader}
      <dl className="invoice-confirmation-summary">
        <div>
          <dt>Shipment Date</dt>
          <dd>{dateLabel(packingList.ship_date)}</dd>
        </div>
        <div>
          <dt>Invoice Date</dt>
          <dd>{dateLabel(invoiceDate)}</dd>
        </div>
        <div>
          <dt>Payment Terms</dt>
          <dd>{paymentTerms || "Upon Receipt"}</dd>
        </div>
        <div>
          <dt>Invoice Due Date</dt>
          <dd>{dateLabel(dueDate)}</dd>
        </div>
        <div>
          <dt>Customer Freight Charge</dt>
          <dd>{money(freightCharge)}</dd>
        </div>
      </dl>
      {freeFreightOverride ? (
        <div className="invoice-freight-warning">
          <strong>Free freight override</strong>
          <p>The customer will be billed {money(freightCharge)} for freight. Reason: {freightOverrideReason}</p>
        </div>
      ) : null}
      <section className="invoice-confirmation-review">
        <h2>Brand Invoice Review</h2>
        {packingList.commission.eligible ? (
          <p className="fieldset-note">
            Commission is based on shipped product line totals after discounts,
            excluding freight, drop-ship fees, and tax. Each line is rounded to cents.
          </p>
        ) : null}
        <div className="table-wrap">
          <table className="editable-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Brand</th>
                <th className="invoice-review-money" role="columnheader" scope="col">Shipped Product Total</th>
                <th className="invoice-review-money" role="columnheader" scope="col">Freight</th>
                {hasDropshipFee ? <th className="invoice-review-money" role="columnheader" scope="col">Drop-ship Fee</th> : null}
                <th className="invoice-review-money" role="columnheader" scope="col">Tax</th>
                <th role="columnheader" scope="col">Commission</th>
                <th className="invoice-review-money" role="columnheader" scope="col">Invoice Total</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {brandRows.map((brand) => (
                  <tr key={brand.brand_id} role="row">
                    <td role="cell">{brand.brand_name}</td>
                    <td className="invoice-review-money" role="cell"><span aria-hidden="true" className="invoice-create-cell-label">Shipped Product Total</span>{money(brand.subtotal_amount)}</td>
                    <td className="invoice-review-money" role="cell"><span aria-hidden="true" className="invoice-create-cell-label">Freight</span>{money(brand.freight)}</td>
                    {hasDropshipFee ? <td className="invoice-review-money" role="cell"><span aria-hidden="true" className="invoice-create-cell-label">Drop-ship Fee</span>{money(brand.dropship)}</td> : null}
                    <td className="invoice-review-money" role="cell"><span aria-hidden="true" className="invoice-create-cell-label">Tax</span>{money(brand.tax)}</td>
                    <td role="cell">
                      <span aria-hidden="true" className="invoice-create-cell-label">Commission</span>
                      <strong>{money(brand.commissionPayable)}</strong>
                      <span className="invoice-confirmation-commission-basis">
                        {brand.paysCommission
                          ? `${money(brand.subtotal_amount)} × ${brand.rate}%`
                          : "No commission payable"}
                      </span>
                      {brand.paysCommission ? (
                        <span className="invoice-confirmation-commission-basis">
                          Payee {packingList.commission.agencyName}
                        </span>
                      ) : null}
                    </td>
                    <td className="invoice-review-money" role="cell">
                      <span aria-hidden="true" className="invoice-create-cell-label">Invoice Total</span>
                      <strong>{money(brand.invoiceTotal)}</strong>
                    </td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="invoice-summary-values invoice-confirmation-totals">
          <div>
            <dt>Combined Invoice Total</dt>
            <dd>{money(combinedInvoiceTotal)}</dd>
          </div>
          <div>
            <dt>Total Commission Payable <small>Internal payable</small></dt>
            <dd>{money(totalCommissionPayable)}</dd>
          </div>
        </dl>
      </section>
      <form action={saveAction} className="form-actions invoice-confirmation-actions">
        <input name="packing_list_id" type="hidden" value={packingList.id} />
        <input name="financial_page" type="hidden" value={draftQuery.financial_page ?? ""} />
        <input name="invoice_review" type="hidden" value={JSON.stringify(invoiceReview)} />
        <input
          name="invoice_date"
          type="hidden"
          value={invoiceDate}
        />
        <input
          name="payment_terms"
          type="hidden"
          value={paymentTerms || "Upon Receipt"}
        />
        <input name="payment_days" type="hidden" value={paymentDays} />
        <input
          name="customer_freight_charge"
          type="hidden"
          value={freightCharge}
        />
        {freeFreightOverride ? <input name="freight_override_reason" type="hidden" value={freightOverrideReason} /> : null}
        <input
          name="commission_overrides"
          type="hidden"
          value={JSON.stringify(commissionOverrides)}
        />
        <input
          name="commission_override_reasons"
          type="hidden"
          value={draftQuery.invoice_commission_override_reasons || "{}"}
        />
        {packingList.brandSummaries.map((brand) => (
          <Fragment key={brand.brand_id}>
            <input name="brand_id" type="hidden" value={brand.brand_id} />
            <input
              name={`freight_${brand.brand_id}`}
              type="hidden"
              value={freightAllocations[brand.brand_id] ?? 0}
            />
            <input
              name={`dropship_${brand.brand_id}`}
              type="hidden"
              value={dropshipAllocations[brand.brand_id] ?? 0}
            />
            <input
              name={`tax_${brand.brand_id}`}
              type="hidden"
              value={taxAllocations[brand.brand_id] ?? 0}
            />
          </Fragment>
        ))}
        <InvoicePostSubmitButton multipleBrands={multipleBrands} />
        {backToSetup}
      </form>
    </section>
  </>;
}
