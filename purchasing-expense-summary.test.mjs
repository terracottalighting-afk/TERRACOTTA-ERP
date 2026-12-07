import assert from "node:assert/strict";
import { test } from "node:test";
import { purchasingExpenseRange, summarizePurchasingExpenses } from "./src/lib/purchasing-expense-summary.ts";

const events = [
  { id: "po1", kind: "order", date: "2026-06-10", amount: 1000, currency: "USD", entityId: "v1", entityName: "Vendor A", entityType: "vendor" },
  { id: "po2", kind: "order", date: "2026-06-11", amount: 400, currency: "USD", entityId: "v2", entityName: "Vendor B", entityType: "vendor" },
  { id: "vi1", kind: "vendor", date: "2026-07-02", amount: 800, currency: "USD", entityId: "v1", entityName: "Vendor A", entityType: "vendor" },
  { id: "sea1", kind: "freight", date: "2026-07-05", amount: 100, currency: "USD", entityId: "a1", entityName: "Freight Co", entityType: "agency" },
  { id: "truck1", kind: "freight", date: "2026-07-07", amount: 50, currency: "USD", entityId: "a1", entityName: "Freight Co", entityType: "agency" },
  { id: "broker1", kind: "customs", date: "2026-08-08", amount: 30, currency: "USD", entityId: "a2", entityName: "Broker Co", entityType: "agency" },
  { id: "old", kind: "vendor", date: "2024-01-01", amount: 9999, currency: "USD", entityId: "v1", entityName: "Vendor A", entityType: "vendor" },
];

test("separates PO commitments from paid expenses and groups service agencies", () => {
  const report = summarizePurchasingExpenses(events, "2026-01-01", "2026-12-31");
  assert.equal(report.totals.orders, 2);
  assert.deepEqual(report.totals.orderAmount, [{ currency: "USD", amount: 1400 }]);
  assert.deepEqual(report.totals.vendorPaid, [{ currency: "USD", amount: 800 }]);
  assert.deepEqual(report.totals.freightPaid, [{ currency: "USD", amount: 150 }]);
  assert.deepEqual(report.totals.customsPaid, [{ currency: "USD", amount: 30 }]);
  assert.deepEqual(report.totals.totalPaid, [{ currency: "USD", amount: 980 }]);
  assert.equal(report.vendors.length, 2);
  assert.equal(report.agencies.find((row) => row.id === "a1").metrics.freightPaid[0].amount, 150);
});

test("supports selected periods and rejects an inverted custom range", () => {
  const range = purchasingExpenseRange("24m", undefined, undefined, "2026-10-29");
  assert.deepEqual({ from: range.from, to: range.to }, { from: "2024-10-30", to: "2026-10-29" });
  const invalid = purchasingExpenseRange("custom", "2026-10-29", "2026-01-01", "2026-10-29");
  assert.match(invalid.error, /Start date/);
  const filtered = summarizePurchasingExpenses(events, "2026-08-01", "2026-08-31");
  assert.equal(filtered.totals.orders, 0);
  assert.deepEqual(filtered.totals.totalPaid, [{ currency: "USD", amount: 30 }]);
});

test("retains a zero PO total in its saved currency", () => {
  const report = summarizePurchasingExpenses([
    { id: "po-zero", kind: "order", date: "2026-09-29", amount: 0, currency: "CNY", entityId: "vendor", entityName: "Vendor", entityType: "vendor" },
  ], "2026-09-01", "2026-09-30");
  assert.equal(report.totals.orders, 1);
  assert.deepEqual(report.totals.orderAmount, [{ currency: "CNY", amount: 0 }]);
});
