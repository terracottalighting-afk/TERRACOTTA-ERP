import assert from "node:assert/strict";
import test from "node:test";
import { productSalesTotals } from "./src/lib/product-sales.ts";

test("sales totals count shipped and still-open pieces, not cancelled or cleared pieces", () => {
  assert.deepEqual(productSalesTotals([
    { quantity_ordered: 10, quantity_shipped: 4, quantity_cancelled: 2, quantity_cleared: 1 },
    { quantity_ordered: 5, quantity_shipped: 5, quantity_cancelled: 0, quantity_cleared: 0 },
  ]), { shipped: 9, unshipped: 3 });
});
