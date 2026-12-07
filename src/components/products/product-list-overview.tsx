import Link from "next/link";

import { ProductCategorySubcategoryFilter } from "@/components/products/product-category-subcategory-filter";
import { ProductListRows } from "@/components/products/product-list-rows";
import { ProductSelectionForm } from "@/components/products/product-selection-form";
import { RowsPerPage } from "@/components/ui/rows-per-page";
import { label, numberFormatter, productCategoryLabel, productCustomerEligibilityLabel } from "@/lib/formatters";

type SelectOption = {
  id: string;
  name: string;
};

const availabilityOptions = [
  { value: "in_stock", label: "In Stock" },
  { value: "out_of_stock", label: "Out of Stock" },
];
const statusOptions = ["pending", "active", "inactive", "discontinued"];
const eligibilityOptions = ["all", "ecommerce_only", "non_ecommerce_only", "exclusive"];

function availabilityLabel(value: string) {
  return availabilityOptions.find((option) => option.value === value)?.label
    ?? (value === "nonactive" ? "Non-active" : label(value));
}

type ProductSearchFilters = {
  brandId?: string;
  view?: string;
  metric?: string;
  categoryId?: string;
  subcategoryId?: string;
  eligibility?: string;
  finishId?: string;
  lightCount?: string;
  status?: string;
  styleId?: string;
};

type ProductComponentPartItem = {
  component_name: string;
  component_product_id: string;
  component_sellability_status: string;
  component_sku: string;
  component_status: string;
  id: string;
  incoming_quantity: number | null;
  next_incoming_eta: string | null;
  product_type_name: string | null;
  quantity_required: number;
  sellable_quantity: number | null;
};

type ProductListItem = {
  brand_name: string;
  category_name: string | null;
  subcategory_name: string | null;
  customer_eligibility_tag: string;
  default_price: number | null;
  id: string;
  incoming_quantity: number | null;
  name: string;
  next_incoming_eta: string | null;
  parts: ProductComponentPartItem[];
  sellability_status: string;
  sellable_quantity: number | null;
  sku: string;
  status: string;
};

