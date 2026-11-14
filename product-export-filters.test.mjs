import assert from "node:assert/strict";
import test from "node:test";
import { parseProductExportFilters } from "./src/lib/product-export-filters.ts";

test("product exports default to active products without other restrictions", () => {
  assert.deepEqual(parseProductExportFilters(new URLSearchParams()), {
    brandId: undefined, status: "active", sellable: "all", ecommerceOnly: "all",
  });
});

test("product export filters preserve explicit values", () => {
  assert.deepEqual(parseProductExportFilters(new URLSearchParams({
    brand_id: "400854ae-5ac3-48c1-8fa8-1526ace0ccf0",
    status: "discontinued", sellable: "no", ecommerce_only: "yes",
  })), {
    brandId: "400854ae-5ac3-48c1-8fa8-1526ace0ccf0",
    status: "discontinued", sellable: "no", ecommerceOnly: "yes",
  });
});

test("product export filters reject unsupported values", () => {
  assert.throws(() => parseProductExportFilters(new URLSearchParams({ status: "unknown" })));
  assert.throws(() => parseProductExportFilters(new URLSearchParams({ ecommerce_only: "maybe" })));
  assert.throws(() => parseProductExportFilters(new URLSearchParams({ brand_id: "bad" })));
});
