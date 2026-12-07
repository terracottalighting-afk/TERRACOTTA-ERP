import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { dateLabel, label, money, numberFormatter } from "@/lib/formatters";
import { isDemolishedBalance, isUnassignedInventoryBalance } from "@/lib/inventory-quantity";
import { linkedPartHref, PART_DETAIL_TABS, partDetailHref, partParentEditorHref, partPriceEditorHref, productDetailHref, productEditHref } from "@/lib/product-navigation";
import { ProductBreadcrumb } from "./product-breadcrumb";
import { ProductEditReturnFields } from "./product-edit-header";
import { RemoveParentLinkButton } from "./remove-parent-link-button";
import { WarehouseStockAvailability, type StockReservationOrder, type WarehouseStockSummary } from "./inventory-stock-metrics";

type PartDetail = {
  brand_name: string;
  currency: string;
  default_price: number | null;
  id: string;
  images: {
    display_name: string | null;
    id: string;
    image_category: string;
    original_file_name: string;
    public_url: string;
  }[];
  incoming_quantity: number | null;
  inventoryBalances: {
    box_label: string | null;
    box_sequence: number | null;
    id: string;
    inventory_condition: string;
    location_code: string;
    quantity_allocated: number;
    quantity_available: number;
    quantity_on_hand: number;
    warehouse_name: string;
    zone_code: string | null;
  }[];
  name: string;
  next_incoming_eta: string | null;
  no_box_needed: boolean;
  on_hand_quantity: number;
  order_reserved_quantity: number | null;
  warehouse_reservations: WarehouseStockSummary[] | null;
  reservation_orders: StockReservationOrder[];
  packingBoxes: { is_required_for_sale: boolean }[];
  sellable_quantity: number | null;
  sku: string;
  status: string;
  type_name: string | null;
  usedInParents: {
    id: string;
    is_required: boolean;
    notes: string | null;
    parent_name: string;
    parent_product_id: string;
    parent_sku: string;
  }[];
};

