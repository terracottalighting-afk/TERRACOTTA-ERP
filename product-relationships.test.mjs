import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("product creation exposes conditional parent and multi-related product fields", () => {
  const classificationFields = read("src/components/products/product-classification-fields.tsx");
  const relationshipFields = read("src/components/products/product-relationship-fields.tsx");

  assert.match(classificationFields, /selectedSubcategory\?\.name\.trim\(\)\.toLowerCase\(\) === "part"/);
  assert.match(classificationFields, /showParentProduct=\{isPartSubcategory\}/);
  assert.match(relationshipFields, /\{showParentProduct \? \(/);
  assert.match(relationshipFields, /name="parent_product_id"/);
  assert.match(relationshipFields, /name="related_product_ids"/);
  assert.match(relationshipFields, /new Set/);
});

test("product relationship persistence validates part parents and stores directional recommendations", () => {
  const router = read("src/app/erp-router.tsx");
  const migration = read("supabase/migrations/202611140002_product_related_products.sql");

  assert.match(router, /Parent Product is available only for the Part subcategory/);
  assert.match(router, /\.from\("product_part"\)\.insert/);
  assert.match(router, /\.from\("product_related_product"\)/);
  assert.match(migration, /primary key \(product_id, related_product_id\)/);
  assert.match(migration, /check \(product_id <> related_product_id\)/);
  assert.match(migration, /to service_role/);
});
