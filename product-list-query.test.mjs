import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("product list component enrichment uses the Product Type relationship", () => {
  const router = read("src/app/erp-router.tsx");

  assert.match(router, /sellability_status, product_type\(name\)/);
  assert.doesNotMatch(router, /product_type:product_type_id\(name\)/);
});
