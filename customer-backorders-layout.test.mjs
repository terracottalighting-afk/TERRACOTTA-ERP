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
  assert.match(router, /<span>Open Invoices<\/span>/);
  assert.match(router, /tab=open-invoices/);
  assert.match(router, /Number\(invoice\.balance_due \?\? 0\) > 0/);
  assert.match(router, /left\.invoice_date\.localeCompare\(right\.invoice_date\)/);
  assert.match(router, /selectedCustomerTab === "open-invoices"/);
  assert.match(router, /className=\{\s*isPastDue[\s\S]*open-invoice-row--overdue/);
  assert.match(router, /<h3>Open Invoices<\/h3>/);
});

test("customer dashboard metrics show the 12-month summary, last order date, and pending invoicing", () => {
  assert.match(router, /<span>Orders in the Last 12 Months<\/span>/);
  assert.match(router, /dashboard\.ordersLast12MonthsCount/);
  assert.match(router, /dashboard\.ordersLast12MonthsTotal/);
  assert.match(router, /labelText="Last Order Date"/);
  assert.match(router, /dateLabel\(dashboard\.lastOrderDate\)/);
  assert.match(router, /<span>Pending for Invoicing<\/span>/);
  assert.doesNotMatch(router, /Order Total of Last 30 Days/);
  assert.doesNotMatch(router, /Un-invoiced Packing Lists/);
});

test("customer dashboard freight term metric shows the resolved level, FFA, and rate", () => {
  assert.match(router, /const \[accountFreightLevel,[^\]]*\] = await Promise\.all\(\[\s*resolveFreightLevelForCustomer\(customerId, customer\.account_type_id\)/);
  assert.match(router, /freightTermSummary: \{/);
  assert.match(router, /<span>Freight Terms<\/span>/);
  assert.match(router, /<dt>Level<\/dt>/);
  assert.match(router, /<dt>FFA<\/dt>/);
  assert.match(router, /<dt>Freight Rate<\/dt>/);
  assert.match(router, /dashboard\.freightTermSummary\.level/);
  assert.match(router, /dashboard\.freightTermSummary\.ffa/);
  assert.match(router, /dashboard\.freightTermSummary\.freightRate/);
});

test("customer dashboard open RGA metric counts non-closed RGAs and opens the RGA list", () => {
  assert.match(router, /dashboard\?\.rgas\.filter\(\(rga\) => rga\.status !== "closed"\)\.length/);
  assert.match(router, /<span>Open RGA<\/span>/);
  assert.match(router, /numberFormatter\.format\(openRgaCount\)/);
  assert.match(router, /href=\{customerTabHref\("rga"\)\}\s*>\s*<span>Open RGA<\/span>/);
});