export function PartDetailDashboard({
  removeParentLinkAction,
  error,
  listState,
  notice,
  parent,
  part,
  selectedTab,
  warehouseReturn,
}: {
  removeParentLinkAction: (formData: FormData) => Promise<void>;
  error?: string;
  listState?: string;
  notice?: string;
  parent?: { id: string; name: string; sku: string };
  part: PartDetail | null;
  selectedTab: string;
  warehouseReturn?: string;
}) {
  if (!part) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Part was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=product-parts"
        >
          Back to Parts List
        </Link>
      </section>
    );
  }

  const tabs = PART_DETAIL_TABS;
  const activeTab = tabs.some((tab) => tab.key === selectedTab)
    ? selectedTab
    : "profile";
  const parentPartsHref = parent ? productDetailHref(parent.id, listState, "parts") : undefined;
  const partTabHref = (tabKey: string) => parent
    ? linkedPartHref(part.id, { productId: parent.id, listState }, tabKey)
    : partDetailHref(part.id, tabKey, warehouseReturn);
  const partType = part.type_name ?? "Product Type not set";
  const editTypeHref = productEditHref("edit-product-profile", part.id, { listState, warehouseReturn }, {
    profile_section: "profile",
    return_module: "product-parts",
    product_tab: activeTab,
    ...(parent ? { product_parent: parent.id } : {}),
  }) + "#product-type";
  const editTypeLink = <Link className="text-action" href={editTypeHref}>Edit Product Type</Link>;
  const availableQuantity = Number(part.sellable_quantity ?? 0);
  const reservedQuantity = part.order_reserved_quantity === null ? null : numberFormatter.format(part.order_reserved_quantity);
  const activeBalances = part.inventoryBalances.filter((balance) => !isDemolishedBalance(balance));
  const heldQuantity = activeBalances.filter((balance) => balance.inventory_condition === "hold")
    .reduce((total, balance) => total + balance.quantity_on_hand, 0);
  const unassignedQuantity = activeBalances.filter(isUnassignedInventoryBalance)
    .reduce((total, balance) => total + balance.quantity_on_hand, 0);
  const countsSets = !part.no_box_needed && part.packingBoxes.some((box) => box.is_required_for_sale);

  return (
    <section className="dashboard-panel part-detail-panel">
      <header className="record-hero part-detail-header">
        {parent ? (
          <ProductBreadcrumb current={part.sku} listState={listState} product={parent} section="parts" />
        ) : (
          <ErpBreadcrumb>
            <li><Link href="/">ERP Dashboard</Link></li>
            <li><span aria-hidden="true">›</span><Link href="/?module=product-parts">Parts List</Link></li>
            <li><span aria-hidden="true">›</span><span aria-current="page">{part.sku}</span></li>
          </ErpBreadcrumb>
        )}
        <div className="part-detail-heading-row">
          <div className="part-detail-title">
            <h1><span>{part.sku}</span>{" "}<span className="part-detail-name">{part.name}</span></h1>
            <StatusBadge
              tone={part.status === "active" ? "good" : "warn"}
              value={part.status}
            />
          </div>
          <Link className="subtle-link part-detail-return" href={parentPartsHref ?? "/?module=product-parts"}>
            {parent ? `Back to ${parent.sku} Parts` : "Back to Parts List"}
          </Link>
        </div>
        {parent ? (
          <p className="part-detail-parent">
            Parent product <Link className="text-action" href={productDetailHref(parent.id, listState)}>{parent.sku} · {parent.name}</Link>
          </p>
        ) : null}
      </header>

      {notice ? <p className="product-editor-notice" role="status">{notice}</p> : null}
      {error ? <p className="form-alert" role="alert">{error}</p> : null}

      <section aria-label="Part stock summary" className="part-stock-summary">
        <dl className="part-stock-quantities">
          <div><dt>On Hand</dt><dd>{numberFormatter.format(part.on_hand_quantity)}</dd></div>
          <div><dt>{countsSets ? "On Hold (boxes)" : "On Hold"}</dt><dd>{numberFormatter.format(heldQuantity)}</dd></div>
          <div>
            <dt>Reserved</dt>
            <dd>{reservedQuantity === null ? <span aria-label="Reservation total unavailable">—</span>
              : part.reservation_orders.length ? (
                <Link aria-label={`${reservedQuantity} reserved. View unshipped orders`} className="table-link" href={`${partTabHref("inventory")}#product-order-reservations`}>{reservedQuantity}</Link>
              ) : reservedQuantity}</dd>
          </div>
          <div><dt>Available to Sell</dt><dd>{numberFormatter.format(availableQuantity)}</dd></div>
        </dl>
        <dl className="part-stock-details">
          <div>
            <dt>Stock Status</dt>
            <dd><span className={`status-badge status-badge--${availableQuantity > 0 ? "good" : "neutral"}`}>{availableQuantity > 0 ? "In stock" : "Unavailable"}</span></dd>
          </div>
          <div><dt>Brand</dt><dd>{part.brand_name}</dd></div>
          <div>
            <dt>Customer Price</dt>
            <dd className="part-stock-price">
              <span>{part.default_price === null ? "Not set" : part.currency === "USD" ? money(part.default_price) : `${part.currency} ${Number(part.default_price).toFixed(2)}`}</span>
              <Link className="text-action" href={partPriceEditorHref(part.id, { listState, warehouseReturn }, { tab: activeTab, parentId: parent?.id })}>Edit Price</Link>
            </dd>
          </div>
          {part.next_incoming_eta ? (
            <div>
              <dt>ETA</dt>
              <dd><time dateTime={part.next_incoming_eta}>{dateLabel(part.next_incoming_eta)}</time>
                {Number(part.incoming_quantity) > 0 ? ` (${numberFormatter.format(Number(part.incoming_quantity))})` : null}</dd>
            </div>
          ) : null}
        </dl>
        {countsSets || heldQuantity > 0 || unassignedQuantity > 0 ? (
          <div className="part-stock-notes">
            {countsSets ? <span>On Hand and Available to Sell count complete SKU sets.</span> : null}
            {heldQuantity > 0 ? <span>Stock on hold is unavailable for sale or use.</span> : null}
            {unassignedQuantity > 0 ? <span>Location Unassigned: {numberFormatter.format(unassignedQuantity)} {part.no_box_needed ? "units" : "boxes"}</span> : null}
          </div>
        ) : null}
      </section>

      <nav className="part-detail-tabs" aria-label="Part detail tabs">
        {tabs.map((tab) => (
          <Link
            aria-current={activeTab === tab.key ? "page" : undefined}
            href={partTabHref(tab.key)}
            key={tab.key}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {activeTab === "profile" ? (
        <section className="detail-section">
          <div className="two-column-grid">
            <div className="info-card">
              <div className="card-heading">
                <h3>Part Profile</h3>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>Part SKU</dt>
                  <dd>{part.sku}</dd>
                </div>
                <div>
                  <dt>Part Name</dt>
                  <dd>{part.name}</dd>
                </div>
                <div>
                  <dt>Brand</dt>
                  <dd>{part.brand_name}</dd>
                </div>
                <div>
                  <dt>Product Type</dt>
                  <dd>{partType} · {editTypeLink}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{label(part.status)}</dd>
                </div>
              </dl>
            </div>
            <div className="info-card">
              <div className="card-heading">
                <h3>Parent Product Summary</h3>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>Linked Products</dt>
                  <dd>{numberFormatter.format(part.usedInParents.length)}</dd>
                </div>
                <div>
                  <dt>Link Type</dt>
                  <dd>
                    {part.usedInParents.length === 0
                      ? "Generic part"
                      : "Product-specific part"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === "images" ? (
        <section className="detail-section">
          <section className="list-header-panel list-header-panel--compact">
            <span>
              {numberFormatter.format(part.images.length)} part images
            </span>
            <div className="list-actions">
              <Link
                className="text-action"
                href={`/?module=edit-product-images&product=${part.id}&return_module=product-parts`}
              >
                Edit Images
              </Link>
            </div>
          </section>
          {part.images.length === 0 ? (
            <div className="info-card">
              No images have been uploaded for this part.
            </div>
          ) : (
            <div className="image-gallery-grid">
              {part.images.map((image) => (
                <article className="image-tile" key={image.id}>
                  <div className="image-preview-frame">
                    <img
                      alt={image.display_name ?? image.original_file_name}
                      src={image.public_url}
                    />
                  </div>
                  <div className="image-tile-body">
                    <strong>
                      {image.display_name ?? image.original_file_name}
                    </strong>
                    <span>{label(image.image_category)}</span>
                    <a
                      className="table-link"
                      href={image.public_url}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Open image
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {activeTab === "inventory" ? (
        <section className="detail-section">
          {part.warehouse_reservations ? <WarehouseStockAvailability stock={part.warehouse_reservations} orders={part.reservation_orders} /> : null}
          <section className="list-header-panel list-header-panel--compact">
            <span>
              {numberFormatter.format(part.inventoryBalances.length)} inventory
              balances
            </span>
            <div className="list-actions">
              <Link
                className="text-action"
                href={productEditHref("edit-product-inventory", part.id, { tab: "inventory", warehouseReturn }, { return_module: "product-parts" })}
              >
                Edit Inventory
              </Link>
            </div>
          </section>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Box</th>
                  <th>Warehouse</th>
                  <th>Bin / Location</th>
                  <th>Condition</th>
                  <th>On Hand</th>
                  <th>{part.order_reserved_quantity === null ? "Allocated" : "Legacy hold"}</th>
                  <th>{part.order_reserved_quantity === null ? "Available" : "After legacy hold"}</th>
                </tr>
              </thead>
              <tbody>
                {part.inventoryBalances.length === 0 ? (
                  <tr>
                    <td colSpan={7}>No inventory balances found.</td>
                  </tr>
                ) : (
                  part.inventoryBalances.map((balance) => (
                    <tr className={isUnassignedInventoryBalance(balance) ? "product-inventory-row--unassigned" : undefined} key={balance.id}>
                      <td>
                        {balance.box_sequence
                          ? `Box ${balance.box_sequence}${balance.box_label ? ` / ${balance.box_label}` : ""}`
                          : "SKU balance"}
                      </td>
                      <td>{balance.warehouse_name}</td>
                      <td>{isUnassignedInventoryBalance(balance) ? "Location Unassigned" : balance.location_code}</td>
                      <td>{label(balance.inventory_condition)}</td>
                      <td>
                        {numberFormatter.format(balance.quantity_on_hand)}
                      </td>
                      <td>
                        {numberFormatter.format(balance.quantity_allocated)}
                      </td>
                      <td>
                        {numberFormatter.format(balance.quantity_available)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {activeTab === "parents" ? (
        <section className="detail-section" aria-labelledby="part-parent-links-heading">
          <header className="list-header-panel part-parent-links-header">
            <h2 id="part-parent-links-heading">Parent Products ({numberFormatter.format(part.usedInParents.length)})</h2>
            <Link
              className="small-action"
              href={partParentEditorHref(part.id, { listState, warehouseReturn }, parent?.id)}
            >
              Add Parent Products
            </Link>
          </header>
          <div className="table-wrap">
            <table aria-labelledby="part-parent-links-heading" className="part-parent-links-table">
              <thead>
                <tr>
                  <th scope="col">Parent SKU</th>
                  <th scope="col">Parent Product</th>
                  <th scope="col">Part Product Type</th>
                  <th scope="col">Required</th>
                  <th scope="col">Notes</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {part.usedInParents.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      This is a generic part. It is not linked to a parent
                      product yet.
                    </td>
                  </tr>
                ) : (
                  part.usedInParents.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <Link
                          className="table-link"
                          href={entry.parent_product_id === parent?.id && parentPartsHref ? parentPartsHref : productDetailHref(entry.parent_product_id)}
                        >
                          {entry.parent_sku}
                        </Link>
                      </td>
                      <td>{entry.parent_name}</td>
                      <td>{partType}</td>
                      <td>{entry.is_required ? "Yes" : "No"}</td>
                      <td>{entry.notes ?? "Not set"}</td>
                      <td>
                        <form action={removeParentLinkAction}>
                          <input name="part_id" type="hidden" value={part.id} />
                          <ProductEditReturnFields context={{ listState, warehouseReturn }} />
                          {parent && entry.parent_product_id !== parent.id ? <input name="product_parent" type="hidden" value={parent.id} /> : null}
                          <input
                            name="parent_link_id"
                            type="hidden"
                            value={entry.id}
                          />
                          <RemoveParentLinkButton partSku={part.sku} parentSku={entry.parent_sku} />
                        </form>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </section>
  );
}
