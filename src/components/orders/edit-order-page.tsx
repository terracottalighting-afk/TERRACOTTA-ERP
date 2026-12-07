import { OrderBreadcrumb } from "@/components/orders/order-navigation";
import { orderDetailHref, orderListHref, withOrderNavigation } from "@/lib/order-navigation";
import Link from "next/link";
import { money } from "@/lib/formatters";
import { EditOrderAddresses } from "./edit-order-addresses";
import { EditOrderSalesCoverage, type CoverageSalesRepOption, type CoverageTerritoryOption } from "./edit-order-sales-coverage";
import { OrderEntryPartsInitializer } from "./order-entry-parts-initializer";
import { OrderStatusFields, type OrderStatusReasonOption } from "./order-status-fields";
import type { OrderPartOption, OrderProductOption, OrderShipToOption } from "./order-entry-form";
import type { AddressCountry } from "@/lib/address-region-settings";

type OrderAddressOption = OrderShipToOption & {
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  email: string | null;
  postalCode: string | null;
  stateProvince: string | null;
};

export type OrderEditSection = "header" | "coverage" | "ship_to" | "bill_to" | "lines" | "notes";

const sectionLabels: Record<OrderEditSection, string> = {
  header: "Order Header",
  coverage: "Sales Coverage",
  ship_to: "Ship-to Address",
  bill_to: "Bill-to Address",
  lines: "Order Lines",
  notes: "Order Notes",
};

type SalesOrderDetail = {
  allow_partial_shipping: boolean;
  bill_to_snapshot_json: Record<string, unknown> | null;
  customer_account_id: string;
  customer_name_snapshot: string;
  customer_po_number: string;
  id: string;
  lines: {
    discount_percent: number;
    id: string;
    product_name_snapshot: string;
    product_sku_snapshot: string;
    quantity_ordered: number;
    quantity_shipped: number;
    unit_price: number;
  }[];
  notes: string | null;
  order_date: string;
  order_type: string;
  sales_order_number: string;
  sales_rep_agency_id_snapshot: string | null;
  sales_rep_id_snapshot: string | null;
  ship_to_snapshot_json: Record<string, unknown>;
  shipping_priority: string;
  status: string;
  status_reason: string | null;
  status_reason_setting_id: string | null;
  territory_id_snapshot: string | null;
};

