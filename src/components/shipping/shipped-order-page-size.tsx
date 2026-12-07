"use client";

export function ShippedOrderPageSize({ pageSize }: { pageSize: number }) {
  return (
    <label className="account-page-size">
      Orders per page
      <select name="shipping_shipped_page_size" defaultValue={pageSize} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
        <option value="10">10</option>
        <option value="25">25</option>
        <option value="50">50</option>
      </select>
    </label>
  );
}
