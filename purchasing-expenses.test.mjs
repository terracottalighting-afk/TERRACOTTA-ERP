import assert from "node:assert/strict";
import test from "node:test";
import { buildPurchasingExpenseRows, defaultPurchasingExpenseRange, purchasingExpenseTotals, validReportDate } from "./src/lib/purchasing-expenses.ts";

test("report dates default to the past twelve months and validate calendar dates", () => {
  assert.deepEqual(defaultPurchasingExpenseRange(new Date("2026-10-16T12:00:00Z")), { from: "2025-10-16", to: "2026-10-16" });
  assert.deepEqual(defaultPurchasingExpenseRange(new Date("2026-10-17T01:00:00Z")), { from: "2025-10-16", to: "2026-10-16" });
  assert.equal(validReportDate("2026-02-28"), true);
  assert.equal(validReportDate("2026-02-30"), false);
});

test("each invoiced container appears once with all invoice categories and totals", () => {
  const containers = [
    { id: "a", container_number: "A", loaded_date: "2026-10-10", warehouse_delivery_date: "2026-10-15" },
    { id: "b", container_number: "B", loaded_date: "2026-10-11", warehouse_delivery_date: null },
    { id: "c", container_number: "C", loaded_date: "2026-10-12", warehouse_delivery_date: null },
  ];
  const rows = buildPurchasingExpenseRows(containers,
    [{ id: "v1", import_container_id: "a" }, { id: "v2", import_container_id: "a" }],
    [{ container_vendor_invoice_id: "v1", quantity: 2, unit_price: 10 }, { container_vendor_invoice_id: "v2", quantity: 1, unit_price: 5 }],
    [{ import_container_id: "a", service_type: "tariff_broker", total_amount: 3 }, { import_container_id: "a", service_type: "shipping_agency", total_amount: 4 }, { import_container_id: "b", service_type: "container_trucking", total_amount: 7 }]);
  assert.deepEqual(rows.map((row) => [row.container_number, row.totalAmount]), [["A", 32], ["B", 7]]);
  assert.deepEqual(purchasingExpenseTotals(rows), { count: 2, vendorAmount: 25, customsAmount: 3, freightAmount: 4, truckingAmount: 7, totalAmount: 39 });
});
