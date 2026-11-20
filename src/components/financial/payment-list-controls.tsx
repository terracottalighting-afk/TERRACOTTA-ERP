"use client";

import { useState } from "react";

export type PaymentListFilters = {
  advanced?: string;
  customer?: string;
  dateFrom?: string;
  dateTo?: string;
  invoice?: string;
  method?: string;
  po?: string;
  query?: string;
  status?: string;
};

function PreservedAdvancedFilters({
  advanced,
  customer,
  dateFrom,
  dateTo,
  invoice,
  method,
  po,
  status,
}: PaymentListFilters) {
  if (advanced !== "1") return null;
  return (
    <>
      <input name="payment_advanced" type="hidden" value="1" />
      {dateFrom ? <input name="payment_date_from" type="hidden" value={dateFrom} /> : null}
      {dateTo ? <input name="payment_date_to" type="hidden" value={dateTo} /> : null}
      {customer ? <input name="payment_customer" type="hidden" value={customer} /> : null}
      {po ? <input name="payment_po" type="hidden" value={po} /> : null}
      {invoice ? <input name="payment_invoice" type="hidden" value={invoice} /> : null}
      {method ? <input name="payment_method_filter" type="hidden" value={method} /> : null}
      {status ? <input name="payment_status_filter" type="hidden" value={status} /> : null}
    </>
  );
}

export function PaymentListControls(filters: PaymentListFilters) {
  const [showAdvanced, setShowAdvanced] = useState(filters.advanced === "1");
  const clearHref = `/?module=invoices&financial_section=payments${filters.query ? `&payment_q=${encodeURIComponent(filters.query)}` : ""}`;

  return (
    <div className="financial-invoice-controls payment-list-controls">
      <div className="order-list-controls">
        <form className="order-search-form" method="get">
          <input name="module" type="hidden" value="invoices" />
          <input name="financial_section" type="hidden" value="payments" />
          <PreservedAdvancedFilters {...filters} />
          <label className="sr-only" htmlFor="payment-list-search">
            Search payments
          </label>
          <input
            defaultValue={filters.query ?? ""}
            id="payment-list-search"
            name="payment_q"
            placeholder="PO#, invoice#, or customer name"
          />
          <button
            aria-label="Search payments"
            className="icon-button"
            title="Search payments"
            type="submit"
          >
            ⌕
          </button>
        </form>
        <button
          className="text-action"
          onClick={() => setShowAdvanced((visible) => !visible)}
          type="button"
        >
          {showAdvanced ? "Hide Advanced Search" : "Advanced Search"}
        </button>
      </div>
      {showAdvanced ? (
        <form className="invoice-advanced-search" method="get">
          <input name="module" type="hidden" value="invoices" />
          <input name="financial_section" type="hidden" value="payments" />
          <input name="payment_advanced" type="hidden" value="1" />
          {filters.query ? <input name="payment_q" type="hidden" value={filters.query} /> : null}
          <label>
            Payment Date From
            <input defaultValue={filters.dateFrom ?? ""} name="payment_date_from" type="date" />
          </label>
          <label>
            Payment Date To
            <input defaultValue={filters.dateTo ?? ""} name="payment_date_to" type="date" />
          </label>
          <label>
            Customer Name
            <input defaultValue={filters.customer ?? ""} name="payment_customer" />
          </label>
          <label>
            Customer PO #
            <input defaultValue={filters.po ?? ""} name="payment_po" />
          </label>
          <label>
            Invoice #
            <input defaultValue={filters.invoice ?? ""} name="payment_invoice" />
          </label>
          <label>
            Payment Method
            <select defaultValue={filters.method ?? ""} name="payment_method_filter">
              <option value="">All methods</option>
              <option value="credit_card">Credit Card</option>
              <option value="check">Check</option>
              <option value="ach">ACH Transfer</option>
              <option value="other">Others</option>
            </select>
          </label>
          <label>
            Status
            <select defaultValue={filters.status ?? ""} name="payment_status_filter">
              <option value="">All statuses</option>
              <option value="fully_applied">Full</option>
              <option value="partially_applied">Partial</option>
              <option value="pending">Pending</option>
            </select>
          </label>
          <div className="invoice-advanced-search-actions">
            <button className="primary-action" type="submit">Apply Filters</button>
            <a className="text-action" href={clearHref}>Clear Filters</a>
          </div>
        </form>
      ) : null}
    </div>
  );
}
