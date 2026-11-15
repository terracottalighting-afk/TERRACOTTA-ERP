import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("src/components/orders/orders-overview.tsx", import.meta.url), "utf8");

test("orders show shipped quantity plus separate shipping and lifecycle statuses", () => {
  assert.match(source, /\{quoteMode \? <th>Source<\/th> : null\}/);
  assert.match(source, /\{quoteMode \? <th>Type<\/th> : null\}/);
  assert.match(source, /<th>Ordered<\/th>\s*\{!quoteMode \? <th>Shipped<\/th> : null\}\s*<th>/);
  assert.match(source, /<th>Shipping Status<\/th>\s*<th>Lifecycle Status<\/th>/);
  assert.match(source, /const shipped = lines\.reduce\(\(sum, line\) => sum \+ Number\(line\.quantity_shipped \?\? 0\), 0\)/);
  assert.match(source, /\{!quoteMode \? <td>\{numberFormatter\.format\(orderShipping\.get\(order\.id\)\?\.shipped \?\? 0\)\}<\/td> : null\}/);
  assert.match(source, /const tableColumnCount = \(quoteMode \? 11 : 10\) \+ \(!orderCustomer \? 1 : 0\)/);
  assert.match(source, /<td colSpan=\{tableColumnCount\}>/);
  assert.match(source, /value: "Fully Shipped"/);
  assert.match(source, /value: "Partial \/ Backordered"/);
  assert.match(source, /value: "Ready to Ship"/);
});
