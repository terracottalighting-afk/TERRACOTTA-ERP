import assert from "node:assert/strict";
import test from "node:test";
import { buildBackorderedItems } from "./src/lib/backordered-items.ts";

function line(id, productId, orderDate, quantityOrdered, overrides = {}) {
  return { id, productId, sku: productId, productName: productId, orderId: id, customerPo: `PO-${id}`,
    salesOrderNumber: `SO-${id}`, orderDate, quantityOrdered, quantityShipped: 0,
    quantityCancelled: 0, quantityCleared: 0, reservedOnHand: 0, ...overrides };
}

test("backorders account for reservations and available stock, with oldest shortages first", () => {
  const rows = buildBackorderedItems([
    line("new", "B", "2026-02-02", 8),
    line("older", "B", "2026-01-01", 10, { quantityShipped: 2, reservedOnHand: 3 }),
    line("first", "A", "2025-12-01", 4),
  ], new Map([
    ["A", { sellable: 1, eta: "2026-04-01" }],
    ["B", { sellable: 2, eta: "2026-03-01" }],
  ]));
  assert.deepEqual(rows.map((row) => [row.sku, row.totalBackordered, row.oldestOrderDate, row.eta]), [
    ["A", 3, "2025-12-01", "2026-04-01"],
    ["B", 11, "2026-01-01", "2026-03-01"],
  ]);
  assert.deepEqual(rows[1].customerPos.map((po) => [po.customerPo, po.quantity]), [["PO-older", 3], ["PO-new", 8]]);
});

test("fully covered orders and cancelled or shipped pieces do not appear", () => {
  const rows = buildBackorderedItems([
    line("covered", "A", "2026-01-01", 3),
    line("closed", "B", "2026-01-02", 5, { quantityShipped: 3, quantityCancelled: 2 }),
  ], new Map([["A", { sellable: 3, eta: null }]]));
  assert.deepEqual(rows, []);
});

test("unreserved stock does not cover an order awaiting actual allocation", () => {
  const rows = buildBackorderedItems([
    line("released", "A", "2026-01-01", 10, {
      quantityShipped: 2, quantityCancelled: 1, quantityCleared: 1, reservedOnHand: 3,
    }),
    line("other-order", "A", "2026-01-02", 2, { reservedOnHand: 2 }),
  ], new Map([["A", { sellable: 8, eta: null }]]), { useUnreservedStock: false });

  assert.equal(rows[0].totalBackordered, 3);
  assert.deepEqual(rows[0].customerPos.map(({ orderId, quantity }) => [orderId, quantity]), [["released", 3]]);
});

test("backorder order rows retain customer, amount, date, and lifecycle details", () => {
  const rows = buildBackorderedItems([
    line("detail", "A", "2026-03-04", 5, {
      customerName: "Customer A",
      lifecycleStatus: "partial_closed",
      orderAmount: 725.5,
    }),
  ], new Map([["A", { sellable: 2, eta: null }]]));

  assert.deepEqual(rows[0].customerPos[0], {
    customerName: "Customer A",
    customerPo: "PO-detail",
    lifecycleStatus: "partial_closed",
    orderAmount: 725.5,
    orderDate: "2026-03-04",
    orderId: "detail",
    quantity: 3,
    salesOrderNumber: "SO-detail",
  });
});
