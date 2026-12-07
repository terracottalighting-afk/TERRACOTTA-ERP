import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isRelatedProductPart } from "./src/lib/product-related-products.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("product profile keeps the conditional parent field and edits related products in Channel Data", () => {
  const classificationFields = read("src/components/products/product-classification-fields.tsx");
  const relationshipFields = read("src/components/products/product-relationship-fields.tsx");
  const channelDataForm = read("src/components/products/product-channel-data-form.tsx");
  const editForms = read("src/components/products/product-edit-forms.tsx");

  assert.match(classificationFields, /selectedSubcategory\?\.name\.trim\(\)\.toLowerCase\(\) === "part"/);
  assert.match(classificationFields, /showParentProduct=\{isPartSubcategory\}/);
  assert.match(classificationFields, /showRelatedProducts=\{false\}/);
  assert.match(relationshipFields, /\{showParentProduct \? \(/);
  assert.match(relationshipFields, /name="parent_product_id"/);
  assert.match(channelDataForm, /group\.key === "catalog"/);
  assert.match(channelDataForm, /initialRelatedProductIds=\{product\.relatedProductIds\}/);
  assert.match(channelDataForm, /showParentProduct=\{false\}/);
  assert.doesNotMatch(channelDataForm, /Compatible Items/);
  assert.doesNotMatch(editForms, /label: "Related Products"/);
  assert.match(channelDataForm, /Save and Continue to Vendors/);
});

test("product relationship persistence validates part parents and stores directional recommendations", () => {
  const router = read("src/app/erp-router.tsx");
  const migration = read("supabase/migrations/202611140002_product_related_products.sql");

  assert.match(router, /Parent Product is available only for the Part subcategory/);
  assert.match(router, /\.from\("product_part"\)\.insert/);
  assert.match(router, /\.from\("product_related_product"\)/);
  assert.match(router, /section === "catalog"/);
  assert.match(router, /replaceProductRelatedProducts\(productId, relatedProductIds\)/);
  assert.match(migration, /primary key \(product_id, related_product_id\)/);
  assert.match(migration, /check \(product_id <> related_product_id\)/);
  assert.match(migration, /to service_role/);
});

test("Related Products excludes legacy PT SKUs and parts identified by subcategory", () => {
  for (const sku of ["PT CHAIN-24723", "PT CHAIN-49640", "PT DECOR-42501", "PT DECOR-66585"]) {
    assert.equal(isRelatedProductPart({ sku, product_subcategory: null }), true, sku);
  }
  assert.equal(isRelatedProductPart({ sku: " pt\tCHAIN-12345" }), true);
  assert.equal(isRelatedProductPart({ sku: "A001", product_subcategory: { name: " Part " } }), true);
  assert.equal(isRelatedProductPart({ sku: "A002", product_subcategory: [{ name: "Fixture Part" }] }), true);
  assert.equal(isRelatedProductPart({ sku: "A003", product_subcategory: { subcategory_code: " fixture-part " } }), true);
  assert.equal(isRelatedProductPart({ sku: "H21123-16BR", product_subcategory: { name: "Pendant" } }), false);
  assert.equal(isRelatedProductPart({ sku: "PTLIGHT-1" }), false);
});
