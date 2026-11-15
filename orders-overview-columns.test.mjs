import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("src/components/orders/orders-overview.tsx", import.meta.url), "utf8");

test("orders replace Source with shipped piece quantity before Ready to Ship", () => {
  assert.match(source, /\{quoteMode \? <th>Source<\/th> : null\}/);
  assert.match(source, /\{quoteMode \? <th>Type<\/th> : null\}/);
  assert.match(source, /<th>Ordered<\/th>\s*\{!quoteMode \? <th>Shipped<\/th> : null\}\s*<th>/);
  assert.match(source, /\{quoteMode \? <th>Shipping Status<\/th> : null\}/);
  assert.match(source, /const shipped = lines\.reduce\(\(sum, line\) => sum \+ Number\(line\.quantity_shipped \?\? 0\), 0\)/);
  assert.match(source, /\{!quoteMode \? <td>\{numberFormatter\.format\(orderShipping\.get\(order\.id\)\?\.shipped \?\? 0\)\}<\/td> : null\}/);
  assert.match(source, /colSpan=\{\(orderCustomer \? 11 : 12\) - \(quoteMode \? 0 : 2\)\}/);
});
