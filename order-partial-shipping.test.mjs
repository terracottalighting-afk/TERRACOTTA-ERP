import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { missingShipmentConfirmationDetails, summarizeShippingPolicy } from "./src/lib/order-shipping-policy.ts";
import { canCreateShipmentForOrderStatus } from "./src/lib/order-lifecycle.ts";

test("pending shipment confirmation requires carrier and tracking together, with freight type optional", () => {
  assert.deepEqual(missingShipmentConfirmationDetails({ carrier: null, master_tracking_number: " " }), ["Carrier", "Master Tracking No."]);
  assert.deepEqual(missingShipmentConfirmationDetails({ carrier: "Carrier", master_tracking_number: null }), ["Master Tracking No."]);
  assert.deepEqual(missingShipmentConfirmationDetails({ carrier: "Carrier", master_tracking_number: "Tracking", shipping_type: null }), []);
});

const entryForm = fs.readFileSync(
  new URL("./src/components/orders/order-entry-form.tsx", import.meta.url),
  "utf8",
);
const editPage = fs.readFileSync(
  new URL("./src/components/orders/edit-order-page.tsx", import.meta.url),
  "utf8",
);
const router = fs.readFileSync(
  new URL("./src/app/erp-router.tsx", import.meta.url),
  "utf8",
);
const migration = fs.readFileSync(
  new URL(
    "./supabase/migrations/202611150006_sales_order_partial_shipping.sql",
    import.meta.url,
  ),
  "utf8",
);

const lines = [
  {
    id: "line-a",
    productId: "a",
    quantityOrdered: 3,
    quantityShipped: 0,
  },
  {
    id: "line-b",
    productId: "b",
    quantityOrdered: 2,
    quantityShipped: 0,
  },
];

test("partial-shipping orders may ship available items while another item is backordered", () => {
  const summary = summarizeShippingPolicy(
    lines,
    new Map([
      ["a", 3],
      ["b", 0],
    ]),
    true,
  );

  assert.equal(summary.canShip, true);
  assert.equal(summary.readyQuantity, 3);
  assert.equal(summary.backorderedQuantity, 2);
});

test("shipping remains available through invoicing lifecycle states", () => {
  assert.equal(canCreateShipmentForOrderStatus("open"), true);
  assert.equal(canCreateShipmentForOrderStatus("partially_shipped"), true);
  assert.equal(canCreateShipmentForOrderStatus("pending_invoicing"), true);
  assert.equal(canCreateShipmentForOrderStatus("partial_closed"), true);
  assert.equal(canCreateShipmentForOrderStatus("closed"), false);
  assert.equal(canCreateShipmentForOrderStatus("cancelled"), false);
});

test("complete-shipment orders stay blocked until every remaining item is available", () => {
  const blocked = summarizeShippingPolicy(
    lines,
    new Map([
      ["a", 3],
      ["b", 1],
    ]),
    false,
  );
  assert.equal(blocked.canShip, false);
  assert.equal(blocked.readyQuantity, 0);

  const ready = summarizeShippingPolicy(
    lines,
    new Map([
      ["a", 3],
      ["b", 2],
    ]),
    false,
  );
  assert.equal(ready.canShip, true);
  assert.equal(ready.readyQuantity, 5);
});

test("duplicate SKU lines share the same available inventory", () => {
  const summary = summarizeShippingPolicy(
    [
      { id: "first", productId: "same", quantityOrdered: 2, quantityShipped: 0 },
      { id: "second", productId: "same", quantityOrdered: 2, quantityShipped: 0 },
    ],
    new Map([["same", 3]]),
    true,
  );
  assert.equal(summary.readyQuantity, 3);
  assert.equal(summary.backorderedQuantity, 1);
});

test("order entry defaults Partial Shipping to Yes and editing preserves the setting", () => {
  assert.match(entryForm, /useState\(true\)/);
  assert.match(entryForm, /name="allow_partial_shipping"/);
  assert.match(entryForm, /<option value="yes">Yes<\/option>/);
  assert.match(entryForm, /<option value="no">No<\/option>/);
  assert.match(editPage, /order\.allow_partial_shipping \? "yes" : "no"/);
  assert.match(migration, /allow_partial_shipping boolean not null default true/);
});

test("shipment creation and confirmation reject partial quantities when disabled", () => {
  assert.match(router, /if \(!order\.allow_partial_shipping\)/);
  assert.match(
    router,
    /Select every remaining order item and its full remaining quantity/,
  );
  assert.match(
    readConfirmationMigration(),
    /where not o\.allow_partial_shipping[\s\S]*?this order requires a full shipment/,
  );
});

function readConfirmationMigration() {
  return fs.readFileSync(new URL("./supabase/migrations/202612020004_atomic_shipment_confirmation.sql", import.meta.url), "utf8");
}
