import Link from "next/link";

import { EmptyState, StatusBadge } from "@/components/ui";
import { CustomerPageSizeSelect } from "@/components/customers/customer-page-size-select";

type Lookup = Record<string, string>;

type SelectOption = { id: string; name: string };

type CustomerListFilters = {
  accountTypeId?: string;
  advanced: boolean;
  agencyId?: string;
  status?: string;
  territoryId?: string;
};

type CustomerAccount = {
  account_number: string;
  account_type_id: string;
  business_type_id: string;
  id: string;
  legacy_account_id: string | null;
  name: string;
  status: string;
};

export function CustomerListOverview({
  accountCounts,
  accountTypes,
  accountTypeOptions,
  accountStatusOptions,
  businessTypes,
  customers,
  totalCount,
  page,
  pageSize,
  deleteAction,
  error,
  filters,
  listMode = "all",
  notice,
  query,
  salesAgencyOptions,
  territoryOptions,
}: {
  accountCounts: { total: number; byType: Record<string, number> };
  accountTypes: Lookup;
  accountTypeOptions: SelectOption[];
  accountStatusOptions: SelectOption[];
  businessTypes: Lookup;
  customers: CustomerAccount[];
  totalCount: number;
  page: number;
  pageSize: number;
  deleteAction: (formData: FormData) => void | Promise<void>;
  error?: string;
  filters: CustomerListFilters;
  listMode?: "active" | "obsolete" | "all";
  notice?: string;
  query: string;
  salesAgencyOptions: SelectOption[];
  territoryOptions: SelectOption[];
}) {
  const isObsoleteList = listMode === "obsolete";
  const dashboardTypes = accountTypeOptions
    .filter((type) => type.name.toLowerCase() !== "other")
    .sort((a, b) => Number(b.name.toLowerCase() === "stocking dealer") - Number(a.name.toLowerCase() === "stocking dealer"));
  const dashboardStatuses = [...accountStatusOptions].sort(
    (a, b) => Number(b.id === "active") - Number(a.id === "active"),
  );
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const pageNumbers = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((a, b) => a - b);
  const statusUrl = (statusId?: string) => {
    const params = new URLSearchParams({ module: "customers" });
    params.set("customer_page_size", String(pageSize));
    if (statusId) params.set("customer_status", statusId);
    if (filters.accountTypeId) params.set("customer_account_type", filters.accountTypeId);
    if (filters.agencyId) params.set("customer_agency", filters.agencyId);
    if (filters.territoryId) params.set("customer_territory", filters.territoryId);
    if (query) params.set("q", query);
    if (filters.advanced) params.set("customer_advanced", "1");
    return `/?${params.toString()}`;
  };
  const customerListUrl = (showAdvanced: boolean, pageNumber = 1) => {
    const params = new URLSearchParams();
    if (isObsoleteList) params.set("module", "obsolete-customers");
    params.set("customer_page_size", String(pageSize));
    if (pageNumber > 1) params.set("customer_page", String(pageNumber));
    if (query) params.set("q", query);
    if (filters.accountTypeId) params.set("customer_account_type", filters.accountTypeId);
    if (filters.agencyId) params.set("customer_agency", filters.agencyId);
    if (filters.status) params.set("customer_status", filters.status);
    if (filters.territoryId) params.set("customer_territory", filters.territoryId);
    if (showAdvanced) params.set("customer_advanced", "1");
    const search = params.toString();
    return search ? `/?${search}` : "/";
  };

  return (
    <section className="dashboard-panel">
      {!isObsoleteList ? (
        <div className="account-dashboard-cards" aria-label="Account types">
          <Link className={`product-dashboard-card${!filters.accountTypeId ? " product-dashboard-card--active" : ""}`} aria-current={!filters.accountTypeId ? "page" : undefined} href={`/?module=customers&customer_page_size=${pageSize}`}>
            <span className="product-dashboard-card-title">All Accounts</span>
            <span className="account-dashboard-card-count">Total: {accountCounts.total}</span>
          </Link>
          {dashboardTypes.map((type) => (
            <Link key={type.id} className={`product-dashboard-card${filters.accountTypeId === type.id ? " product-dashboard-card--active" : ""}`} aria-current={filters.accountTypeId === type.id ? "page" : undefined} href={`/?module=customers&customer_account_type=${encodeURIComponent(type.id)}&customer_page_size=${pageSize}`}>
              <span className="product-dashboard-card-title">{type.name}</span>
              <span className="account-dashboard-card-count">Total: {accountCounts.byType[type.id] ?? 0}</span>
            </Link>
          ))}
        </div>
      ) : null}
      <section className="list-header">
        <div>
          <span className="eyebrow">
            {isObsoleteList ? "Customer History" : "Account Category"}
          </span>
          <h2>
            {query
              ? `Search Results for "${query}"`
              : isObsoleteList
                ? "Obsolete Accounts"
                : filters.status
                  ? `${accountStatusOptions.find((status) => status.id === filters.status)?.name ?? "Selected Status"} Accounts`
                : filters.accountTypeId
                  ? (accountTypes[filters.accountTypeId] ?? "Account Type") + " Accounts"
                  : "All Accounts"}
          </h2>
        </div>
        <div className="list-actions account-list-actions">
          <span>{customers.length} shown</span>
          {!isObsoleteList ? (
            <button
              className="danger-action"
              form="customer-delete-form"
              type="submit"
            >
              Delete Selected
            </button>
          ) : null}
          {!isObsoleteList ? (
            <Link className="primary-action" href="/?module=add-customer">
              Create Account
            </Link>
          ) : null}
        </div>
      </section>
      {!isObsoleteList ? (
        <nav className="dashboard-tabs account-dashboard-status-tabs" aria-label="Customer statuses">
          {dashboardStatuses.map((status) => (
            <Link key={status.id} className={`dashboard-tab${filters.status === status.id ? " dashboard-tab--active" : ""}`} aria-current={filters.status === status.id ? "page" : undefined} href={statusUrl(status.id)}>{status.name}</Link>
          ))}
          <Link className={`dashboard-tab${!filters.status ? " dashboard-tab--active" : ""}`} aria-current={!filters.status ? "page" : undefined} href={statusUrl()}>All Statuses</Link>
        </nav>
      ) : null}
      <form className="list-search-form">
        {isObsoleteList ? (
          <input name="module" type="hidden" value="obsolete-customers" />
        ) : null}
        {filters.accountTypeId ? <input name="customer_account_type" type="hidden" value={filters.accountTypeId} /> : null}
        {filters.agencyId ? <input name="customer_agency" type="hidden" value={filters.agencyId} /> : null}
        {filters.status ? <input name="customer_status" type="hidden" value={filters.status} /> : null}
        {filters.territoryId ? <input name="customer_territory" type="hidden" value={filters.territoryId} /> : null}
        {filters.advanced ? <input name="customer_advanced" type="hidden" value="1" /> : null}
        <div className="list-search-row account-list-search-row">
          <CustomerPageSizeSelect pageSize={pageSize} />
          <div className="account-search-controls">
            <input
              aria-label="Search customers"
              defaultValue={query}
              id="customer-list-search"
              name="q"
              placeholder="Name, account no., or legacy no."
              type="search"
            />
            <button type="submit">Search</button>
            <Link className="advanced-search-link" href={customerListUrl(!filters.advanced)}>{filters.advanced ? "Hide" : "Advanced Search"}</Link>
          </div>
        </div>
      </form>

      {filters.advanced ? <form className="advanced-filter-panel" id="advanced-search">
        {isObsoleteList ? <input name="module" type="hidden" value="obsolete-customers" /> : null}
        <input name="customer_advanced" type="hidden" value="1" />
        <div className="advanced-filter-title"><h3>Advanced Search</h3><Link className="advanced-search-link" href={customerListUrl(false)}>Hide</Link></div>
        <div className="advanced-filter-grid">
          <label>Account Name<input defaultValue={query} name="q" placeholder="Account name" type="search" /></label>
          <label>Territory<select defaultValue={filters.territoryId ?? ""} name="customer_territory"><option value="">All territories</option>{territoryOptions.map((territory) => <option key={territory.id} value={territory.id}>{territory.name}</option>)}</select></label>
          <label>Sales Agency<select defaultValue={filters.agencyId ?? ""} name="customer_agency"><option value="">All sales agencies</option>{salesAgencyOptions.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}</select></label>
          <label>Account Type<select defaultValue={filters.accountTypeId ?? ""} name="customer_account_type"><option value="">All account types</option>{accountTypeOptions.map((accountType) => <option key={accountType.id} value={accountType.id}>{accountType.name}</option>)}</select></label>
          <label>Account Status<select defaultValue={filters.status ?? ""} name="customer_status"><option value="">All current statuses</option>{accountStatusOptions.map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}</select></label>
        </div>
        <div className="advanced-filter-actions"><button className="primary-action" type="submit">Apply Filters</button><Link className="secondary-action secondary-action--light" href={isObsoleteList ? "/?module=obsolete-customers" : "/"}>Clear Filters</Link></div>
      </form> : null}

      {notice ? (
        <div className="form-alert form-alert--success">
          {decodeURIComponent(notice)}
        </div>
      ) : null}
      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}

      {customers.length === 0 ? (
        <EmptyState
          text={
            isObsoleteList
              ? "No obsolete customer accounts match this search."
              : "No customers match this search."
          }
        />
      ) : (
        <form action={deleteAction} id="customer-delete-form">
          <input name="q" type="hidden" value={query} />
          <input
            name="return_module"
            type="hidden"
            value={isObsoleteList ? "obsolete-customers" : "customers"}
          />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {!isObsoleteList ? (
                    <th className="select-column">Select</th>
                  ) : null}
                  <th>Customer</th>
                  <th>Account No.</th>
                  <th>Legacy Account No.</th>
                  <th>Account Type</th>
                  <th>Business Type</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id}>
                    {!isObsoleteList ? (
                      <td className="select-column">
                        <input
                          aria-label={`Select ${customer.name}`}
                          name="customer_ids"
                          type="checkbox"
                          value={customer.id}
                        />
                      </td>
                    ) : null}
                    <td>
                      <a
                        className="table-link"
                        href={`/?customer=${customer.id}${query ? `&q=${encodeURIComponent(query)}` : ""}`}
                      >
                        {customer.name}
                      </a>
                    </td>
                    <td>{customer.account_number}</td>
                    <td>{customer.legacy_account_id ?? "Not set"}</td>
                    <td>
                      {accountTypes[customer.account_type_id] ?? "Not set"}
                    </td>
                    <td>
                      {businessTypes[customer.business_type_id] ?? "Not set"}
                    </td>
                    <td>
                      <StatusBadge
                        tone={customer.status === "active" ? "good" : "warn"}
                        value={customer.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </form>
      )}
      <footer className="account-list-footer">
        <div className="account-list-totals">
          <span>Total matching accounts: <strong>{totalCount}</strong></span>
          <span>Displayed on this page: <strong>{customers.length}</strong></span>
        </div>
        <nav className="pagination-nav" aria-label="Account list pages">
          {page > 1 ? <Link className="pagination-link" href={customerListUrl(filters.advanced, page - 1)}>Previous</Link> : <span aria-disabled="true" className="pagination-link">Previous</span>}
          {pageNumbers.map((pageNumber, index) => (
            <span className="pagination-page-wrap" key={pageNumber}>
              {index > 0 && pageNumber > pageNumbers[index - 1] + 1 ? <span className="pagination-ellipsis">…</span> : null}
              {pageNumber === page ? <span aria-current="page" className="pagination-current">{pageNumber}</span> : <Link className="pagination-link" href={customerListUrl(filters.advanced, pageNumber)}>{pageNumber}</Link>}
            </span>
          ))}
          {page < totalPages ? <Link className="pagination-link" href={customerListUrl(filters.advanced, page + 1)}>Next</Link> : <span aria-disabled="true" className="pagination-link">Next</span>}
        </nav>
      </footer>
    </section>
  );
}
