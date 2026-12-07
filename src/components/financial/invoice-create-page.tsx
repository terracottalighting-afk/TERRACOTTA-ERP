import Link from "next/link";

import { InvoiceCommissionFields } from "@/components/financial/invoice-commission-fields";
import { InvoiceSetupForm } from "@/components/financial/invoice-setup-form";
import { InvoiceTermsAndFreightFields } from "@/components/financial/invoice-terms-and-freight-fields";
import { InvoiceWorkflowBreadcrumb } from "@/components/financial/invoice-workflow-breadcrumb";
import { formatInvoiceMoneyInput } from "@/lib/invoice-freight-allocation";
import {
  invoiceDraftHref,
  pendingInvoiceListHref,
  readInvoiceCommissionOverrides,
  readInvoiceCommissionReasons,
  type InvoiceDraftQuery,
} from "@/lib/invoice-setup-draft";

type InvoiceQueuePackingList = {
  brandSummaries: {
    brand_id: string;
    brand_name: string;
    subtotal_amount: number;
  }[];
  customer_name: string;
  customer_po_number_snapshot: string;
  dropship_fee_amount: number;
  freight_shipment: { id: string; freight_shipment_number: string; freight_cost: number; status: string } | null;
  id: string;
  invoiceFreightCharge: number;
  packing_list_number: string;
  payment_days: number;
  payment_terms: string;
  sales_order_id: string;
  sales_order_number: string | null;
  ship_date: string | null;
  shipping_fee: number;
  freightTerm: string;
  is_dropship: boolean;
  commission: {
    agencyName: string | null;
    defaultPayable: boolean;
    defaultPercent: number | null;
    eligible: boolean;
    repName?: string;
    territoryLabel: string | null;
    unavailableReason: string | null;
  };
};

