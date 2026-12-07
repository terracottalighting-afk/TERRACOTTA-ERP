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

test("each selling price is calculated independently and rounded up at a half dollar", () => {
  assert.deepEqual(calculateProductPrices(489, { imap: 2.2, msrp: 2.4, nonStocking: 1.25 }), {
    imapPrice: 1076,
    msrpPrice: 1174,
    nonStockingPrice: 611,
  });
});

test("selling prices round once, including values just below and exactly at a half dollar", () => {
  assert.deepEqual(calculateProductPrices(100, { imap: 1.0049, msrp: 1.005, nonStocking: 1.0051 }), {
    imapPrice: 100,
    msrpPrice: 101,
    nonStockingPrice: 101,
  });
  assert.equal(calculateProductPrices(0.29, { imap: 50, msrp: 1, nonStocking: 1 }).imapPrice, 15);
  assert.equal(calculateProductPrices(1.01, { imap: 1.4851, msrp: 1, nonStocking: 1 }).imapPrice, 1);
});
