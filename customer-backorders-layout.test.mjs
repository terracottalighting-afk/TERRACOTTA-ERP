import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const router = readFileSync(
  new URL("src/app/erp-router.tsx", import.meta.url),
  "utf8",
);

test("customer dashboard backorder metric opens an expandable order-first list", () => {
  assert.doesNotMatch(router, /Backorders \/ Items/);
  assert.match(router, /<span>Backorders<\/span>/);
  assert.match(router, /tab=backorders/);
  assert.match(router, /dashboard\.backorderedOrderCount/);
  assert.match(router, /selectedCustomerTab === "backorders"/);
  assert.match(router, /className="backorder-order-group"/);
  assert.match(router, /className="backorder-order-summary"/);
  assert.match(router, /<span>Backordered Items<\/span>/);
  assert.match(router, /group\.lines\.map\(\(line\) =>/);
  assert.match(router, /<th>SKU<\/th>/);
  assert.match(router, /<th>Backordered<\/th>/);
});

test("customer dashboard open invoice metric opens an oldest-first list and flags overdue rows", () => {
  assert.doesNotMatch(router, /Overdue \/ Open Invoices/);
  assert.match(router, /<span>Open Invoice<\/span>/);
  assert.match(router, /tab=open-invoices/);
  assert.match(router, /Number\(invoice\.balance_due \?\? 0\) > 0/);
  assert.match(router, /left\.invoice_date\.localeCompare\(right\.invoice_date\)/);
  assert.match(router, /selectedCustomerTab === "open-invoices"/);
  assert.match(router, /className=\{\s*isPastDue[\s\S]*open-invoice-row--overdue/);
  assert.match(router, /<h3>Open Invoices<\/h3>/);
});
