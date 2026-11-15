"use client";

export function OrdersOverviewControls({
  advanced,
  moduleKey,
  pageSize,
  shippingStatusOptions,
  statusOptions,
  values
}: {
  advanced: boolean;
  moduleKey: "orders" | "quotes";
  pageSize: number;
  shippingStatusOptions: readonly { code: string; label: string }[];
  statusOptions: { code: string; label: string }[];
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

  return (
    <div className="orders-overview-controls">
      <form method="get" className="orders-quick-controls">
        <input type="hidden" name="module" value={moduleKey} />
        <input type="hidden" name="order_page" value="1" />
        <input type="hidden" name="order_page_size" value={pageSize} />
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
        <span>orders</span>
        <label className="sr-only" htmlFor="orders-quick-search">Search orders</label>
        <input id="orders-quick-search" name="order_q" placeholder="Search PO, customer, or SKU" defaultValue={values.q} />
        <button aria-label="Search orders" className="icon-button" title="Search orders" type="submit">⌕</button>
        <button className="text-action" name="order_advanced" value={advanced ? "" : "true"} type="submit">{advanced ? "Hide Advanced Search" : "Advanced Search"}</button>
      </form>
      {advanced ? (
        <form method="get" className="orders-advanced-search">
          <input type="hidden" name="module" value={moduleKey} />
          <input type="hidden" name="order_page" value="1" />
          <input type="hidden" name="order_page_size" value={pageSize} />
          <input type="hidden" name="order_advanced" value="true" />
          <input type="hidden" name="order_q" value={values.q} />
          <label>{dateLabel} from<input type="date" name="order_date_from" defaultValue={values.dateFrom} /></label>
          <label>{dateLabel} to<input type="date" name="order_date_to" defaultValue={values.dateTo} /></label>
          <label>Customer name<input name="order_customer_name" placeholder="Customer" defaultValue={values.customer} /></label>
          <label>SKU<input name="order_sku" placeholder="SKU" defaultValue={values.sku} /></label>
          <label>Territory<input name="order_territory" placeholder="Territory" defaultValue={values.territory} /></label>
          <label>Sales Rep<input name="order_rep" placeholder="Sales rep" defaultValue={values.rep} /></label>
          <label>Lifecycle Status<select name="order_status" defaultValue={values.status}><option value="">All Lifecycle Statuses</option>{statusOptions.map((status) => <option key={status.code} value={status.code}>{status.label}</option>)}</select></label>
          <label>Shipping Status<select name="order_shipping_status" defaultValue={values.shippingStatus}><option value="">All Shipping Statuses</option>{shippingStatusOptions.map((status) => <option key={status.code} value={status.code}>{status.label}</option>)}</select></label>
          <button className="secondary-action" type="submit">Apply Filters</button>
        </form>
      ) : null}
    </div>
  );
}
