import Form from "next/form";
import Link from "next/link";
import { ShippedOrderPageSize } from "@/components/shipping/shipped-order-page-size";
import { ShippedOrderSearchLayout } from "@/components/shipping/shipped-order-search-layout";
import { dateLabel } from "@/lib/formatters";
import { shippedSearchFields, type ShippedOrderFilters } from "@/lib/shipping-shipped-orders";

const advancedFields = [
  { key: "sku", label: "Item SKU", type: "search" },
  { key: "customer", label: "Customer name", type: "search" },
  { key: "po", label: "Customer PO", type: "search" },
  { key: "from", label: "Shipped Date From", type: "date" },
  { key: "to", label: "Shipped Date To", type: "date" },
] as const;

function HiddenSearchParams({ params }: { params: [string, string][] }) {
  return params.map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />);
}

export function ShippedOrderSearch({ baseParams, filters, pageSize, cutoff, clearHref, resetQueryHref, clearDateScopeHref }: {
  baseParams: [string, string][];
  filters: ShippedOrderFilters;
  pageSize: number;
  cutoff?: string;
  clearHref: string;
  resetQueryHref: string;
  clearDateScopeHref: string;
}) {
  const advancedParams: [string, string][] = advancedFields.flatMap(({ key }) => {
    const value = filters[key];
    return value ? [[shippedSearchFields[key], value]] : [];
  });
  const active = [
    { label: "Quick Search", value: filters.query },
    ...advancedFields.map(({ key, label, type }) => ({
      label,
      value: type === "date" && filters[key] ? dateLabel(filters[key]) : filters[key],
    })),
  ].filter(({ value }) => value);
  const fromAfterTo = filters.from && filters.to && filters.from > filters.to;

  return (
    <div className="shipping-shipped-search">
      <ShippedOrderSearchLayout
        pageSizeControl={(
          <Form action="/">
            <HiddenSearchParams params={[
              ...baseParams.filter(([name]) => name !== "shipping_shipped_page_size"),
              ...advancedParams,
              ...(filters.query ? [[shippedSearchFields.query, filters.query] as [string, string]] : []),
            ]} />
            <ShippedOrderPageSize key={pageSize} pageSize={pageSize} />
            <noscript><button className="small-action" type="submit">Apply</button></noscript>
          </Form>
        )}
        quickSearch={(
          <Form action="/" aria-label="Quick Search" className="order-search-form shipping-shipped-quick-search">
            <HiddenSearchParams params={[...baseParams, ...advancedParams]} />
            <label className="sr-only" htmlFor="shipped-orders-quick-search">Quick Search</label>
            <input
              key={filters.query ?? ""}
              defaultValue={filters.query}
              id="shipped-orders-quick-search"
              name={shippedSearchFields.query}
              placeholder="Customer name or customer PO"
              type="search"
            />
            <button className="small-action" type="submit">Search</button>
          </Form>
        )}
      >
        <Form action="/" className="advanced-filter-grid shipping-shipped-advanced-grid">
          <HiddenSearchParams params={baseParams} />
          {filters.query ? <input name={shippedSearchFields.query} type="hidden" value={filters.query} /> : null}
          {advancedFields.map(({ key, label, type }) => (
            <label key={key}>{label}
              <input defaultValue={filters[key]} key={filters[key] ?? ""} name={shippedSearchFields[key]} type={type} />
            </label>
          ))}
          <div className="advanced-filter-actions">
            <button className="small-action" type="submit">Apply Filters</button>
            <Link className="table-link" href={clearHref}>Clear Filters</Link>
          </div>
        </Form>
      </ShippedOrderSearchLayout>
      {cutoff || active.length ? (
        <div className="shipping-shipped-active-filters" aria-label="Active filters">
          <strong>Active filters</strong>
          {cutoff ? <span>Recent shipments since {dateLabel(cutoff)} · <Link className="table-link" href={clearDateScopeHref}>Clear ship date filter</Link></span> : null}
          {active.map(({ label, value }) => <span key={label}>{label}: {value}{label === "Quick Search" ? <> · <Link className="table-link" href={resetQueryHref}>Clear search</Link></> : null}</span>)}
          <Link className="table-link" href={clearHref}>Clear Filters</Link>
        </div>
      ) : null}
      {fromAfterTo ? <p className="form-alert" role="alert">Shipped Date From must be on or before Shipped Date To.</p> : null}
    </div>
  );
}
