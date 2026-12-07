import Form from "next/form";
import Link from "next/link";
import { RgaHistorySearchLayout } from "@/components/rga/rga-history-search-layout";
import { RowsPerPage } from "@/components/ui/rows-per-page";
import { dateLabel, label } from "@/lib/formatters";
import { rgaHistoryParams, type RgaHistoryFilters } from "@/lib/rga-history";
import { RGA_HISTORY_FIELDS } from "@/lib/rga-navigation";

type StatusField = "usage" | "orderStatus" | "shipmentStatus";

function HiddenFields({ fields }: { fields: [string, string][] }) {
  return fields.map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />);
}

export function RgaHistorySearch({ baseHref, filters, pageSize, numberLabel, statusOptions }: {
  baseHref: string;
  filters: RgaHistoryFilters;
  pageSize: number;
  numberLabel: string;
  statusOptions: Partial<Record<StatusField, readonly string[]>>;
}) {
  const base = Array.from(new URLSearchParams(baseHref.slice(2)));
  const active = rgaHistoryParams(filters);
  const advanced = active.filter(([name]) => name !== RGA_HISTORY_FIELDS.query);
  const fields = [
    { key: "number", label: numberLabel, type: "search" },
    { key: "customer", label: "Customer", type: "search" },
    { key: "rga", label: "RGA number", type: "search" },
    { key: "po", label: "Original customer PO", type: "search" },
    { key: "from", label: "Created date from", type: "date" },
    { key: "to", label: "Created date to", type: "date" },
  ] as const;
  const statuses = [
    { key: "usage", label: "Credit usage" },
    { key: "orderStatus", label: "Order status" },
    { key: "shipmentStatus", label: "Shipment status" },
  ] as const;
  const filterLabels = [
    { label: "Quick search", value: filters.query },
    ...fields.map(({ key, label, type }) => ({
      label, value: type === "date" && filters[key] ? dateLabel(filters[key]) : filters[key],
    })),
    ...statuses.map(({ key, label: fieldLabel }) => ({
      label: fieldLabel, value: key === "orderStatus" && filters[key] ? label(filters[key]) : filters[key],
    })),
  ];

  return (
    <div className="rga-history-controls" key={new URLSearchParams(active).toString()}>
      <RgaHistorySearchLayout
        initialOpen={advanced.length > 0}
        quickSearch={(
          <Form action="/" aria-label="Quick search" className="rga-history-quick-search order-search-form">
            <HiddenFields fields={[...base, ...advanced]} />
            <label className="sr-only" htmlFor="rga-history-quick-search">Quick search by {numberLabel.toLowerCase()}, customer, RGA number, or original customer PO</label>
            <input defaultValue={filters.query} id="rga-history-quick-search" name={RGA_HISTORY_FIELDS.query} placeholder={`${numberLabel}, customer, RGA, or original PO`} type="search" />
            <button className="secondary-action secondary-action--light" type="submit">Search</button>
          </Form>
        )}
        pageSizeControl={(
          <Form action="/" className="rga-history-page-size">
            <HiddenFields fields={[...base.filter(([name]) => name !== "rga_page_size"), ...active]} />
            <RowsPerPage key={pageSize} name="rga_page_size" size={pageSize} />
            <noscript><button className="small-action" type="submit">Apply</button></noscript>
          </Form>
        )}
      >
        <Form action="/" className="advanced-filter-grid">
          <HiddenFields fields={[...base, ...rgaHistoryParams({ query: filters.query })]} />
          {fields.map(({ key, label, type }) => (
            <label key={key}>{label}
              <input defaultValue={filters[key]} name={RGA_HISTORY_FIELDS[key]} type={type} />
            </label>
          ))}
          {statuses.map(({ key, label: fieldLabel }) => statusOptions[key] ? (
            <label key={key}>{fieldLabel}
              <select defaultValue={filters[key] ?? ""} name={RGA_HISTORY_FIELDS[key]}>
                <option value="">Any</option>
                {statusOptions[key].map((value) => <option key={value} value={value}>{key === "orderStatus" ? label(value) : value}</option>)}
              </select>
            </label>
          ) : null)}
          <div className="advanced-filter-actions">
            <Link className="table-link" href={baseHref}>Clear Filters</Link>
            <button className="secondary-action secondary-action--light" type="submit">Apply Filters</button>
          </div>
        </Form>
      </RgaHistorySearchLayout>
      {active.length ? (
        <div aria-label="Active filters" className="shipping-shipped-active-filters">
          <strong>Active filters</strong>
          {filterLabels.map(({ label, value }) => value ? <span key={label}>{label}: {value}</span> : null)}
          <Link className="table-link" href={baseHref}>Clear Filters</Link>
        </div>
      ) : null}
      {filters.from && filters.to && filters.from > filters.to ? <p className="form-alert" role="alert">Created date from must be on or before created date to.</p> : null}
    </div>
  );
}