export function ProductListOverview({
  brandOptions,
  dashboardProducts,
  categoryOptions,
  subcategoryOptions,
  deleteAction,
  error,
  filters,
  finishOptions,
  listMode = "active",
  notice,
  page,
  pageSize,
  products,
  query,
  showAdvanced,
  styleOptions,
  totalCount,
  totalPages,
}: {
  brandOptions: SelectOption[];
  dashboardProducts: Array<{ id: string; brandId: string | null; active: boolean; inStock: boolean; marketing: boolean }>;
  categoryOptions: SelectOption[];
  subcategoryOptions: Array<{ id: string; name: string; product_category_id: string; is_active: boolean }>;
  deleteAction: (formData: FormData) => void | Promise<void>;
  error?: string;
  filters: ProductSearchFilters;
  finishOptions: SelectOption[];
  listMode?: "active" | "discontinued";
  notice?: string;
  page: number;
  pageSize: number;
  products: ProductListItem[];
  query: string;
  showAdvanced: boolean;
  styleOptions: SelectOption[];
  totalCount: number;
  totalPages: number;
}) {
  const buildProductListParams = (
    overrides: Record<string, string | number | undefined> = {},
  ) => {
    const searchParams = new URLSearchParams({
      module:
        listMode === "discontinued" ? "discontinued-products" : "products",
    });

    if (query) {
      searchParams.set("q", query);
    }

    if (filters.brandId) {
      searchParams.set("product_brand", filters.brandId);
    }
    if (filters.view && filters.view !== "all") searchParams.set("product_view", filters.view);
    if (filters.metric) searchParams.set("product_metric", filters.metric);

    if (filters.styleId) {
      searchParams.set("product_style", filters.styleId);
    }

    if (filters.categoryId) {
      searchParams.set("product_category", filters.categoryId);
    }
    if (filters.subcategoryId) {
      searchParams.set("product_subcategory", filters.subcategoryId);
    }

    if (filters.eligibility) {
      searchParams.set("product_eligibility", filters.eligibility);
    }

    if (filters.status) {
      searchParams.set("product_status", filters.status);
    }

    if (filters.finishId) {
      searchParams.set("product_finish", filters.finishId);
    }

    if (filters.lightCount) {
      searchParams.set("product_lights", filters.lightCount);
    }

    if (showAdvanced) {
      searchParams.set("advanced", "1");
    }

    searchParams.set("product_page", String(page));
    searchParams.set("product_page_size", String(pageSize));

    Object.entries(overrides).forEach(([key, value]) => {
      if (value === undefined || value === "") {
        searchParams.delete(key);
      } else {
        searchParams.set(key, String(value));
      }
    });

    return `/?${searchParams.toString()}`;
  };

  const advancedSearchHref = buildProductListParams({
    advanced: showAdvanced ? undefined : "1",
    product_page: 1,
  });
  const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRow = Math.min(page * pageSize, totalCount);
  const visiblePageNumbers = Array.from(
    new Set(
      [1, 2, 3, page - 1, page, page + 1, totalPages].filter(
        (value) => value >= 1 && value <= totalPages,
      ),
    ),
  ).sort((a, b) => a - b);
  const view = listMode === "discontinued" ? "all" : filters.view ?? "all";
  const selectedScope = view === "marketing" ? "marketing" : filters.brandId ? `brand:${filters.brandId}` : "all";
  const cards = [
    { key: "all", label: "All Products", detail: "All brands", brandId: "", count: dashboardProducts.length },
    ...brandOptions.map((brand) => ({
      key: `brand:${brand.id}`,
      label: brand.name,
      brandId: brand.id,
      detail: "Brand",
      count: dashboardProducts.filter((product) => product.brandId === brand.id).length,
    })),
    { key: "marketing", label: "For Marketing", detail: "Non-sellable marketing products", brandId: "", count: dashboardProducts.filter((product) => product.marketing).length },
  ];
  const categoryFor = (pattern: RegExp) => categoryOptions.find((category) => pattern.test(category.name));
  const indoorCategory = categoryFor(/indoor.*(fixture|light)/i);
  const subcategoryFor = (pattern: RegExp) => subcategoryOptions.find((subcategory) =>
    subcategory.is_active && subcategory.product_category_id === indoorCategory?.id && pattern.test(subcategory.name),
  );
  const outdoorCategory = categoryFor(/outdoor.*(fixture|light)/i);
  const categoryTabs = [
    { key: "all", label: "All categories" },
    { key: "chandelier", label: "Chandelier", subcategoryId: subcategoryFor(/chandelier/i)?.id },
    { key: "pendant", label: "Pendant", subcategoryId: subcategoryFor(/pendant|pendent/i)?.id },
    { key: "sconce", label: "Sconce", subcategoryId: subcategoryFor(/sconce/i)?.id },
    { key: "flush", label: "Flush Mount", subcategoryId: subcategoryFor(/flush\s*-?\s*mount/i)?.id },
    { key: "outdoor", label: "Outdoor", categoryId: outdoorCategory?.id },
  ].filter((tab) => tab.key === "all" || tab.categoryId || tab.subcategoryId);
  const availabilityTabs = [
    { key: "all", label: "Any availability or status" },
    { key: "out_of_stock", label: availabilityLabel("out_of_stock"), metric: "out_of_stock" },
    { key: "discontinued", label: label("discontinued"), status: "discontinued" },
  ];
  const selectedCategory = categoryTabs.find((tab) =>
    tab.subcategoryId ? tab.subcategoryId === filters.subcategoryId
      : tab.categoryId ? tab.categoryId === filters.categoryId && !filters.subcategoryId
        : !filters.categoryId && !filters.subcategoryId,
  );
  const selectedAvailability = availabilityTabs.find((tab) => tab.metric === filters.metric && tab.status === (filters.status || undefined));
  const currentSubcategory = subcategoryOptions.find((item) => item.id === filters.subcategoryId);
  const currentCategory = categoryOptions.find((item) => item.id === filters.categoryId);
  const currentCategoryName = (currentSubcategory ?? currentCategory)?.name;
  const quickViewLabels = [
    filters.metric ? availabilityLabel(filters.metric) : null,
    filters.status ? label(filters.status) : null,
  ].filter(Boolean);
  const appliedSearchFilters = [
    query ? `Search: ${query}` : null,
    filters.styleId ? `Style / Suite: ${styleOptions.find((style) => style.id === filters.styleId)?.name ?? "Unavailable"}` : null,
    filters.eligibility ? `Customer eligibility: ${productCustomerEligibilityLabel(filters.eligibility)}` : null,
    filters.finishId ? `Finish: ${finishOptions.find((finish) => finish.id === filters.finishId)?.name ?? "Unavailable"}` : null,
    filters.lightCount ? `Number of lights: ${filters.lightCount}` : null,
    view === "marketing" && currentCategoryName ? `Category: ${productCategoryLabel(currentCategoryName)}` : null,
  ].filter(Boolean);
  const listStateKey = buildProductListParams();
  const pageSizeFormId = "product-list-page-size";
  const pageSizeParams = new URLSearchParams(buildProductListParams({ product_page: 1, product_page_size: undefined }).slice(2));

  const paginationLink = (text: string, target: number, disabled = false) => disabled
    ? <button type="button" className="pagination-link" disabled>{text}</button>
    : <Link className="pagination-link" href={buildProductListParams({ product_page: target })}>{text}</Link>;

  return (
    <section className={`dashboard-panel product-dashboard-panel${showAdvanced ? "" : " product-dashboard-panel--compact-search"}`}>
      {listMode === "active" ? <>
        <div className="product-scope-heading">
          <h2 id="product-scope-label">Product scope</h2>
          <Link className="primary-action" href="/?module=add-product">Add Product</Link>
        </div>
        <nav className="product-dashboard-cards" aria-labelledby="product-scope-label">
          {cards.map((card) => {
            const selected = selectedScope === card.key;
            const changesMarketingView = (card.key === "marketing") !== (view === "marketing");
            const scopeParams = {
              product_view: card.key === "marketing" ? "marketing" : card.key === "all" ? "all" : "brand",
              product_brand: card.brandId,
              product_page: 1,
              ...(changesMarketingView ? { product_category: undefined, product_subcategory: undefined } : {}),
            };
            return <Link key={card.key} className={`product-dashboard-card${selected ? " product-dashboard-card--active" : ""}`}
              aria-current={selected ? "page" : undefined} href={buildProductListParams(scopeParams)}>
              <span className="product-dashboard-card-title">{card.label}</span>
              <span className="accounts-type-count">{numberFormatter.format(card.count)}</span>
              <span className="product-scope-detail">{card.detail}</span>
              {selected ? <span className="product-scope-selected">✓ Selected</span> : null}
            </Link>;
          })}
        </nav>
        {view === "marketing" ? (
          <nav className="accounts-filter-group" aria-labelledby="marketing-brand-label">
            <h2 id="marketing-brand-label">Brand</h2>
            <div className="accounts-status-options">
              <Link aria-current={!filters.brandId ? "page" : undefined} href={buildProductListParams({ product_brand: undefined, product_page: 1 })}>All brands</Link>
              {brandOptions.map((brand) => (
                <Link key={brand.id} aria-current={filters.brandId === brand.id ? "page" : undefined} href={buildProductListParams({ product_brand: brand.id, product_page: 1 })}>{brand.name}</Link>
              ))}
            </div>
          </nav>
        ) : null}
      </> : null}
      {listMode !== "active" ? <section className="list-header-panel">
        <div className="list-actions">
          <Link className="primary-action" href="/?module=add-product">
            Add Product
          </Link>
        </div>
      </section> : null}

      {listMode === "active" ? (
        <>
          {view !== "marketing" ? (
            <nav className="accounts-filter-group" aria-labelledby="product-category-label">
              <h2 id="product-category-label">Category</h2>
              <div className="accounts-status-options">
                {categoryTabs.map((tab) => (
                  <Link key={tab.key} aria-current={selectedCategory === tab ? "page" : undefined}
                    href={buildProductListParams({
                      product_page: 1,
                      product_category: tab.subcategoryId ? indoorCategory?.id : tab.categoryId,
                      product_subcategory: tab.subcategoryId,
                    })}>{tab.label}</Link>
                ))}
                {!selectedCategory && currentCategoryName ? (
                  <Link aria-current="page" href={listStateKey}>{productCategoryLabel(currentCategoryName)}</Link>
              ) : null}
            </div>
          </nav>
          ) : null}
          <nav className="accounts-filter-group" aria-labelledby="product-quick-views-label">
            <h2 id="product-quick-views-label">Quick views</h2>
            <div className="accounts-status-options">
              {availabilityTabs.map((tab) => (
                <Link key={tab.key} aria-current={selectedAvailability === tab ? "page" : undefined}
                  title={tab.metric === "out_of_stock" ? "Based on total on-hand stock" : undefined}
                  href={buildProductListParams({
                    product_page: 1,
                    product_metric: tab.metric,
                    product_status: tab.status,
                  })}>{tab.label}</Link>
              ))}
              {!selectedAvailability ? (
                <span className="product-applied-view">Applied: {quickViewLabels.join(" · ")}</span>
              ) : null}
            </div>
          </nav>
        </>
      ) : null}

      <form action="/" hidden id={pageSizeFormId}>
        {[...pageSizeParams].map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
      </form>
      <form action="/" className="list-search-form product-search-form" key={listStateKey}>
        <input
          name="module"
          type="hidden"
          value={
            listMode === "discontinued" ? "discontinued-products" : "products"
          }
        />
        <input name="product_page" type="hidden" value="1" />
        <input name="product_page_size" type="hidden" value={pageSize} />
        {filters.view && filters.view !== "all" ? <input name="product_view" type="hidden" value={filters.view} /> : null}
        {filters.metric && (!showAdvanced || listMode === "discontinued") ? <input name="product_metric" type="hidden" value={filters.metric} /> : null}
        {!showAdvanced && filters.brandId ? (
          <input name="product_brand" type="hidden" value={filters.brandId} />
        ) : null}
        {!showAdvanced && filters.styleId ? (
          <input name="product_style" type="hidden" value={filters.styleId} />
        ) : null}
        {!showAdvanced && filters.categoryId ? (
          <input
            name="product_category"
            type="hidden"
            value={filters.categoryId}
          />
        ) : null}
        {!showAdvanced && filters.subcategoryId ? (
          <input name="product_subcategory" type="hidden" value={filters.subcategoryId} />
        ) : null}
        {!showAdvanced && filters.eligibility ? (
          <input
            name="product_eligibility"
            type="hidden"
            value={filters.eligibility}
          />
        ) : null}
        {!showAdvanced && filters.status ? (
          <input name="product_status" type="hidden" value={filters.status} />
        ) : null}
        {!showAdvanced && filters.finishId ? (
          <input name="product_finish" type="hidden" value={filters.finishId} />
        ) : null}
        {!showAdvanced && filters.lightCount ? (
          <input
            name="product_lights"
            type="hidden"
            value={filters.lightCount}
          />
        ) : null}
        {showAdvanced ? (
          <input name="advanced" type="hidden" value="1" />
        ) : null}
        <label className="sr-only" htmlFor="product-search">Search products</label>
        <div className="product-list-controls product-list-toolbar">
          <RowsPerPage form={pageSizeFormId} name="product_page_size" options={[10, 25, 50, 100]} size={pageSize} />
          <noscript><button form={pageSizeFormId} type="submit">Apply page size</button></noscript>
          <div className="list-search-row">
            <input
              autoComplete="off"
              defaultValue={query}
              id="product-search"
              name="q"
              placeholder="SKU, product name, collection"
              type="search"
            />
            <button type="submit">Search</button>
          </div>
          <Link className="secondary-action secondary-action--light product-advanced-toggle" href={advancedSearchHref} aria-expanded={showAdvanced} aria-controls={showAdvanced ? "product-advanced-search" : undefined}>
            Advanced Search <span aria-hidden="true">{showAdvanced ? "▴" : "▾"}</span>
          </Link>
        </div>
        {appliedSearchFilters.length > 0 ? (
          <ul className="product-applied-filters" aria-label="Applied search filters">
            {appliedSearchFilters.map((filter) => <li key={filter}>{filter}</li>)}
          </ul>
        ) : null}
        {showAdvanced ? (
          <section className="advanced-filter-panel" id="product-advanced-search">
            <div className="advanced-filter-title">
              <h3>Advanced Search</h3>
            </div>
            <div className="advanced-filter-grid">
              <label>
                Brand
                <select
                  defaultValue={filters.brandId ?? ""}
                  name="product_brand"
                >
                  <option value="">All brands</option>
                  {brandOptions.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Style / Suite
                <select
                  defaultValue={filters.styleId ?? ""}
                  name="product_style"
                >
                  <option value="">All styles</option>
                  {styleOptions.map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.name}
                    </option>
                  ))}
                </select>
              </label>
              <ProductCategorySubcategoryFilter
                categories={categoryOptions}
                subcategories={subcategoryOptions}
                initialCategoryId={filters.categoryId ?? currentSubcategory?.product_category_id}
                initialSubcategoryId={filters.subcategoryId}
              />
              <label>
                Customer eligibility
                <select
                  defaultValue={filters.eligibility ?? ""}
                  name="product_eligibility"
                >
                  <option value="">Any eligibility</option>
                  {eligibilityOptions.map((value) => <option key={value} value={value}>{productCustomerEligibilityLabel(value)}</option>)}
                </select>
              </label>
              <label>
                Status
                <select
                  defaultValue={filters.status ?? ""}
                  name="product_status"
                >
                  <option value="">All statuses</option>
                  {statusOptions.map((value) => <option key={value} value={value}>{label(value)}</option>)}
                </select>
              </label>
              {listMode === "active" ? (
                <label>
                  Availability
                  <select defaultValue={filters.metric ?? ""} name="product_metric">
                    <option value="">Any availability</option>
                    {availabilityOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                    {filters.metric === "active" || filters.metric === "nonactive" ? <option value={filters.metric}>{availabilityLabel(filters.metric)}</option> : null}
                  </select>
                </label>
              ) : null}
              <label>
                Finish
                <select
                  defaultValue={filters.finishId ?? ""}
                  name="product_finish"
                >
                  <option value="">All finishes</option>
                  {finishOptions.map((finish) => (
                    <option key={finish.id} value={finish.id}>
                      {finish.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Number of Lights
                <input
                  defaultValue={filters.lightCount ?? ""}
                  min="0"
                  name="product_lights"
                  placeholder="Any"
                  type="number"
                />
              </label>
            </div>
            <div className="advanced-filter-actions">
              <button className="primary-action" type="submit">
                Apply Filters
              </button>
              <Link
                className="secondary-action secondary-action--light"
                href={`/?module=${listMode === "discontinued" ? "discontinued-products" : "products"}&product_page_size=${pageSize}`}
              >
                Clear Filters
              </Link>
            </div>
          </section>
        ) : null}
      </form>

      {notice ? (
        <div className="form-alert form-alert--success">
          {decodeURIComponent(notice)}
        </div>
      ) : null}
      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}

      <ProductSelectionForm action={deleteAction} key={JSON.stringify([listStateKey, notice, error])}>
        <input name="q" type="hidden" value={query} />
        <input
          name="return_module"
          type="hidden"
          value={
            listMode === "discontinued" ? "discontinued-products" : "products"
          }
        />
        <input name="advanced" type="hidden" value={showAdvanced ? "1" : ""} />
        <input name="product_view" type="hidden" value={filters.view ?? "all"} />
        <input name="product_metric" type="hidden" value={filters.metric ?? ""} />
        <input
          name="product_brand"
          type="hidden"
          value={filters.brandId ?? ""}
        />
        <input
          name="product_category"
          type="hidden"
          value={filters.categoryId ?? ""}
        />
        <input name="product_subcategory" type="hidden" value={filters.subcategoryId ?? ""} />
        <input
          name="product_eligibility"
          type="hidden"
          value={filters.eligibility ?? ""}
        />
        <input
          name="product_finish"
          type="hidden"
          value={filters.finishId ?? ""}
        />
        <input
          name="product_lights"
          type="hidden"
          value={filters.lightCount ?? ""}
        />
        <input name="product_page" type="hidden" value={page} />
        <input name="product_page_size" type="hidden" value={pageSize} />
        <input
          name="product_status"
          type="hidden"
          value={filters.status ?? ""}
        />
        <input
          name="product_style"
          type="hidden"
          value={filters.styleId ?? ""}
        />
        <div className="table-wrap product-list-table-wrap" role="region" aria-label="Product table" tabIndex={0}>
          <table className="product-list-table">
            <colgroup>
              <col className="product-list-table__select" />
              <col className="product-list-table__parts" />
              <col className="product-list-table__sku" />
              <col />
              <col className="product-list-table__brand" />
              <col className="product-list-table__category" />
              <col className="product-list-table__eligibility" />
              <col className="product-list-table__inventory" />
              <col className="product-list-table__eta" />
              <col className="product-list-table__price" />
              <col className="product-list-table__status" />
            </colgroup>
            <thead>
              <tr>
                <th className="select-column" scope="col">Select</th>
                <th className="expand-column" scope="col">Parts</th>
                <th>SKU</th>
                <th className="product-list-table__name-cell">Name</th>
                <th>Brand</th>
                <th>Category</th>
                <th>Customer Eligibility</th>
                <th className="product-list-number" scope="col">Available Inventory</th>
                <th>Incoming ETA</th>
                <th className="product-list-number">Price</th>
                <th scope="col">Product Status</th>
              </tr>
            </thead>
            <tbody>
              <ProductListRows listState={listStateKey.slice(2)} products={products} />
            </tbody>
          </table>
        </div>
        <footer className="pagination-footer product-list-pagination">
          <span role="status">
            {totalCount === 0 ? "0 matching products" : `Showing ${numberFormatter.format(startRow)}–${numberFormatter.format(endRow)} of ${numberFormatter.format(totalCount)} ${totalCount === 1 ? "product" : "products"}`}
          </span>
          {totalCount > 0 ? <nav
            className="pagination-nav"
            aria-label="Product list pages"
          >
            {paginationLink("First", 1, page <= 1)}
            {paginationLink("Previous", page - 1, page <= 1)}
            {visiblePageNumbers.map((pageNumber, index) => (
              <span className="pagination-page-wrap" key={pageNumber}>
                {index > 0 &&
                pageNumber - visiblePageNumbers[index - 1] > 1 ? (
                  <span className="pagination-ellipsis">...</span>
                ) : null}
                {pageNumber === page ? (
                  <span
                    aria-current="page"
                    className="pagination-current"
                  >
                    {pageNumber}
                  </span>
                ) : (
                  <Link
                    className="pagination-link"
                    href={buildProductListParams({
                      product_page: pageNumber,
                    })}
                  >
                    {pageNumber}
                  </Link>
                )}
              </span>
            ))}
            {paginationLink("Next", page + 1, page >= totalPages)}
            {paginationLink("Last", totalPages, page >= totalPages)}
          </nav> : null}
        </footer>
      </ProductSelectionForm>
    </section>
  );
}
