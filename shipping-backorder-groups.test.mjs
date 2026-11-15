import assert from "node:assert/strict";
import test from "node:test";
import { groupShippingBackorders } from "./src/lib/shipping-backorder-groups.ts";

const sourceOrder = (id, createdAt, number) => ({
  created_at: createdAt,
  customer_name_snapshot: `Customer ${id}`,
  customer_po_number: `PO-${id}`,
  id,
  order_date: createdAt.slice(0, 10),
  sales_order_number: number,
  status: "open",
  total_amount: 100,
});

test("backorders group by order and put the oldest order first", () => {
  const older = sourceOrder("older", "2026-08-01T12:00:00Z", "SO-1");
  const newer = sourceOrder("newer", "2026-09-01T12:00:00Z", "SO-2");
  const groups = groupShippingBackorders([
    { backorderQuantity: 1, order: newer, product_sku_snapshot: "SKU-C" },
    { backorderQuantity: 2, order: older, product_sku_snapshot: "SKU-B" },
    { backorderQuantity: 3, order: older, product_sku_snapshot: "SKU-A" },
  ]);

  assert.deepEqual(groups.map((group) => group.order.id), ["older", "newer"]);
  assert.equal(groups[0].backorderedQuantity, 5);
  assert.deepEqual(groups[0].lines.map((line) => line.product_sku_snapshot), ["SKU-A", "SKU-B"]);
});
