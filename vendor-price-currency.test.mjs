import assert from "node:assert/strict";
import test from "node:test";
import { formatVendorPrice, vendorPriceCurrency } from "./src/lib/vendor-price-currency.ts";

test("vendor prices keep their saved currency and decimal precision", () => {
  assert.equal(vendorPriceCurrency("USD"), "USD");
  assert.equal(vendorPriceCurrency("CNY"), "CNY");
  assert.equal(vendorPriceCurrency("EUR"), null);
  assert.match(formatVendorPrice(130.1234, "CNY"), /CNY\s*130\.1234/);
  assert.match(formatVendorPrice(130, "USD"), /USD\s*130\.00/);
});