export function EditOrderPage({
  billingAddressOptions,
  addressCountries,
  defaultDiscountPercent,
  editSection,
  error,
  order,
  orderList,
  returnCustomerId,
  parts,
  products,
  reasons,
  salesRepOptions,
  shipToOptions,
  territoryOptions,
  updateAction,
}: {
  addressCountries: AddressCountry[];
  billingAddressOptions: OrderAddressOption[];
  defaultDiscountPercent: number;
  editSection: OrderEditSection;
  error?: string;
  order: SalesOrderDetail;
  orderList?: string;
  returnCustomerId?: string;
  parts: OrderPartOption[];
  products: OrderProductOption[];
  reasons: OrderStatusReasonOption[];
  salesRepOptions: CoverageSalesRepOption[];
  shipToOptions: OrderAddressOption[];
  territoryOptions: CoverageTerritoryOption[];
  updateAction: (formData: FormData) => Promise<void>;
}) {
  const detailHref = orderDetailHref(order.id, orderList, "profile", returnCustomerId);
  const operationallyEditable = ["open", "partially_shipped", "pending", "hold"].includes(order.status);
  const headerEditable = !["closed", "cancelled", "deleted", "converted"].includes(order.status);
  const editable = editSection === "header" ? headerEditable : operationallyEditable;
  const isQuote = order.order_type === "quote";
  const isAddressEdit = editSection === "ship_to" || editSection === "bill_to";
  const editorTitle = `Edit ${isQuote && editSection === "header" ? "Quote Header" : sectionLabels[editSection]}`;
  const customerLink = <Link className="context-parent-link" href={withOrderNavigation("/?customer=" + order.customer_account_id, { from_order: order.id, from_order_tab: "profile", order_list: orderList, return_customer: returnCustomerId })}>
    {order.customer_name_snapshot}
  </Link>;

  return <>
    <header className="workspace-header module-dashboard-header">
      <div>
        <OrderBreadcrumb listHref={orderListHref(orderList, isQuote)} orderNumber={order.sales_order_number}
          destination={{ orderHref: detailHref, orderLinkLabel: order.sales_order_number, title: editorTitle }} />
        <h1>{editorTitle}</h1>
      </div>
    </header>
    <section className="dashboard-panel customer-account-editor order-section-editor">
      <header className="record-hero customer-account-editor-header">
        <p className="order-section-editor-context">
          <span>{order.sales_order_number}</span><span aria-hidden="true">·</span>{customerLink}
        </p>
      </header>
      {error ? <p className="form-alert">{error}</p> : null}
      {!editable ? <p className="form-alert">Closed, cancelled, deleted, or converted orders cannot be edited.</p> : null}
      <form action={updateAction} className="customer-form customer-account-editor-form order-entry-form" data-default-discount={defaultDiscountPercent}>
        {editSection === "lines" ? <OrderEntryPartsInitializer /> : null}
        <input name="order_id" type="hidden" value={order.id} />
        {orderList ? <input name="order_list" type="hidden" value={orderList} /> : null}
        {returnCustomerId ? <input name="return_customer" type="hidden" value={returnCustomerId} /> : null}
        <input name="customer_id" type="hidden" value={order.customer_account_id} />
        <input name="edit_section" type="hidden" value={editSection} />
        {editSection === "lines" ? <input data-order-lines name="new_order_lines" type="hidden" value="[]" /> : null}
        {editSection === "header" ? <fieldset>
          <legend>{isQuote ? "Quote Header" : "Order Header"}</legend>
          <div className="form-grid form-grid--two">
            <label>
              Customer PO No.
              <input defaultValue={order.customer_po_number} disabled={!editable} name="customer_po_number" required />
            </label>
            <label>
              Order Date
              <input defaultValue={order.order_date} readOnly />
            </label>
            <OrderStatusFields allowCancelled disabled={!operationallyEditable} initialReason={order.status_reason ?? ""} initialReasonSettingId={order.status_reason_setting_id ?? ""} initialStatus={order.status} reasons={reasons} />
            <label>
              Shipping Priority
              <select defaultValue={order.shipping_priority} disabled={!editable || order.order_type === "quote"} name="shipping_priority">
                <option value="normal">Normal</option>
                <option value="highest">Highest</option>
              </select>
            </label>
            {!isQuote ? (
              <label>
                Partial Shipping
                <select
                  defaultValue={order.allow_partial_shipping ? "yes" : "no"}
                  disabled={!editable}
                  name="allow_partial_shipping"
                >
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
                <small className="field-help">
                  No blocks shipment until every remaining item is in stock.
                </small>
              </label>
            ) : null}
          </div>
        </fieldset> : null}
        {editSection === "coverage" ? (
          <fieldset>
            <legend>Sales Coverage</legend>
            <EditOrderSalesCoverage
              disabled={!editable}
              initialAgencyId={order.sales_rep_agency_id_snapshot}
              initialRepId={order.sales_rep_id_snapshot}
              initialTerritoryId={order.territory_id_snapshot}
              salesRepOptions={salesRepOptions}
              territoryOptions={territoryOptions}
            />
          </fieldset>
        ) : null}
        {isAddressEdit ? <EditOrderAddresses
          addressCountries={addressCountries}
          billingAddressOptions={billingAddressOptions}
          billingSnapshot={order.bill_to_snapshot_json}
          disabled={!editable}
          section={editSection}
          shipToOptions={shipToOptions}
          shipToSnapshot={order.ship_to_snapshot_json}
        /> : null}
        {editable && editSection === "lines" ? <EditOrderItemsPicker parts={parts} products={products} /> : null}
        {editSection === "lines" ? <fieldset>
          <legend>Order Lines</legend>
          <p className="fieldset-note">Only unshipped lines can be changed or removed. Order totals update automatically when you save.</p>
          <div className="table-wrap">
            <table className="data-table edit-order-lines-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Ordered</th>
                  <th>Shipped</th>
                  <th>Unit Price</th>
                  <th>Discount</th>
                  <th>Remove</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((line) => {
                  const locked = !editable || Number(line.quantity_shipped) > 0;
                  return (
                    <tr key={line.id}>
                      <td>
                        {line.product_sku_snapshot}
                        <input name="line_id" type="hidden" value={line.id} />
                      </td>
                      <td>{line.product_name_snapshot}</td>
                      <td>
                        {locked ? (
                          line.quantity_ordered
                        ) : (
                          <input defaultValue={line.quantity_ordered} min={1} name={`quantity_${line.id}`} required step="1" type="number" />
                        )}
                      </td>
                      <td>{line.quantity_shipped}</td>
                      <td>
                        {locked ? (
                          money(Number(line.unit_price))
                        ) : (
                          <input defaultValue={line.unit_price} min={0} name={`unit_price_${line.id}`} required step="0.01" type="number" />
                        )}
                      </td>
                      <td>
                        {locked ? (
                          `${line.discount_percent}%`
                        ) : (
                          <input
                            defaultValue={line.discount_percent}
                            inputMode="decimal"
                            name={`discount_percent_${line.id}`}
                            pattern="[0-9]*[.]?[0-9]*"
                            required
                            type="text"
                          />
                        )}
                      </td>
                      <td>
                        {locked ? (
                          "Locked"
                        ) : (
                          <label className="inline-checkbox">
                            <input name="delete_line_id" type="checkbox" value={line.id} /> Remove
                          </label>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </fieldset> : null}
        {editSection === "notes" ? <fieldset>
          <legend>Notes</legend>
          <div className="form-grid"><label className="full-width-field">
            Internal Order Notes
            <textarea defaultValue={order.notes ?? ""} disabled={!editable} name="notes" rows={4} />
          </label></div>
        </fieldset> : null}
        {editable ? (
          <div className="form-actions">
            <button className="primary-action" type="submit">
              Save Changes
            </button>
            <Link className="secondary-action secondary-action--light" href={detailHref}>
              Cancel
            </Link>
          </div>
        ) : null}
      </form>
    </section>
  </>;
}

function EditOrderItemsPicker({ parts, products }: { parts: OrderPartOption[]; products: OrderProductOption[] }) {
  return (
    <fieldset>
      <legend>Add Items</legend>
      <p className="fieldset-note">Search and add regular products or parts. New items are added when you save the order.</p>
      <div
        className="order-product-search"
        data-order-product-picker
        data-parent-products={JSON.stringify(
          products.map((product) => ({
            id: product.id,
            name: product.name,
            sku: product.sku,
          })),
        )}
        data-part-options={JSON.stringify(parts)}
        data-products={JSON.stringify(products)}
      >
        <div className="order-search-heading">
          <label className="order-search-label">Search SKU or Product Name</label>
          <label className="checkbox-label order-part-toggle">
            <input name="search_parts" type="checkbox" /> Search Parts
          </label>
        </div>
        <div className="order-search-mode order-search-mode--products">
          <label>
            <input autoComplete="off" list="edit-order-product-options" name="product_search" placeholder="Type a SKU or product name" />
            <datalist id="edit-order-product-options">
              {products.map((product) => (
                <option key={product.id} label={`${product.name} | ${product.brandName}`} value={product.sku} />
              ))}
            </datalist>
          </label>
          <div className="order-product-results" data-product-results />
          <p className="fieldset-note" data-product-empty />
        </div>
        <div className="order-search-mode order-search-mode--parts">
          <label className="checkbox-label order-generic-toggle">
            <input name="search_generic_part" type="checkbox" /> Search a generic part
          </label>
          <div className="part-search-mode part-search-mode--parent">
            <div
              className="part-parent-search-grid"
              data-order-part-picker
              data-parent-products={JSON.stringify(
                products.map((product) => ({
                  id: product.id,
                  name: product.name,
                  sku: product.sku,
                })),
              )}
              data-part-options={JSON.stringify(parts)}
            >
              <div>
                <label>
                  Enter a Parent SKU/Name
                  <input autoComplete="off" list="edit-order-parent-options" name="parent_part_search" placeholder="Type a parent SKU or name" />
                  <datalist id="edit-order-parent-options">
                    {products.map((product) => (
                      <option key={product.id} label={`${product.name} | ${product.brandName}`} value={product.sku} />
                    ))}
                  </datalist>
                </label>
              </div>
              <div className="part-child-picker" data-child-parts>
                <span className="part-picker-label">Child Parts</span>
                <p className="fieldset-note">Pick a parent product to display its child parts.</p>
              </div>
            </div>
          </div>
          <div className="part-search-mode part-search-mode--generic">
            <label>
              Search Generic Part Name or SKU
              <input autoComplete="off" list="edit-order-generic-part-options" name="generic_part_search" placeholder="Type a part name or SKU" />
              <datalist id="edit-order-generic-part-options">
                {parts
                  .filter((part) => part.parentProductIds.length === 0)
                  .map((part) => (
                    <option key={part.id} label={part.name} value={part.sku} />
                  ))}
              </datalist>
            </label>
            <div className="order-product-results" data-generic-part-results />
            <p className="fieldset-note" data-generic-part-empty />
          </div>
        </div>
      </div>
      <div className="native-order-lines" data-native-order-lines />
      <div className="order-total">
        <span>New Items Subtotal</span>
        <strong data-native-order-subtotal>$0.00</strong>
      </div>
    </fieldset>
  );
}
