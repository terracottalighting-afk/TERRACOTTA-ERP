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
  assert.match(page, />\s*Ready to Ship\s*<\/Link>/);
  assert.match(page, />\s*Backorders\s*<\/Link>/);
  assert.match(page, />\s*Shipped Orders\s*<\/Link>/);
});
