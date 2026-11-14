import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPoPriceVariance, invoicePriceVariances } from "./src/lib/invoice-reconciliation.ts";

test("compares PO and vendor prices at stored currency precision", () => {
  assert.equal(hasPoPriceVariance(1389, 1389), false);
  assert.equal(hasPoPriceVariance(19.1, 19.10), false);
  assert.equal(hasPoPriceVariance(19.1, 19.11), true);
});

test("reports only mismatched product lines", () => {
  assert.deepEqual(invoicePriceVariances([
    { sku: "A", poPrice: 20, vendorPrice: 20 },
    { sku: "B", poPrice: 20, vendorPrice: 21 },
  ]), [{ sku: "B", poPrice: 20, vendorPrice: 21 }]);
});
