import Link from "next/link";

import { ProductCategorySubcategoryFilter } from "@/components/products/product-category-subcategory-filter";
import { ProductListRows } from "@/components/products/product-list-rows";
import { numberFormatter } from "@/lib/formatters";

type SelectOption = {
  id: string;
  name: string;
};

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
  const cards = [
    { key: "all", label: "All Products", brandId: "", products: dashboardProducts },
    ...brandOptions.map((brand) => ({
      key: `brand:${brand.id}`,
      label: brand.name,
      brandId: brand.id,
      products: dashboardProducts.filter((product) => product.brandId === brand.id),
    })),
    { key: "marketing", label: "For Marketing", brandId: "", products: dashboardProducts.filter((product) => product.marketing) },
  ];
  const categoryFor = (pattern: RegExp) => categoryOptions.find((category) => pattern.test(category.name));
  const indoorCategory = categoryFor(/indoor.*(fixture|light)/i);
  const subcategoryFor = (pattern: RegExp) => subcategoryOptions.find((subcategory) =>
    subcategory.is_active && subcategory.product_category_id === indoorCategory?.id && pattern.test(subcategory.name),
  );
  const outdoorCategory = categoryFor(/outdoor.*(fixture|light)/i);
  const dashboardTabs = [
    { key: "all", label: "All" },
    { key: "chandelier", label: "Chandelier", subcategoryId: subcategoryFor(/chandelier/i)?.id },
    { key: "pendant", label: "Pendent", subcategoryId: subcategoryFor(/pendant|pendent/i)?.id },
    { key: "sconce", label: "Sconce", subcategoryId: subcategoryFor(/sconce/i)?.id },
    { key: "flush", label: "Flush-mount", subcategoryId: subcategoryFor(/flush\s*-?\s*mount/i)?.id },
    { key: "outdoor", label: "Outdoor", categoryId: outdoorCategory?.id },
    { key: "out_of_stock", label: "Out of Stock", metric: "out_of_stock" },
    { key: "discontinued", label: "Discontinued", status: "discontinued" },
  ];
  const selectedTab = filters.status === "discontinued" ? "discontinued"
    : filters.metric === "out_of_stock" ? "out_of_stock"
      : filters.categoryId === outdoorCategory?.id && outdoorCategory ? "outdoor"
        : dashboardTabs.find((tab) => tab.subcategoryId && tab.subcategoryId === filters.subcategoryId)?.key ?? "all";
  const selectedCard = cards.find((card) =>
    card.key === "marketing"
      ? view === "marketing"
      : card.key === "all"
        ? view === "all"
        : view === "brand" && filters.brandId === card.brandId,
  );
  const selectedCategoryLabel = selectedCard?.label ?? "All Products";
  return (
    <section className="dashboard-panel product-dashboard-panel">
      {listMode === "active" ? <>
        <div className="product-dashboard-cards account-dashboard-cards" aria-label="Product groups">
          {cards.map((card) => {
            const selected = card.key === "marketing" ? view === "marketing" : card.key === "all" ? view === "all" : view === "brand" && filters.brandId === card.brandId;
            const scopeParams = {
              product_view: card.key === "marketing" ? "marketing" : card.key === "all" ? "all" : "brand",
              product_brand: card.brandId,
              product_page: 1,
              q: undefined,
              product_status: undefined,
              product_category: undefined,
              product_subcategory: undefined,
              product_metric: undefined,
            };
            return <Link key={card.key} className={`product-dashboard-card${selected ? " product-dashboard-card--active" : ""}`}
              aria-current={selected ? "page" : undefined} href={buildProductListParams(scopeParams)}>
              <span className="product-dashboard-card-title">{card.label}</span>
              <span className="account-dashboard-card-count">Total: {numberFormatter.format(card.products.length)}</span>
            </Link>;
          })}
        </div>
        <div className="product-dashboard-heading-group">
          <header className="product-dashboard-category-header">
            <div>
              <span>Product Category</span>
              <h2>{selectedCategoryLabel}</h2>
            </div>
            <div className="list-actions product-list-actions">
              <button
                className="danger-action"
                form="product-delete-form"
                type="submit"
              >
                Delete Selected
              </button>
              <Link className="primary-action" href="/?module=add-product">
                Add Product
              </Link>
            </div>
          </header>
          {view === "marketing" ? <nav className="dashboard-tabs product-dashboard-subtabs" aria-label="Marketing brands">
            <Link className={`dashboard-tab${!filters.brandId ? " dashboard-tab--active" : ""}`} aria-current={!filters.brandId ? "page" : undefined} href={buildProductListParams({ product_brand: undefined, product_page: 1 })}>All brands</Link>
            {brandOptions.map((brand) => <Link key={brand.id} className={`dashboard-tab${filters.brandId === brand.id ? " dashboard-tab--active" : ""}`} aria-current={filters.brandId === brand.id ? "page" : undefined} href={buildProductListParams({ product_brand: brand.id, product_page: 1 })}>{brand.name}</Link>)}
          </nav> : null}
        </div>
      </> : null}
      {listMode !== "active" ? <section className="list-header-panel">
        <div className="list-actions product-list-actions">
          <button
            className="danger-action"
            form="product-delete-form"
            type="submit"
          >
            Delete Selected
          </button>
          <Link className="primary-action" href="/?module=add-product">
            Add Product
          </Link>
        </div>
      </section> : null}

      {listMode === "active" && view !== "marketing" ? (
        <nav className="dashboard-tabs product-dashboard-subtabs" aria-label="Product groups and status">
          {dashboardTabs.map((tab) => (
            <Link key={tab.key} className={`dashboard-tab${selectedTab === tab.key ? " dashboard-tab--active" : ""}`}
              aria-current={selectedTab === tab.key ? "page" : undefined}
              href={buildProductListParams({
                product_page: 1,
                product_category: tab.categoryId,
                product_subcategory: tab.subcategoryId,
                product_metric: tab.metric,
                product_status: tab.status,
              })}>{tab.label}</Link>
          ))}
        </nav>
      ) : null}

      <form action="/" className={`list-search-form${view === "marketing" ? " list-search-form--marketing" : ""}`}>
        <input
          name="module"
          type="hidden"
          value={
            listMode === "discontinued" ? "discontinued-products" : "products"
          }
        />
        <input name="product_page" type="hidden" value="1" />
        {filters.view && filters.view !== "all" ? <input name="product_view" type="hidden" value={filters.view} /> : null}
        {filters.metric ? <input name="product_metric" type="hidden" value={filters.metric} /> : null}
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
        {showAdvanced ? (
          <section className="advanced-filter-panel">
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
                initialCategoryId={filters.categoryId}
                initialSubcategoryId={filters.subcategoryId}
              />
              <label>
                Eligibility
                <select
                  defaultValue={filters.eligibility ?? ""}
                  name="product_eligibility"
                >
                  <option value="">All eligibility</option>
                  <option value="all">All</option>
                  <option value="ecommerce_only">Ecommerce Only</option>
                  <option value="non_ecommerce_only">Non-ecommerce Only</option>
                  <option value="exclusive">Exclusive</option>
                </select>
              </label>
              <label>
                Status
                <select
                  defaultValue={filters.status ?? ""}
                  name="product_status"
                >
                  <option value="">All status</option>
                  <option value="pending">Pending</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="discontinued">Discontinued</option>
                </select>
              </label>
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
                href={
                  listMode === "discontinued"
                    ? "/?module=discontinued-products"
                    : "/?module=products"
                }
              >
                Clear Filters
              </Link>
            </div>
          </section>
        ) : null}
        <label className="sr-only" htmlFor="product-search">Search products</label>
        <div className="product-list-controls">
          <label className="inline-select-label">
            Per Page
            <select defaultValue={pageSize} name="product_page_size">
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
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
            <Link className="advanced-search-link" href={advancedSearchHref}>
              {showAdvanced ? "Hide Advanced Search" : "Advanced Search"}
            </Link>
          </div>
        </div>
      </form>

      {notice ? (
        <div className="form-alert form-alert--success">
          {decodeURIComponent(notice)}
        </div>
      ) : null}
      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}

      <form action={deleteAction} id="product-delete-form">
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
        <div className="table-wrap">
          <table className="product-list-table">
            <colgroup>
              <col className="product-list-table__parts" />
              <col className="product-list-table__sku" />
              <col className="product-list-table__name" />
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
                <th className="expand-column">Parts</th>
                <th>SKU</th>
                <th className="product-list-table__name-cell">Name</th>
                <th>Brand</th>
                <th>Category</th>
                <th>Eligibility</th>
                <th>Inventory</th>
                <th>ETA</th>
                <th>Price</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <ProductListRows products={products} />
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={10}>
                  <div className="pagination-footer">
                    <span>
                      Showing {numberFormatter.format(startRow)}-
                      {numberFormatter.format(endRow)} of{" "}
                      {numberFormatter.format(totalCount)} products
                    </span>
                    <nav
                      className="pagination-nav"
                      aria-label="Product list pages"
                    >
                      <Link
                        aria-disabled={page <= 1}
                        className="pagination-link"
                        href={buildProductListParams({ product_page: 1 })}
                      >
                        First
                      </Link>
                      <Link
                        aria-disabled={page <= 1}
                        className="pagination-link"
                        href={buildProductListParams({
                          product_page: Math.max(1, page - 1),
                        })}
                      >
                        Previous
                      </Link>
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
                      <Link
                        aria-disabled={page >= totalPages}
                        className="pagination-link"
                        href={buildProductListParams({
                          product_page: Math.min(totalPages, page + 1),
                        })}
                      >
                        Next
                      </Link>
                      <Link
                        aria-disabled={page >= totalPages}
                        className="pagination-link"
                        href={buildProductListParams({
                          product_page: totalPages,
                        })}
                      >
                        Last
                      </Link>
                    </nav>
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </form>
    </section>
  );
}
