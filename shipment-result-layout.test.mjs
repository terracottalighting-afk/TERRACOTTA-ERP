import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(
  new URL("src/components/shipping/shipment-result-page.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(new URL("src/app/globals.css", import.meta.url), "utf8");

test("shipment result header links the customer and contains packing-list download", () => {
  assert.match(page, /href=\{`\/\?customer=\$\{order\.customer_account_id\}`\}/);
  assert.match(
    page,
    /className="shipment-result-context-row"[\s\S]*?\| Customer PO \{packingList\.customer_po_number_snapshot\}[\s\S]*?Download Packing List/,
  );
  assert.match(page, /className="shipment-result-context-actions"/);
  assert.match(page, /className="shipment-result-hero-content"/);
  assert.doesNotMatch(page, /shipment-result-header-actions/);
  assert.match(page, /className="secondary-action"[\s\S]*?Shipping Queue/);
  assert.equal(page.match(/Download Packing List/g)?.length, 1);
});

test("shipment result links to invoicing or the existing invoice", () => {
  assert.match(page, /\.from\("customer_invoice"\)[\s\S]*?\.eq\("packing_list_id", packingList\.id\)[\s\S]*?\.neq\("invoice_status", "void"\)/);
  assert.match(page, /invoice[\s\S]*?`\/\?module=invoice-document&invoice=\$\{invoice\.id\}`[\s\S]*?`\/\?module=invoice-create&packing_list=\$\{packingList\.id\}`/);
  assert.match(page, /\{invoice \? "View Invoice" : "Pending for Invoicing"\}/);
  assert.match(page, /<a[\s\S]*?className="text-action shipment-invoice-action"[\s\S]*?Pending for Invoicing/);
});

test("shipment address and detail content uses compact regular-weight text", () => {
  assert.equal(page.match(/info-panel shipment-result-summary-panel/g)?.length, 2);
  assert.match(styles, /\.shipment-result-summary-panel p \{[\s\S]*?font-size: 14px;[\s\S]*?font-weight: 400;/);
  assert.match(styles, /\.shipment-result-summary-panel p strong,[\s\S]*?font-weight: 400;/);
});

test("shipment result does not reserve space for a posted notice", () => {
  assert.doesNotMatch(page, /form-notice/);
  assert.doesNotMatch(page, /notice\?: string/);
});
