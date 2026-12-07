"use client";

import { Fragment, useState } from "react";
import Link from "next/link";

function CheckboxMultiSelect({
  allLabel,
  label,
  name,
  options,
  value,
}: {
  allLabel: string;
  label: string;
  name: string;
  options: readonly { group?: string; id: string; name: string }[];
  value: string;
}) {
  const [selectedIds, setSelectedIds] = useState(() => value.split(",").filter((id) => options.some((option) => option.id === id)));
  const selectedIdSet = new Set(selectedIds);
  const summary = selectedIds.length === 0 ? allLabel : `${selectedIds.length} selected`;

  function toggle(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  return (
    <fieldset className="orders-filter-checklist">
      <legend>{label}</legend>
      <details>
        <summary>{summary}</summary>
        <div className="orders-filter-checklist-options">
          <label className="checkbox-label">
            <input checked={selectedIds.length === 0} onChange={() => setSelectedIds([])} type="checkbox" />
            <span>{allLabel}</span>
          </label>
          {options.map((option, index) => (
            <Fragment key={option.id}>
              {option.group && option.group !== options[index - 1]?.group ? <strong className="orders-filter-option-group">{option.group}</strong> : null}
              <label className={`checkbox-label${option.group ? " checkbox-label--grouped" : ""}`}>
                <input checked={selectedIdSet.has(option.id)} onChange={() => toggle(option.id)} type="checkbox" />
                <span>{option.name}</span>
              </label>
            </Fragment>
          ))}
        </div>
      </details>
      <input name={name} type="hidden" value={selectedIds.join(",")} />
    </fieldset>
  );
}

export function OrdersOverviewControls({
  advanced,
  advancedHref,
  moduleKey,
  pageSize,
  salesRepOptions,
  shippingStatusOptions,
  statusOptions,
  territoryOptions,
  values,
  viewParams,
}: {
  advanced: boolean;
  advancedHref: string;
  moduleKey: "orders" | "quotes";
  pageSize: number;
  salesRepOptions: readonly { group?: string; id: string; name: string }[];
  shippingStatusOptions: readonly { code: string; label: string }[];
  statusOptions: { code: string; label: string }[];
  territoryOptions: readonly { id: string; name: string }[];
  viewParams: Record<string, string | undefined>;
  values: {
    q: string;
    dateFrom: string;
    dateTo: string;
    customer: string;
    sku: string;
    territory: string;
    rep: string;
    shippingStatus: string;
    status: string;
  };
}) {
  const dateLabel = moduleKey === "quotes" ? "Quote date" : "Order date";
  const searchLabel = moduleKey === "quotes" ? "Search quotes" : "Search orders";
  const hiddenViewFields = Object.entries(viewParams).map(([name, value]) => value ? <input key={name} type="hidden" name={name} value={value} /> : null);

  return (
    <div className="orders-overview-controls">
      <form method="get" className="orders-quick-controls">
        <input type="hidden" name="module" value={moduleKey} />
        <input type="hidden" name="order_page" value="1" />
        {hiddenViewFields}
        {advanced ? <input type="hidden" name="order_advanced" value="true" /> : null}
        <input type="hidden" name="order_date_from" value={values.dateFrom} />
        <input type="hidden" name="order_date_to" value={values.dateTo} />
        <input type="hidden" name="order_customer_name" value={values.customer} />
        <input type="hidden" name="order_sku" value={values.sku} />
        <input type="hidden" name="order_territory" value={values.territory} />
        <input type="hidden" name="order_rep" value={values.rep} />
        <input type="hidden" name="order_status" value={values.status} />
        <input type="hidden" name="order_shipping_status" value={values.shippingStatus} />
        <label htmlFor="orders-page-size">Show</label>
        <select id="orders-page-size" name="order_page_size" defaultValue={String(pageSize)} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="30">30</option>
        </select>
        <span>{moduleKey}</span>
        <label className="sr-only" htmlFor="orders-quick-search">{searchLabel}</label>
        <input id="orders-quick-search" name="order_q" placeholder="Search PO, customer, or SKU" defaultValue={values.q} />
        <button aria-label={searchLabel} className="icon-button" title={searchLabel} type="submit">⌕</button>
        <Link aria-expanded={advanced} className="text-action" href={advancedHref}>{advanced ? "Hide Advanced Search" : "Advanced Search"}</Link>
      </form>
      {advanced ? (
        <form method="get" className="orders-advanced-search">
          <input type="hidden" name="module" value={moduleKey} />
          <input type="hidden" name="order_page" value="1" />
          <input type="hidden" name="order_page_size" value={pageSize} />
          <input type="hidden" name="order_advanced" value="true" />
          <input type="hidden" name="order_q" value={values.q} />
          {hiddenViewFields}
          <label>{dateLabel} from<input type="date" name="order_date_from" defaultValue={values.dateFrom} /></label>
          <label>{dateLabel} to<input type="date" name="order_date_to" defaultValue={values.dateTo} /></label>
          <label>Customer name<input name="order_customer_name" placeholder="Customer" defaultValue={values.customer} /></label>
          <label>SKU<input name="order_sku" placeholder="SKU" defaultValue={values.sku} /></label>
          <CheckboxMultiSelect allLabel="All Territories" label="Territory" name="order_territory" options={territoryOptions} value={values.territory} />
          <CheckboxMultiSelect allLabel="All Sales Reps" label="Sales Rep" name="order_rep" options={salesRepOptions} value={values.rep} />
          <label>Lifecycle Status<select name="order_status" defaultValue={values.status}><option value="">All Lifecycle Statuses</option>{statusOptions.map((status) => <option key={status.code} value={status.code}>{status.label}</option>)}</select></label>
          <label>Shipping Status<select name="order_shipping_status" defaultValue={values.shippingStatus}><option value="">All Shipping Statuses</option>{shippingStatusOptions.map((status) => <option key={status.code} value={status.code}>{status.label}</option>)}</select></label>
          <button className="secondary-action" type="submit">Apply Filters</button>
        </form>
      ) : null}
    </div>
  );
}
