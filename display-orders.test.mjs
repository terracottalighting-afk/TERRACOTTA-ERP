import assert from "node:assert/strict";
import test from "node:test";
import { groupDisplayOrders } from "./src/lib/display-orders.ts";

const order = (id, customerId, orderDate) => ({ id, customerId, customerName: `Customer ${customerId}`,
  customerPo: `PO-${id}`, salesOrderNumber: `SO-${id}`, orderDate, currency: "USD" });
const line = (orderId, ordered, shipped, cancelled, unitPrice, discountPercent) => ({ orderId, ordered,
  shipped, cancelled, cleared: 0, unitPrice, discountPercent });

test("display orders group by customer and sort groups and orders by oldest date", () => {
  const groups = groupDisplayOrders([
    order("a2", "A", "2026-03-01"), order("b1", "B", "2026-02-01"), order("a1", "A", "2026-01-01"),
  ], [line("a1", 1, 1, 0, 100, 10), line("a2", 1, 0, 0, 100, 20), line("b1", 1, 1, 0, 100, 0)]);
  assert.deepEqual(groups.map((group) => [group.customerId, group.orders.map((item) => item.id)]), [
    ["A", ["a1", "a2"]], ["B", ["b1"]],
  ]);
});

test("display values and effective discount exclude cancelled pieces", () => {
  const [group] = groupDisplayOrders([order("a", "A", "2026-01-01")], [
    line("a", 3, 1, 1, 100, 10), line("a", 2, 0, 0, 50, 20),
  ]);
  assert.equal(group.orders[0].orderedPieces, 4);
  assert.equal(group.orders[0].shippedPieces, 1);
  assert.equal(group.orders[0].beforeDiscount, 300);
  assert.equal(group.orders[0].afterDiscount, 260);
  assert.equal(Math.round(group.orders[0].discountRate * 10) / 10, 13.3);
});