export async function InvoiceCreatePage({
  draftQuery,
  error,
  loadPackingLists,
  packingListId,
  parseInvoiceAllocations,
  saveAction,
}: {
  draftQuery: InvoiceDraftQuery;
  error?: string;
  loadPackingLists: () => Promise<InvoiceQueuePackingList[]>;
  packingListId?: string;
  parseInvoiceAllocations: (value: string | undefined) => Record<string, number> | null;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  const packingLists = await loadPackingLists();
  const packingList = packingLists.find((item) => item.id === packingListId);
  const shipment = packingList?.freight_shipment;
  const pendingListUrl = pendingInvoiceListHref(draftQuery.financial_page);
  const breadcrumb = <InvoiceWorkflowBreadcrumb currentPage="Create Invoice" listPage={draftQuery.financial_page} />;
  const pageHeader = (
    <header className="invoice-create-header">
      <h1>Invoice Setup</h1>
      {packingList && (
        <>
          <p className="invoice-create-customer">{packingList.customer_name}</p>
          <dl className="invoice-create-source">
            <div><dt>Packing List</dt><dd>{packingList.packing_list_number}</dd></div>
            <div>
              <dt>Shipment</dt>
              <dd>
                {shipment ? (
                  <Link className="subtle-link" href={`/?module=shipment-detail&shipment=${shipment.id}`}>
                    {shipment.freight_shipment_number}
                  </Link>
                ) : "Not linked"}
              </dd>
            </div>
            <div>
              <dt>Sales Order</dt>
              <dd>
                {packingList.sales_order_number ? (
                  <Link className="subtle-link" href={`/?module=orders&order=${packingList.sales_order_id}`}>
                    {packingList.sales_order_number}
                  </Link>
                ) : "Not available"}
              </dd>
            </div>
            <div><dt>Customer PO</dt><dd>{packingList.customer_po_number_snapshot.trim() || "Not set"}</dd></div>
          </dl>
        </>
      )}
    </header>
  );

  if (!packingList) {
    return <>
      {breadcrumb}
      <section className="dashboard-panel invoice-create-panel">
        {pageHeader}
        <div className="form-alert">
          This packing list is not available for invoice creation.
        </div>
        <Link className="secondary-action" href={pendingListUrl}>
          Back to Pending for Invoicing List
        </Link>
      </section>
    </>;
  }
  const actualFreightCost = shipment?.status === "shipped" || shipment?.status === "delivered"
    ? shipment.freight_cost
    : null;
  const freight = parseInvoiceAllocations(draftQuery.invoice_freight_allocations);
  const dropship = parseInvoiceAllocations(draftQuery.invoice_dropship_allocations);
  const tax = parseInvoiceAllocations(draftQuery.invoice_tax_allocations);
  const defaultBrandAmounts = Object.fromEntries(
    packingList.brandSummaries.map(({ brand_id }) => [brand_id, {
      freight: formatInvoiceMoneyInput(String(freight?.[brand_id] ?? 0)),
      dropship: formatInvoiceMoneyInput(String(dropship?.[brand_id] ?? 0)),
      tax: formatInvoiceMoneyInput(String(tax?.[brand_id] ?? 0)),
    }]),
  );
  const draftHref = invoiceDraftHref("invoice-create", packingList.id, draftQuery);

  return <>
    {breadcrumb}
    <section className="dashboard-panel invoice-create-panel">
      {pageHeader}
      {error ? (
        <div className="form-alert">{error}</div>
      ) : null}
      <InvoiceSetupForm
        action={saveAction}
        draftHref={draftHref}
        key={draftHref}
        packingListId={packingList.id}
      >
        <input name="packing_list_id" type="hidden" value={packingList.id} />
        <input name="financial_page" type="hidden" value={draftQuery.financial_page ?? ""} />
        <InvoiceTermsAndFreightFields
          actualFreightCost={actualFreightCost}
          brands={packingList.brandSummaries}
          cancelHref={pendingListUrl}
          dropshipFee={packingList.dropship_fee_amount}
          defaultBrandAmounts={defaultBrandAmounts}
          defaultCustomerFreightCharge={Number(draftQuery.invoice_customer_freight ?? packingList.invoiceFreightCharge ?? 0)}
          defaultFreightOverrideReason={draftQuery.invoice_freight_override_reason ?? ""}
          defaultInvoiceDate={draftQuery.invoice_date || new Date().toISOString().slice(0, 10)}
          defaultPaymentDays={Number(draftQuery.invoice_payment_days ?? packingList.payment_days ?? 0)}
          defaultPaymentTerms={
            draftQuery.invoice_payment_terms ?? packingList.payment_terms ?? "Prepaid / No Credit"
          }
          shipDate={packingList.ship_date}
          savedCustomerFreightCharge={Number(packingList.shipping_fee)}
        >
          <fieldset>
            <legend>Commission</legend>
            {packingList.commission.eligible ? (
              <>
                <div className="invoice-commission-payee">
                  <span>Commission Payee</span>
                  <strong>{packingList.commission.agencyName}</strong>
                </div>
                <p className="fieldset-note">
                  {packingList.commission.territoryLabel} territory
                  {packingList.commission.repName
                    ? ` · ${packingList.commission.repName} is the assigned sales rep for territory reference.`
                    : " · No sales rep assigned."}
                </p>
                <InvoiceCommissionFields
                  brands={packingList.brandSummaries}
                  defaultOverrides={readInvoiceCommissionOverrides(draftQuery.invoice_commission_overrides) ?? {}}
                  defaultPayable={packingList.commission.defaultPayable}
                  defaultPercent={packingList.commission.defaultPercent}
                  defaultReasons={readInvoiceCommissionReasons(draftQuery.invoice_commission_override_reasons)}
                />
              </>
            ) : (
              <p className="fieldset-note">
                No commission will be created. {packingList.commission.unavailableReason}
              </p>
            )}
          </fieldset>
        </InvoiceTermsAndFreightFields>
      </InvoiceSetupForm>
    </section>
  </>;
}
