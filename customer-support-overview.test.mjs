import assert from "node:assert/strict";
import test from "node:test";
import { summarizeCustomerSupport } from "./src/lib/customer-support-overview.ts";

const source = {
  cases: [
    { id: "r1", customerId: "c1", customerName: "Alpha", requestDate: "2026-01-10", status: "closed" },
    { id: "r2", customerId: "c1", customerName: "Alpha", requestDate: "2026-02-10", status: "pending_review" },
    { id: "r3", customerId: "c2", customerName: "Beta", requestDate: "2026-03-10", status: "authorized" },
  ],
  items: [
    { id: "l1", rgaId: "r1", productId: "p1", sku: "SKU-1", name: "One", brandId: "b1", quantity: 2, unitPrice: 100, discountPercent: 10, currency: "USD" },
    { id: "l2", rgaId: "r1", productId: "p2", sku: "SKU-2", name: "Two", brandId: "b2", quantity: 1, unitPrice: 50, discountPercent: 0, currency: "USD" },
    { id: "l3", rgaId: "r2", productId: "p1", sku: "SKU-1", name: "One", brandId: "b1", quantity: 1, unitPrice: 100, discountPercent: 0, currency: "USD" },
    { id: "l4", rgaId: "r3", productId: "p2", sku: "SKU-2", name: "Two", brandId: "b2", quantity: 1, unitPrice: 50, discountPercent: 0, currency: "USD" },
  ],
  memos: [{ id: "m1", rgaId: "r1", brandId: "b1", amount: 200, currency: "USD" }],
  memoLines: [{ memoId: "m1", rgaLineId: "l1", productId: "p1", amount: 180 }],
  replacements: [{ rgaId: "r3", productId: "p2", pieces: 1 }],
};

test("support overview counts each RGA once per SKU and customer and keeps full memo extras at customer level", () => {
  const report = summarizeCustomerSupport(source, "2026-01-01", "2026-12-31");
  assert.equal(report.metrics.rgas, 3);
  assert.equal(report.metrics.resolved, 1);
  assert.equal(report.metrics.open, 2);
  assert.deepEqual(report.metrics.rgaValue, [{ currency: "USD", amount: 380 }]);
  assert.deepEqual(report.metrics.creditAmount, [{ currency: "USD", amount: 200 }]);
  assert.equal(report.metrics.replacementPieces, 1);
  assert.equal(report.products[0].name, "SKU-1");
  assert.equal(report.products[0].metrics.rgas, 2);
  assert.deepEqual(report.products[0].metrics.creditAmount, [{ currency: "USD", amount: 180 }]);
  assert.equal(report.customers[0].metrics.rgas, 2);
});

test("brand and period filters apply to SKU and customer cohorts", () => {
  const report = summarizeCustomerSupport(source, "2026-02-01", "2026-12-31", "b1");
  assert.equal(report.metrics.rgas, 1);
  assert.equal(report.products.length, 1);
  assert.equal(report.products[0].name, "SKU-1");
  assert.equal(report.customers[0].name, "Alpha");
  assert.equal(report.metrics.creditMemos, 0);
});
