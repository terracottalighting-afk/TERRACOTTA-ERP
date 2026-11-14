"use client";

export function CustomerPageSizeSelect({ pageSize }: { pageSize: number }) {
  return (
    <label className="account-page-size">
      Per Page
      <select
        defaultValue={pageSize}
        name="customer_page_size"
        onChange={(event) => {
          const url = new URL(window.location.href);
          url.searchParams.set("customer_page_size", event.currentTarget.value);
          url.searchParams.delete("customer_page");
          window.location.assign(url.toString());
        }}
      >
        {[10, 20, 50, 100].map((size) => (
          <option key={size} value={size}>{size}</option>
        ))}
      </select>
    </label>
  );
}
