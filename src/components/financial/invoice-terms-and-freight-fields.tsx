"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { money } from "@/lib/formatters";
import { formatInvoiceMoneyInput, invoiceFreightAllocation, requiresFreeFreightOverride } from "@/lib/invoice-freight-allocation";

import { invoiceDueDate } from "@/lib/invoice-due-date";

const standardTermDays: Record<string, number> = {
  "Upon Receipt": 0,
  "Net 30": 30,
  "Net 60": 60,
  "Net 90": 90
};

type BrandAmount = "freight" | "dropship" | "tax";
type BrandAmounts = Record<string, Partial<Record<BrandAmount, string>>>;

function toInvoiceTerm(paymentTerms: string) {
  if (paymentTerms === "Net 30") return "Net 30";
  if (paymentTerms === "Net 60" || paymentTerms === "Net 60 Days") return "Net 60";
  if (paymentTerms === "Net 90") return "Net 90";
  if (paymentTerms === "Other") return "Other";
  return "Upon Receipt";
}

export function InvoiceTermsAndFreightFields({
  actualFreightCost,
  brands,
  cancelHref,
  children,
  dropshipFee,
  defaultBrandAmounts,
  defaultCustomerFreightCharge,
  defaultFreightOverrideReason,
  defaultInvoiceDate,
  defaultPaymentDays,
  defaultPaymentTerms,
  shipDate,
  savedCustomerFreightCharge,
}: {
  actualFreightCost: number | null;
  brands: { brand_id: string; brand_name: string; subtotal_amount: number }[];
  cancelHref: string;
  children: ReactNode;
  dropshipFee: number;
  defaultBrandAmounts: BrandAmounts;
  defaultCustomerFreightCharge: number;
  defaultFreightOverrideReason: string;
  defaultInvoiceDate: string;
  defaultPaymentDays: number;
  defaultPaymentTerms: string;
  shipDate: string | null;
  savedCustomerFreightCharge: number;
}) {
  const [invoiceDate, setInvoiceDate] = useState(defaultInvoiceDate);
  const [paymentTerms, setPaymentTerms] = useState(() => toInvoiceTerm(defaultPaymentTerms));
  const [customDays, setCustomDays] = useState(defaultPaymentDays);
  const [customerFreightCharge, setCustomerFreightCharge] = useState(() => formatInvoiceMoneyInput(String(defaultCustomerFreightCharge)));
  const [freightOverrideReason, setFreightOverrideReason] = useState(defaultFreightOverrideReason);
  const [brandAmounts, setBrandAmounts] = useState(defaultBrandAmounts);
  const paymentDays = paymentTerms === "Other" ? customDays : standardTermDays[paymentTerms];
  const shipmentDate = shipDate?.slice(0, 10);
  const dueDate = invoiceDueDate(shipmentDate, paymentDays, invoiceDate);
  const multipleBrands = brands.length > 1;
  const hasDropshipFee = dropshipFee > 0;
  const customerCharge = customerFreightCharge === "" ? NaN : Number(customerFreightCharge);
  const brandPreviews = brands.map((brand) => {
    const amounts = brandAmounts[brand.brand_id];
    const freight = multipleBrands ? Number(amounts?.freight ?? 0) : customerCharge;
    const dropship = hasDropshipFee
      ? multipleBrands ? Number(amounts?.dropship ?? 0) : dropshipFee
      : 0;
    const tax = Number(amounts?.tax ?? 0);
    const invoiceTotal = brand.subtotal_amount + freight + dropship + tax;
    return { ...brand, freight, dropship, tax, invoiceTotal };
  });
  const allocations = brandPreviews.map((brand) => brand.freight);
  const freightSummary = invoiceFreightAllocation(customerCharge, allocations);
  const freightMatches = freightSummary?.remaining === 0;
  const freeFreightOverride = requiresFreeFreightOverride(savedCustomerFreightCharge, customerCharge);
  const missingOverrideReason = freeFreightOverride && !freightOverrideReason.trim();
  const freightWarning = !freightSummary
    ? "Enter valid freight amounts with up to two decimal places."
    : freightSummary.remaining > 0
      ? `${money(freightSummary.remaining)} remaining to allocate. Assign it to the brand invoices before continuing.`
      : freightSummary.remaining < 0
        ? `Brand freight exceeds the customer freight charge by ${money(-freightSummary.remaining)}.`
        : null;
  const dropshipMatches = !hasDropshipFee ||
    invoiceFreightAllocation(dropshipFee, brandPreviews.map((brand) => brand.dropship))?.remaining === 0;
  const shippedProductSubtotal = brands.reduce((total, brand) => total + brand.subtotal_amount, 0);
  const combinedInvoiceTotal = brandPreviews.reduce((total, brand) => total + brand.invoiceTotal, 0);

  function updateBrandAmount(brandId: string, field: BrandAmount, value: string) {
    setBrandAmounts((current) => ({
      ...current,
      [brandId]: { ...current[brandId], [field]: value },
    }));
  }

  return (
    <>
      <fieldset>
        <legend>Invoice Date</legend>
        <div className="form-grid">
          <label>
            Invoice Date
            <input
              name="invoice_date"
              onChange={(event) => setInvoiceDate(event.target.value)}
              required
              type="date"
              value={invoiceDate}
            />
          </label>
        </div>
      </fieldset>
      <fieldset className="invoice-payment-terms">
        <legend>Payment Terms</legend>
        <div className="form-grid form-grid--two">
          <label>
            Payment Due
            <select name="payment_terms" onChange={(event) => setPaymentTerms(event.target.value)} value={paymentTerms}>
              <option value="Upon Receipt">Upon Receipt</option>
              <option value="Net 30">Net 30</option>
              <option value="Net 60">Net 60</option>
              <option value="Net 90">Net 90</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label>
            {paymentTerms === "Other" ? "Custom Payment Days" : "Payment Days"}
            <input
              min="0"
              name="payment_days"
              onChange={(event) => setCustomDays(Number(event.target.value) || 0)}
              readOnly={paymentTerms !== "Other"}
              required
              step="1"
              type="number"
              value={paymentDays ?? 0}
            />
          </label>
          <label>
            Shipment Date
            <input readOnly type={shipmentDate ? "date" : "text"} value={shipmentDate || "Not set"} />
          </label>
          <div>
            <label>
              Calculated Due Date
              <input
                aria-describedby="invoice-due-date-rule"
                readOnly
                type={dueDate ? "date" : "text"}
                value={dueDate || "Not available"}
              />
            </label>
            <p className="field-help" id="invoice-due-date-rule">
              {shipmentDate
                ? "Payment days are added to the shipment date. The invoice date is used only when there is no shipment date."
                : "Payment days are added to the invoice date because this shipment has no saved shipment date."}
            </p>
          </div>
        </div>
      </fieldset>
      <fieldset>
        <legend>Freight Charge</legend>
        <div className="form-grid form-grid--two">
          <div>
            <label>
              Actual Freight Cost (Internal)
              <input readOnly value={actualFreightCost === null ? "Not available" : money(actualFreightCost)} />
            </label>
            {actualFreightCost !== null ? <span className="field-help">Carrier cost from the confirmed shipment.</span> : null}
          </div>
          <div>
            <label>
              Customer Freight Charge
              <input
                min="0"
                name="customer_freight_charge"
                onBlur={(event) => setCustomerFreightCharge(formatInvoiceMoneyInput(event.currentTarget.value))}
                onChange={(event) => setCustomerFreightCharge(event.target.value)}
                required
                step="0.01"
                type="number"
                value={customerFreightCharge}
              />
            </label>
            <span className="field-help">Freight billed to the customer.</span>
          </div>
        </div>
        {freeFreightOverride ? (
          <div className="invoice-freight-warning invoice-freight-override">
            <strong>Free freight override</strong>
            <p>The saved customer freight charge was $0.00. This invoice will bill the customer {money(customerCharge)} for freight.</p>
            <div className="form-grid">
              <label className="full-width-field">
                Free freight override reason
                <textarea
                  maxLength={500}
                  name="freight_override_reason"
                  onChange={(event) => setFreightOverrideReason(event.target.value)}
                  required
                  rows={2}
                  value={freightOverrideReason}
                />
              </label>
            </div>
          </div>
        ) : null}
      </fieldset>
      {children}
      <fieldset>
        <legend>Brand Invoice Allocation</legend>
        {multipleBrands ? (
          <p className="fieldset-note">
            Allocate the customer freight charge across the brand invoices and enter tax for each brand.
            {hasDropshipFee ? ` Allocate the saved ${money(dropshipFee)} drop-ship fee across brands.` : null}
          </p>
        ) : (
          <p className="fieldset-note">
            The customer freight charge is assigned to this brand automatically.
            Enter tax if applicable.
          </p>
        )}
        <div className="table-wrap">
          <table className="editable-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Brand</th>
                <th role="columnheader" scope="col">Shipped Product Total</th>
                <th role="columnheader" scope="col">Freight</th>
                {hasDropshipFee ? <th role="columnheader" scope="col">Drop-ship Fee</th> : null}
                <th role="columnheader" scope="col">Tax</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {brands.map((brand) => (
                <tr key={brand.brand_id} role="row">
                  <td role="cell">
                    {brand.brand_name}
                    <input
                      name="brand_id"
                      type="hidden"
                      value={brand.brand_id}
                    />
                    {!hasDropshipFee ? (
                      <input
                        name={`dropship_${brand.brand_id}`}
                        type="hidden"
                        value={0}
                      />
                    ) : null}
                  </td>
                  <td role="cell">
                    <span aria-hidden="true" className="invoice-create-cell-label">Shipped Product Total</span>
                    {money(brand.subtotal_amount)}
                  </td>
                  <td role="cell">
                    <span aria-hidden="true" className="invoice-create-cell-label">Freight</span>
                    {multipleBrands ? (
                      <input
                        aria-label={`Freight for ${brand.brand_name}`}
                        onBlur={(event) => updateBrandAmount(brand.brand_id, "freight", formatInvoiceMoneyInput(event.currentTarget.value))}
                        onChange={(event) => updateBrandAmount(brand.brand_id, "freight", event.target.value)}
                        min={0}
                        name={`freight_${brand.brand_id}`}
                        step="0.01"
                        type="number"
                        value={brandAmounts[brand.brand_id]?.freight ?? "0.00"}
                      />
                    ) : (
                      <>
                        {Number.isFinite(customerCharge) ? money(customerCharge) : "Not set"}
                        <input
                          name={`freight_${brand.brand_id}`}
                          type="hidden"
                          value={customerFreightCharge}
                        />
                      </>
                    )}
                  </td>
                  {hasDropshipFee ? (
                    <td role="cell">
                      <span aria-hidden="true" className="invoice-create-cell-label">Drop-ship Fee</span>
                      {multipleBrands ? (
                        <input
                          aria-label={`Drop-ship fee for ${brand.brand_name}`}
                          min={0}
                          name={`dropship_${brand.brand_id}`}
                          onBlur={(event) => updateBrandAmount(brand.brand_id, "dropship", formatInvoiceMoneyInput(event.currentTarget.value))}
                          onChange={(event) => updateBrandAmount(brand.brand_id, "dropship", event.target.value)}
                          step="0.01"
                          type="number"
                          value={brandAmounts[brand.brand_id]?.dropship ?? "0.00"}
                        />
                      ) : (
                        <>
                          {money(dropshipFee)}
                          <input
                            name={`dropship_${brand.brand_id}`}
                            type="hidden"
                            value={dropshipFee}
                          />
                        </>
                      )}
                    </td>
                  ) : null}
                  <td role="cell">
                    <span aria-hidden="true" className="invoice-create-cell-label">Tax</span>
                    <input
                      aria-label={`Tax for ${brand.brand_name}`}
                      min={0}
                      name={`tax_${brand.brand_id}`}
                      onBlur={(event) => updateBrandAmount(brand.brand_id, "tax", formatInvoiceMoneyInput(event.currentTarget.value))}
                      onChange={(event) => updateBrandAmount(brand.brand_id, "tax", event.target.value)}
                      step="0.01"
                      type="number"
                      value={brandAmounts[brand.brand_id]?.tax ?? "0.00"}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div aria-live="polite" className="invoice-freight-summary">
          <dl className="invoice-summary-values">
            <div>
              <dt>Total Brand Freight Allocated</dt>
              <dd>{freightSummary ? money(freightSummary.allocated) : "Unavailable"}</dd>
            </div>
            <div>
              <dt>Remaining to Allocate</dt>
              <dd>{freightSummary ? money(Math.max(0, freightSummary.remaining)) : "Unavailable"}</dd>
            </div>
          </dl>
          {freightWarning ? <p className="invoice-freight-warning">{freightWarning}</p> : null}
          {!dropshipMatches ? (
            <p className="field-help">Brand drop-ship fees must add up to {money(dropshipFee)} before continuing.</p>
          ) : null}
        </div>
      </fieldset>
      <section aria-labelledby="invoice-brand-preview-heading" className="invoice-brand-preview">
        <h2 id="invoice-brand-preview-heading">Brand Invoice Preview</h2>
        <div className="invoice-brand-preview-grid">
          {brandPreviews.map((brand) => (
            <div className="invoice-brand-preview-card" key={brand.brand_id}>
              <h3>{brand.brand_name}</h3>
              <dl>
                <div><dt>Shipped Product Subtotal</dt><dd>{money(brand.subtotal_amount)}</dd></div>
                <div><dt>Allocated Customer Freight</dt><dd>{Number.isFinite(brand.freight) ? money(brand.freight) : "Not set"}</dd></div>
                {hasDropshipFee ? <div><dt>Drop-ship Fee</dt><dd>{money(brand.dropship)}</dd></div> : null}
                <div><dt>Tax</dt><dd>{money(brand.tax)}</dd></div>
                <div className="invoice-brand-preview-total">
                  <dt>Calculated Invoice Total</dt>
                  <dd>{Number.isFinite(brand.invoiceTotal) ? money(brand.invoiceTotal) : "Not available"}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
        <dl className="invoice-summary-values invoice-brand-preview-summary">
          <div>
            <dt>Total Shipped Product Subtotal</dt>
            <dd>{money(shippedProductSubtotal)}</dd>
          </div>
          <div className="invoice-brand-preview-combined">
            <dt>Combined Invoice Total</dt>
            <dd>{Number.isFinite(combinedInvoiceTotal) ? money(combinedInvoiceTotal) : "Not available"}</dd>
          </div>
        </dl>
      </section>
      <div aria-live="polite" className="invoice-continue-requirements" id="invoice-continue-requirements">
        {freightWarning ? <p className="invoice-freight-warning">{freightWarning}</p> : null}
        {missingOverrideReason ? (
          <p className="invoice-freight-warning">Enter a free freight override reason before continuing.</p>
        ) : null}
      </div>
      <div className="form-actions">
        <button
          aria-describedby="invoice-continue-requirements"
          className="primary-action"
          disabled={!freightMatches || !dropshipMatches || missingOverrideReason}
          type="submit"
        >
          Continue to Invoice Confirmation
        </button>
        <Link
          className="secondary-action secondary-action--light"
          href={cancelHref}
        >
          Cancel
        </Link>
      </div>
    </>
  );
}
