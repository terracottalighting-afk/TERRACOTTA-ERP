import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("src/components/shipping/shipping-dashboard-page.tsx", import.meta.url), "utf8");
const router = readFileSync(new URL("src/app/erp-router.tsx", import.meta.url), "utf8");

test("shipping uses one outer dashboard heading and box tabs", () => {
  assert.match(router, /shipping: "Shipment Dashboard"/);
  assert.match(router, /activeModule === "shipping" \? " erp-workspace--shipping"/);
  assert.doesNotMatch(page, /<h2>Shipping Dashboard<\/h2>/);
  assert.doesNotMatch(page, /Warehouse Shipping/);
  assert.match(page, /className="shipping-dashboard-box-tabs"/);
  assert.match(page, /<span>Ready to Ship<\/span>\s*<strong>\{numberFormatter\.format\(queueRows\.length\)\}<\/strong>/);
  assert.match(page, /<span>Backorders<\/span>\s*<strong>\{numberFormatter\.format\(backorderRows\.length\)\}<\/strong>/);
  assert.match(page, /<span>Shipped Orders<\/span>\s*<strong>\{numberFormatter\.format\(\(shippedOrders \?\? \[\]\)\.length\)\}<\/strong>/);
  assert.match(page, /<h2 className="shipping-list-title">\{activeTabLabel\}<\/h2>/);
  assert.match(page, /\.from\("packing_list"\)[\s\S]*\.select\("sales_order_id, ship_date"\)/);
  assert.match(page, /<th>Shipped Date<\/th>/);
  assert.match(page, /dateLabel\(shippedDateByOrderId\.get\(order\.id\)\)/);
  assert.doesNotMatch(page, /<th>Order Date<\/th>/);
  assert.match(page, /const queueGroups = groupReadyShippingOrders\(queueRows\)/);
  assert.match(page, /queueGroups\.map\(\(group\) =>/);
  assert.match(page, /className="shipping-customer-group-row"/);
});
