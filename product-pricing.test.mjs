import assert from "node:assert/strict";
import test from "node:test";
import { calculateProductPrices, parseMultiplier, parsePrice } from "./src/lib/product-pricing.ts";

test("base price and multipliers reject invalid or over-precision values", () => {
  assert.equal(parsePrice("100.25"), 100.25);
  assert.equal(parsePrice(""), null);
  assert.equal(parsePrice("1.234"), null);
  assert.equal(parseMultiplier("1.5000"), 1.5);
  assert.equal(parseMultiplier("0"), null);
  assert.equal(parseMultiplier("2.12345"), null);
});

test("derived prices round to cents", () => {
  assert.deepEqual(calculateProductPrices(99.99, { imap: 1.2, msrp: 2, nonStocking: 1.5 }), {
    imapPrice: 119.99,
    msrpPrice: 199.98,
    nonStockingPrice: 149.99,
  });
});
