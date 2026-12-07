import assert from "node:assert/strict";
import test from "node:test";
import { formatVendorPrice, vendorCurrencyLabel, vendorPriceCurrency } from "./src/lib/vendor-price-currency.ts";
import { vendorPaymentTermsCurrency, vendorPaymentTermsLabel } from "./src/lib/vendor-payment-terms.ts";

test("vendor prices keep their saved currency and decimal precision", () => {
  assert.equal(vendorPriceCurrency("USD"), "USD");
  assert.equal(vendorPriceCurrency("CNY"), "CNY");
  assert.equal(vendorPriceCurrency("EUR"), null);
  assert.match(formatVendorPrice(130.1234, "CNY"), /CNY\s*130\.1234/);
  assert.match(formatVendorPrice(130, "USD"), /USD\s*130\.00/);
});

test("currency labels use the saved code", () => {
  assert.equal(vendorCurrencyLabel("CNY"), "Chinese Yuan (CNY)");
  assert.equal(vendorCurrencyLabel("USD"), "US Dollar (USD)");
  assert.equal(vendorCurrencyLabel("EUR"), "Euro (EUR)");
  assert.equal(vendorCurrencyLabel(null), "Not set");
});

test("bare currency codes are not displayed as payment terms", () => {
  assert.equal(vendorPaymentTermsCurrency(" usd "), "USD");
  assert.equal(vendorPaymentTermsLabel("usd"), "Not set");
  assert.equal(vendorPaymentTermsLabel("EUR"), "Not set");
  assert.equal(vendorPaymentTermsLabel(null), "Not set");
  assert.equal(vendorPaymentTermsLabel("  "), "Not set");
  assert.equal(vendorPaymentTermsLabel("Due on Receipt"), "Due on Receipt");
  assert.equal(vendorPaymentTermsLabel("COD"), "COD");
  assert.equal(vendorPaymentTermsLabel("Net 30, payable in USD"), "Net 30, payable in USD");
});
