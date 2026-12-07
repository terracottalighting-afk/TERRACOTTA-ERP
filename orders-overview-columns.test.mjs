import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("src/components/orders/orders-overview.tsx", import.meta.url), "utf8");
const controls = readFileSync(new URL("src/components/orders/orders-overview-controls.tsx", import.meta.url), "utf8");

test("orders show shipped quantity plus separate shipping and lifecycle statuses", () => {
  assert.match(source, /\{quoteMode \? <th>Source<\/th> : null\}/);
  assert.match(source, /\{quoteMode \? <th>Type<\/th> : null\}/);
  assert.match(source, /\{!orderCustomer \? <th>Customer<\/th> : null\}\s*<th>Amount<\/th>\s*<th>/);
  assert.match(source, /<th>\{quoteMode \? "Items" : "Ordered"\}<\/th>\s*\{!quoteMode \? <th>Shipped<\/th> : null\}/);
  assert.doesNotMatch(source, /<th>Backorders<\/th>/);
  assert.doesNotMatch(source, /<th>Total<\/th>/);
  assert.match(source, /\{!quoteMode \? <th scope="col">Shipping Status [\s\S]*?Fulfillment progress<\/small><\/th> : null\}\s*<th scope="col">Lifecycle Status [\s\S]*?Order workflow stage/);
  assert.match(source, /const shipped = lines\.reduce\(\(sum, line\) => sum \+ Number\(line\.quantity_shipped \?\? 0\), 0\)/);
  assert.match(source, /\{!quoteMode \? <td>\{numberFormatter\.format\(orderShipping\.get\(order\.id\)\?\.shipped \?\? 0\)\}<\/td> : null\}/);
  assert.match(source, /const tableColumnCount = \(quoteMode \? 8 : 9\) \+ \(!orderCustomer \? 1 : 0\)/);
  assert.match(source, /<td colSpan=\{tableColumnCount\}>/);
  assert.match(source, /code: "fully_shipped", label: "Fully Shipped"/);
  assert.match(source, /code: "partial_backordered", label: "Partial \/ Backordered"/);
  assert.match(source, /code: "ready_to_ship", label: "Ready to Ship"/);
  assert.match(source, /const datePeriodStart = orderDateFrom \|\| listedOrderDates\[0\] \|\| ""/);
  assert.match(source, /const datePeriodEnd = orderDateTo \|\| listedOrderDates\.at\(-1\) \|\| ""/);
  assert.match(source, /\| Date period: <strong>\{datePeriodLabel\}<\/strong>/);
});

test("quote lists use quote terminology and omit shipping-only columns", () => {
  assert.match(source, /<th>\{quoteMode \? "Quote Number" : "Sales Order"\}<\/th>/);
  assert.match(source, /\{quoteMode \? "Quote Date" : "Order Date"\}/);
  assert.match(source, /<th>\{quoteMode \? "Items" : "Ordered"\}<\/th>/);
  assert.match(source, /\{!quoteMode \? \([\s\S]*<th>[\s\S]*Ready to Ship[\s\S]*<\/th>[\s\S]*\) : null\}/);
  assert.match(source, /\{!quoteMode \? <th scope="col">Shipping Status [\s\S]*?<\/th> : null\}/);
  assert.match(source, /\{!quoteMode \? <td>\{numberFormatter\.format\(orderShipping\.get\(order\.id\)\?\.readyToShip/);
});

test("advanced order search filters by the independently calculated shipping status", () => {
  assert.match(controls, /Shipping Status<select name="order_shipping_status"/);
  assert.match(controls, /All Shipping Statuses/);
  assert.match(source, /shippingStatusCode\(shipping, shippingInProgressOrderIds\.has\(order\.id\)\) === selectedShippingStatus/);
  assert.match(source, /order_shipping_status=\$\{encodeURIComponent\(selectedShippingStatus\)\}/);
});

test("territory and sales rep filters preload active settings and accept multiple checkbox selections", () => {
  assert.match(controls, /function CheckboxMultiSelect/);
  assert.match(controls, /allLabel="All Territories"[\s\S]*name="order_territory"[\s\S]*options=\{territoryOptions\}/);
  assert.match(controls, /allLabel="All Sales Reps"[\s\S]*name="order_rep"[\s\S]*options=\{salesRepOptions\}/);
  assert.match(source, /Promise\.all\(\[loadTerritoryOptions\(\), loadSalesRepOptions\(\)\]\)/);
  assert.match(source, /selectedTerritoryIdSet\.size === 0 \|\| selectedTerritoryIdSet\.has/);
  assert.match(source, /selectedSalesRepIdSet\.size === 0 \|\| selectedSalesRepIdSet\.has/);
});

test("sales reps are grouped by agency before sorting by rep name", () => {
  assert.match(source, /left\.agency_name\.localeCompare\(right\.agency_name\) \|\| left\.name\.localeCompare\(right\.name\)/);
  assert.match(source, /group: rep\.agency_name, id: rep\.id, name: rep\.name/);
  assert.match(controls, /orders-filter-option-group/);
  assert.match(controls, /option\.group !== options\[index - 1\]\?\.group/);
});
