import { Fragment } from "react";
import Link from "next/link";
import { EmptyState, StatusBadge } from "@/components/ui";
import {
  dateLabel,
  label,
  money,
  numberFormatter,
  timestampLabel,
} from "@/lib/formatters";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { groupShippingBackorders } from "@/lib/shipping-backorder-groups";
import { groupShippingBackordersBySku } from "@/lib/shipping-backorder-sku-groups";
import { groupReadyShippingOrders } from "@/lib/shipping-ready-groups";

export async function ShippingDashboardPage({
  error,
  notice,
  setShippingPriorityAction,
  shippingTab,
}: {
  error?: string;
  notice?: string;
  setShippingPriorityAction: (formData: FormData) => Promise<void>;
  shippingTab?: string;
}) {
  const activeTab = [
    "ready",
    "backorders",
    "backorder-skus",
    "shipped",
  ].includes(shippingTab ?? "")
    ? shippingTab!
    : "ready";
  const supabase = createSupabaseAdminClient();
  const { data: orders, error: ordersError } = await supabase
    .from("sales_order")
    .select(
      "id, customer_account_id, sales_order_number, customer_name_snapshot, customer_po_number, created_at, order_date, order_type, ship_to_display_name_snapshot, shipping_priority, status, total_amount",
    )
    .in("status", ["open", "partially_shipped", "pending_invoicing", "partial_closed"])
    .in("order_type", [
      "regular",
      "display",
      "rga_replacement",
      "catalog_marketing",
    ]);
  if (ordersError) throw new Error(ordersError.message);

  const orderIds = (orders ?? []).map((order) => order.id);
  const { data: lines, error: linesError } = orderIds.length
    ? await supabase
        .from("sales_order_line")
        .select(
          "sales_order_id, product_id, product_sku_snapshot, product_name_snapshot, quantity_ordered, quantity_shipped, quantity_cancelled, quantity_cleared",
        )
        .in("sales_order_id", orderIds)
    : { data: [], error: null };
  if (linesError) throw new Error(linesError.message);

  const productIds = [...new Set((lines ?? []).map((line) => line.product_id))];
  const { data: inventory, error: inventoryError } = productIds.length
    ? await supabase
        .from("inventory_sku_summary")
        .select(
          "product_id, sellable_quantity, total_quantity_on_hand, total_quantity_allocated, next_incoming_eta",
        )
        .in("product_id", productIds)
    : { data: [], error: null };
  if (inventoryError) throw new Error(inventoryError.message);

  const { data: products, error: productsError } = productIds.length
    ? await supabase
        .from("product")
        .select(
          "id, brand_id, default_price, imap_price, msrp_price, currency, status",
        )
        .in("id", productIds)
    : { data: [], error: null };
  if (productsError) throw new Error(productsError.message);
  const brandIds = [
    ...new Set((products ?? []).map((product) => product.brand_id)),
  ];
  const { data: brands, error: brandsError } = brandIds.length
    ? await supabase.from("brand").select("id, name").in("id", brandIds)
    : { data: [], error: null };
  if (brandsError) throw new Error(brandsError.message);

  const { data: incoming, error: incomingError } = productIds.length
    ? await supabase
        .from("incoming_inventory")
        .select(
          "product_id, expected_quantity, received_quantity, pre_allocated_quantity, expected_date",
        )
        .in("product_id", productIds)
    : { data: [], error: null };
  if (incomingError) throw new Error(incomingError.message);

  const { data: shippedOrders, error: shippedOrdersError } = await supabase
    .from("sales_order")
    .select(
      "id, sales_order_number, customer_name_snapshot, customer_po_number, created_at, order_date, order_type, ship_to_display_name_snapshot, status",
    )
    .in("status", ["partially_shipped", "shipped", "pending_invoicing", "partial_closed", "closed"])
    .in("order_type", [
      "regular",
      "display",
      "rga_replacement",
      "catalog_marketing",
    ])
    .order("updated_at", { ascending: false })
    .limit(100);
  if (shippedOrdersError) throw new Error(shippedOrdersError.message);
  const shippedOrderIds = (shippedOrders ?? []).map((order) => order.id);
  const { data: shippedPackingLists, error: shippedPackingListsError } = shippedOrderIds.length
    ? await supabase
        .from("packing_list")
        .select("sales_order_id, ship_date")
        .in("sales_order_id", shippedOrderIds)
        .not("ship_date", "is", null)
    : { data: [], error: null };
  if (shippedPackingListsError) throw new Error(shippedPackingListsError.message);
  const shippedDateByOrderId = new Map<string, string>();
  for (const packingList of shippedPackingLists ?? []) {
    if (!packingList.ship_date) continue;
    const currentDate = shippedDateByOrderId.get(packingList.sales_order_id);
    if (!currentDate || packingList.ship_date > currentDate) {
      shippedDateByOrderId.set(packingList.sales_order_id, packingList.ship_date);
    }
  }

  const availableByProduct = new Map(
    (inventory ?? []).map((item) => [
      item.product_id,
      Number(item.sellable_quantity ?? 0),
    ]),
  );
  const inventoryByProduct = new Map(
    (inventory ?? []).map((item) => [item.product_id, item]),
  );
  const productById = new Map(
    (products ?? []).map((product) => [product.id, product]),
  );
  const brandById = new Map(
    (brands ?? []).map((brand) => [brand.id, brand.name]),
  );
  const incomingByProduct = new Map<
    string,
    { quantity: number; eta: string | null }
  >();
  for (const item of incoming ?? []) {
    const existing = incomingByProduct.get(item.product_id) ?? {
      quantity: 0,
      eta: null,
    };
    const quantity = Math.max(
      0,
      Number(item.expected_quantity ?? 0) -
        Number(item.received_quantity ?? 0) -
        Number(item.pre_allocated_quantity ?? 0),
    );
    incomingByProduct.set(item.product_id, {
      quantity: existing.quantity + quantity,
      eta:
        !existing.eta ||
        (item.expected_date && item.expected_date < existing.eta)
          ? item.expected_date
          : existing.eta,
    });
  }
  const queueRows = (orders ?? [])
    .map((order) => {
      const orderLines = (lines ?? []).filter(
        (line) => line.sales_order_id === order.id,
      );
      const orderedQuantity = orderLines.reduce(
        (sum, line) => sum + Number(line.quantity_ordered ?? 0),
        0,
      );
      const remainingQuantity = orderLines.reduce(
        (sum, line) =>
          sum +
          Math.max(
            0,
            Number(line.quantity_ordered ?? 0) -
              Number(line.quantity_shipped ?? 0) -
              Number(line.quantity_cancelled ?? 0) -
              Number(line.quantity_cleared ?? 0),
          ),
        0,
      );
      const readyQuantity = orderLines.reduce((sum, line) => {
        const remaining = Math.max(
          0,
          Number(line.quantity_ordered ?? 0) -
            Number(line.quantity_shipped ?? 0) -
            Number(line.quantity_cancelled ?? 0) -
            Number(line.quantity_cleared ?? 0),
        );
        return (
          sum +
          Math.min(remaining, availableByProduct.get(line.product_id) ?? 0)
        );
      }, 0);
      return { ...order, orderedQuantity, readyQuantity, remainingQuantity };
    })
    .filter((order) => order.readyQuantity > 0);
  const queueGroups = groupReadyShippingOrders(queueRows);

  const orderById = new Map((orders ?? []).map((order) => [order.id, order]));
  const backorderRows = (lines ?? [])
    .map((line) => {
      const remaining = Math.max(
        0,
        Number(line.quantity_ordered ?? 0) -
          Number(line.quantity_shipped ?? 0) -
          Number(line.quantity_cancelled ?? 0) -
          Number(line.quantity_cleared ?? 0),
      );
      const available = availableByProduct.get(line.product_id) ?? 0;
      const incomingItem = incomingByProduct.get(line.product_id) ?? {
        quantity: 0,
        eta: null,
      };
      return {
        ...line,
        available,
        backorderQuantity: Math.max(0, remaining - available),
        incomingQuantity: incomingItem.quantity,
        eta: incomingItem.eta,
        unshippedQuantity: remaining,
        order: orderById.get(line.sales_order_id),
      };
    })
    .filter((line) => line.order && line.backorderQuantity > 0)
    .sort((left, right) =>
      String(left.order?.created_at).localeCompare(
        String(right.order?.created_at),
      ),
    );
  const backorderGroups = groupShippingBackorders(
    backorderRows.map((line) => ({ ...line, order: line.order! })),
  );
  const backorderSkuGroups = groupShippingBackordersBySku(
    backorderRows.map((line) => ({ ...line, order: line.order! })),
  );
  const activeTabLabel = activeTab === "backorders"
    ? "Backorders"
    : activeTab === "backorder-skus"
      ? "SKUs on Backorder"
      : activeTab === "shipped"
        ? "Shipped Orders"
        : "Ready to Ship";

  return (
    <section className="dashboard-panel">
      {error ? <p className="form-alert">{error}</p> : null}
      {notice ? <p className="form-notice">{notice}</p> : null}
      <nav
        className="shipping-dashboard-box-tabs"
        aria-label="Shipping dashboard views"
      >
        <Link
          aria-current={activeTab === "ready" ? "page" : undefined}
          href="/?module=shipping&shipping_tab=ready"
        >
          <span>Ready to Ship</span>
          <strong>{numberFormatter.format(queueRows.length)}</strong>
        </Link>
        <Link
          aria-current={activeTab === "backorders" ? "page" : undefined}
          href="/?module=shipping&shipping_tab=backorders"
        >
          <span>Backorders</span>
          <strong>{numberFormatter.format(backorderGroups.length)}</strong>
        </Link>
        <Link
          aria-current={activeTab === "backorder-skus" ? "page" : undefined}
          href="/?module=shipping&shipping_tab=backorder-skus"
        >
          <span>SKUs on Backorder</span>
          <strong>{numberFormatter.format(backorderSkuGroups.length)}</strong>
        </Link>
        <Link
          aria-current={activeTab === "shipped" ? "page" : undefined}
          href="/?module=shipping&shipping_tab=shipped"
        >
          <span>Shipped Orders</span>
          <strong>{numberFormatter.format((shippedOrders ?? []).length)}</strong>
        </Link>
      </nav>
      <h2 className="shipping-list-title">{activeTabLabel}</h2>
      {activeTab === "ready" ? (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Priority</th>
                  <th>Sales Order</th>
                  <th>Customer</th>
                  <th>Customer PO</th>
                  <th>Ship-to</th>
                  <th>Order Date / Time</th>
                  <th>Type</th>
                  <th>Ordered</th>
                  <th>Ready to Ship</th>
                  <th>Status</th>
                  <th>Manage</th>
                </tr>
              </thead>
              <tbody>
                {queueGroups.map((group) => (
                  <Fragment key={group.customerAccountId}>
                    <tr className="shipping-customer-group-row">
                      <th colSpan={11} scope="rowgroup">
                        <span>{group.customerName}</span>
                        <small>
                          {numberFormatter.format(group.orders.length)} {group.orders.length === 1 ? "order" : "orders"} · {numberFormatter.format(group.highestPriorityCount)} highest priority
                        </small>
                      </th>
                    </tr>
                    {group.orders.map((order) => (
                    <tr key={order.id}>
                    <td>
                      <StatusBadge
                        tone={
                          order.shipping_priority === "highest"
                            ? "warn"
                            : "neutral"
                        }
                        value={
                          order.shipping_priority === "highest"
                            ? "Highest"
                            : "Normal"
                        }
                      />
                    </td>
                    <td>
                      <Link
                        className="table-link"
                        href={`/?module=orders&order=${order.id}`}
                      >
                        {order.sales_order_number}
                      </Link>
                    </td>
                    <td>{order.customer_name_snapshot}</td>
                    <td>{order.customer_po_number}</td>
                    <td>{order.ship_to_display_name_snapshot}</td>
                    <td>{timestampLabel(order.created_at)}</td>
                    <td>{label(order.order_type)}</td>
                    <td>{numberFormatter.format(order.orderedQuantity)}</td>
                    <td>
                      <strong>
                        {numberFormatter.format(order.readyQuantity)}
                      </strong>
                    </td>
                    <td>
                      <StatusBadge tone="good" value={order.status} />
                    </td>
                    <td>
                      <form action={setShippingPriorityAction}>
                        <input name="order_id" type="hidden" value={order.id} />
                        <input
                          name="shipping_priority"
                          type="hidden"
                          value={
                            order.shipping_priority === "highest"
                              ? "normal"
                              : "highest"
                          }
                        />
                        <button
                          className="text-action text-action--button"
                          type="submit"
                        >
                          {order.shipping_priority === "highest"
                            ? "Set Normal"
                            : "Set Highest"}
                        </button>
                      </form>
                    </td>
                    </tr>
                    ))}
                  </Fragment>
                ))}
                {queueRows.length === 0 ? (
                  <tr>
                    <td colSpan={11}>
                      <EmptyState text="No orders currently have items ready to ship." />
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <p className="open-order-summary">
            Orders in queue:{" "}
            <strong>{numberFormatter.format(queueRows.length)}</strong> |
            Highest priority:{" "}
            <strong>
              {numberFormatter.format(
                queueRows.filter(
                  (order) => order.shipping_priority === "highest",
                ).length,
              )}
            </strong>
          </p>
        </>
      ) : null}
      {activeTab === "backorders" ? (
        <>
          {backorderGroups.length ? (
            <div className="backorder-order-list">
              <div className="backorder-order-header" aria-hidden="true">
                <span />
                <span>Order Number</span>
                <span>Customer</span>
                <span>PO Number</span>
                <span>Order Amount</span>
                <span>Order Date</span>
                <span>Backordered Items</span>
                <span>Lifecycle Status</span>
              </div>
              {backorderGroups.map((group, index) => (
                <details className="backorder-order-group" key={group.order.id} open={index === 0}>
                  <summary className="backorder-order-summary">
                    <span className="backorder-toggle" aria-hidden="true" />
                    <Link className="table-link" href={`/?module=orders&order=${group.order.id}`}>
                      {group.order.sales_order_number}
                    </Link>
                    <span>{group.order.customer_name_snapshot}</span>
                    <span>{group.order.customer_po_number}</span>
                    <span>{money(Number(group.order.total_amount ?? 0))}</span>
                    <span>{dateLabel(group.order.order_date)}</span>
                    <strong>{numberFormatter.format(group.backorderedQuantity)}</strong>
                    <StatusBadge
                      tone={["closed", "partial_closed"].includes(group.order.status) ? "good" : ["pending", "hold"].includes(group.order.status) ? "warn" : "primary"}
                      value={group.order.status}
                    />
                  </summary>
                  <div className="backorder-items-panel">
                    <div className="table-wrap">
                      <table className="data-table backorder-items-table">
                        <thead>
                          <tr>
                            <th>SKU</th>
                            <th>Item</th>
                            <th>Backordered</th>
                            <th>In Hand</th>
                            <th>Incoming</th>
                            <th>ETA</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.lines.map((line) => (
                            <tr key={`${line.sales_order_id}-${line.product_id}`}>
                              <td>{line.product_sku_snapshot}</td>
                              <td>{line.product_name_snapshot}</td>
                              <td><strong>{numberFormatter.format(line.backorderQuantity)}</strong></td>
                              <td>{numberFormatter.format(line.available)}</td>
                              <td>{numberFormatter.format(line.incomingQuantity)}</td>
                              <td>{dateLabel(line.eta)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </details>
              ))}
            </div>
          ) : <EmptyState text="No current backorders." />}
          <p className="open-order-summary">
            Backordered orders:{" "}
            <strong>{numberFormatter.format(backorderGroups.length)}</strong> |
            Backordered line items: <strong>{numberFormatter.format(backorderRows.length)}</strong> |
            Total backordered quantity:{" "}
            <strong>
              {numberFormatter.format(
                backorderRows.reduce(
                  (sum, line) => sum + line.backorderQuantity,
                  0,
                ),
              )}
            </strong>
          </p>
        </>
      ) : null}
      {activeTab === "backorder-skus" ? (
        <>
          {backorderSkuGroups.length ? (
            <div className="backorder-sku-list">
              <div className="backorder-sku-header" aria-hidden="true">
                <span />
                <span>SKU</span>
                <span>Name</span>
                <span>Brand</span>
                <span>Prices</span>
                <span>Pieces on Backorder</span>
                <span>On Hand</span>
                <span>Allocated</span>
                <span>ETA</span>
                <span>Status</span>
              </div>
              {backorderSkuGroups.map((group, index) => {
                const product = productById.get(group.productId);
                const productInventory = inventoryByProduct.get(
                  group.productId,
                );
                const prices = [
                  product?.default_price == null
                    ? null
                    : `Base ${money(product.default_price)}`,
                  product?.imap_price == null
                    ? null
                    : `IMAP ${money(product.imap_price)}`,
                  product?.msrp_price == null
                    ? null
                    : `MSRP ${money(product.msrp_price)}`,
                ].filter(Boolean);
                return (
                  <details
                    className="backorder-sku-group"
                    key={group.productId}
                    open={index === 0}
                  >
                    <summary className="backorder-sku-summary">
                      <span className="backorder-toggle" aria-hidden="true" />
                      <strong>{group.sku}</strong>
                      <span>{group.productName}</span>
                      <span>
                        {product
                          ? brandById.get(product.brand_id) ?? "Not set"
                          : "Not set"}
                      </span>
                      <span className="backorder-price-stack">
                        {prices.length
                          ? prices.map((price) => (
                              <small key={price}>{price}</small>
                            ))
                          : "Not set"}
                      </span>
                      <strong>
                        {numberFormatter.format(group.backorderedQuantity)}
                      </strong>
                      <span>
                        {numberFormatter.format(
                          Number(productInventory?.total_quantity_on_hand ?? 0),
                        )}
                      </span>
                      <span>
                        {numberFormatter.format(
                          Number(
                            productInventory?.total_quantity_allocated ?? 0,
                          ),
                        )}
                      </span>
                      <span>{dateLabel(productInventory?.next_incoming_eta)}</span>
                      <StatusBadge
                        tone={product?.status === "active" ? "good" : "neutral"}
                        value={product?.status ?? "Not set"}
                      />
                    </summary>
                    <div className="backorder-items-panel">
                      <div className="table-wrap">
                        <table className="data-table backorder-items-table">
                          <thead>
                            <tr>
                              <th>Order Number</th>
                              <th>Customer</th>
                              <th>PO Number</th>
                              <th>Order Amount</th>
                              <th>Order Date</th>
                              <th>Unshipped Pieces</th>
                              <th>Lifecycle Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.lines.map((line) => (
                              <tr key={`${line.order.id}-${line.product_id}`}>
                                <td>
                                  <Link
                                    className="table-link"
                                    href={`/?module=orders&order=${line.order.id}`}
                                  >
                                    {line.order.sales_order_number}
                                  </Link>
                                </td>
                                <td>{line.order.customer_name_snapshot}</td>
                                <td>{line.order.customer_po_number}</td>
                                <td>
                                  {money(Number(line.order.total_amount ?? 0))}
                                </td>
                                <td>{dateLabel(line.order.order_date)}</td>
                                <td>
                                  <strong>
                                    {numberFormatter.format(line.unshippedQuantity)}
                                  </strong>
                                </td>
                                <td>
                                  <StatusBadge
                                    tone={
                                      ["closed", "partial_closed"].includes(
                                        line.order.status,
                                      )
                                        ? "good"
                                        : ["pending", "hold"].includes(
                                              line.order.status,
                                            )
                                          ? "warn"
                                          : "primary"
                                    }
                                    value={line.order.status}
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          ) : (
            <EmptyState text="No SKUs are currently on backorder." />
          )}
          <p className="open-order-summary">
            SKUs on backorder:{" "}
            <strong>{numberFormatter.format(backorderSkuGroups.length)}</strong> |
            Affected orders:{" "}
            <strong>{numberFormatter.format(backorderGroups.length)}</strong> |
            Total pieces on backorder:{" "}
            <strong>
              {numberFormatter.format(
                backorderSkuGroups.reduce(
                  (sum, group) => sum + group.backorderedQuantity,
                  0,
                ),
              )}
            </strong>
          </p>
        </>
      ) : null}
      {activeTab === "shipped" ? (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Sales Order</th>
                  <th>Customer</th>
                  <th>Customer PO</th>
                  <th>Ship-to</th>
                  <th>Shipped Date</th>
                  <th>Type</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(shippedOrders ?? []).map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link
                        className="table-link"
                        href={`/?module=orders&order=${order.id}`}
                      >
                        {order.sales_order_number}
                      </Link>
                    </td>
                    <td>{order.customer_name_snapshot}</td>
                    <td>{order.customer_po_number}</td>
                    <td>{order.ship_to_display_name_snapshot}</td>
                    <td>{dateLabel(shippedDateByOrderId.get(order.id))}</td>
                    <td>{label(order.order_type)}</td>
                    <td>
                      <StatusBadge tone="good" value={order.status} />
                    </td>
                  </tr>
                ))}
                {(shippedOrders ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState text="No shipped orders found." />
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <p className="open-order-summary">
            Orders with shipments:{" "}
            <strong>
              {numberFormatter.format((shippedOrders ?? []).length)}
            </strong>
          </p>
        </>
      ) : null}
    </section>
  );
}
