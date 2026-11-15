import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(
  new URL("src/components/shipping/shipment-result-page.tsx", import.meta.url),
  "utf8",
);

test("shipment result header links the customer and contains packing-list download", () => {
  assert.match(page, /href=\{`\/\?customer=\$\{order\.customer_account_id\}`\}/);
  assert.match(
    page,
    /\| Customer PO\{" "\}[\s\S]*?\{packingList\.customer_po_number_snapshot\}\{" "\}[\s\S]*?Download Packing List/,
  );
  assert.doesNotMatch(page, /shipment-result-header-actions/);
  assert.match(page, /className="secondary-action"[\s\S]*?Shipping Queue/);
  assert.equal(page.match(/Download Packing List/g)?.length, 1);
});
