import assert from "node:assert/strict";
import test from "node:test";
import { groupShippingBackordersBySku } from "./src/lib/shipping-backorder-sku-groups.ts";

const order = (id, createdAt, number) => ({
  created_at: createdAt,
  customer_name_snapshot: `Customer ${id}`,
  customer_po_number: `PO-${id}`,
  id,
  order_date: createdAt.slice(0, 10),
  sales_order_number: number,
  status: "open",
  total_amount: 100,
});

test("backorders group by SKU and affected orders are oldest first", () => {
  const older = order("older", "2026-08-01T12:00:00Z", "SO-1");
  const newer = order("newer", "2026-09-01T12:00:00Z", "SO-2");
  const groups = groupShippingBackordersBySku([
    {
      backorderQuantity: 1,
      order: newer,
      product_id: "b",
      product_name_snapshot: "Shade",
      product_sku_snapshot: "SKU-B",
      unshippedQuantity: 2,
    },
    {
      backorderQuantity: 3,
      order: newer,
      product_id: "a",
      product_name_snapshot: "Glass",
      product_sku_snapshot: "SKU-A",
      unshippedQuantity: 4,
    },
    {
      backorderQuantity: 2,
      order: older,
      product_id: "a",
      product_name_snapshot: "Glass",
      product_sku_snapshot: "SKU-A",
      unshippedQuantity: 2,
    },
  ]);

  assert.deepEqual(groups.map((group) => group.sku), ["SKU-A", "SKU-B"]);
  assert.equal(groups[0].backorderedQuantity, 5);
  assert.deepEqual(groups[0].lines.map((line) => line.order.id), ["older", "newer"]);
  assert.deepEqual(groups[0].lines.map((line) => line.unshippedQuantity), [2, 4]);
});
