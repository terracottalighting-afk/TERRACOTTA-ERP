import assert from "node:assert/strict";
import test from "node:test";
import { buildPurchasingProductRows, filterPurchasingProductRows } from "./src/lib/purchasing-products.ts";

test("products aggregate across orders, excluding unfinished and cancelled purchases", () => {
  const orders = [
    { id: "one", status: "in_production", currency: "USD", vendor_po_number: "PO-1", vendor_name_snapshot: "Vendor A", po_date: "2026-10-01" },
    { id: "two", status: "closed", currency: "USD", vendor_po_number: "PO-2", vendor_name_snapshot: "Vendor B", po_date: "2026-10-02" },
    { id: "three", status: "draft", currency: "USD", vendor_po_number: "PO-3", vendor_name_snapshot: "Vendor C", po_date: "2026-10-03" },
    { id: "four", status: "cancelled", currency: "USD", vendor_po_number: "PO-4", vendor_name_snapshot: "Vendor D", po_date: "2026-10-04" },
  ];
  const line = (vendor_purchase_order_id, product_id, quantity_ordered, line_total, production_status = "in_production", line_status = "open") => ({ vendor_purchase_order_id, product_id, product_sku_snapshot: product_id, product_name_snapshot: product_id, quantity_ordered, line_total, line_status, production_status });
  const rows = buildPurchasingProductRows(orders, [line("one", "A", 2, 20), line("one", "A", 1, 10), line("two", "A", 4, 40), line("one", "B", 5, 100), line("three", "B", 99, 999), line("four", "B", 99, 999), line("two", "B", 1, 10, "cancelled"), line("two", "B", 1, 10, "in_production", "cancelled")], "quantity");
  assert.deepEqual(rows.map(({ sku, quantity, amount, orderCount }) => [sku, quantity, amount, orderCount]), [["A", 7, 70, 2], ["B", 5, 100, 1]]);
  assert.deepEqual(rows[0].orders.map(({ number, quantity, amount }) => [number, quantity, amount]), [["PO-2", 4, 40], ["PO-1", 3, 30]]);
  assert.deepEqual(buildPurchasingProductRows(orders, [line("one", "A", 2, 20), line("one", "B", 5, 100)], "amount").map((row) => row.sku), ["B", "A"]);
});

test("amounts in different currencies never combine", () => {
  const orders = [{ id: "usd", status: "confirmed", currency: "USD", vendor_po_number: "USD-1", vendor_name_snapshot: "Vendor A", po_date: "2026-10-01" }, { id: "cny", status: "confirmed", currency: "CNY", vendor_po_number: "CNY-1", vendor_name_snapshot: "Vendor B", po_date: "2026-10-02" }];
  const lines = orders.map((order) => ({ vendor_purchase_order_id: order.id, product_id: "A", product_sku_snapshot: "A", product_name_snapshot: "Lamp", quantity_ordered: 2, line_total: 20, line_status: "open", production_status: null }));
  assert.deepEqual(buildPurchasingProductRows(orders, lines, "amount").map((row) => [row.currency, row.quantity, row.amount]), [["CNY", 2, 20], ["USD", 2, 20]]);
});

test("search matches every SKU or product name in the current report", () => {
  const rows = [
    { sku: "H24107L-13", name: "Flavia Chandelier" },
    { sku: "KCH9900-8", name: "Kanova Chandelier" },
    { sku: "PT-100", name: "Pendant" },
  ];
  assert.deepEqual(filterPurchasingProductRows(rows, " chandelier ").map((row) => row.sku), ["H24107L-13", "KCH9900-8"]);
  assert.deepEqual(filterPurchasingProductRows(rows, "kch9900").map((row) => row.sku), ["KCH9900-8"]);
  assert.deepEqual(filterPurchasingProductRows(rows, "missing"), []);
  assert.equal(filterPurchasingProductRows(rows, "  "), rows);
});
