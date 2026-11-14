import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("product profile keeps the conditional parent field and moves related products to their own step", () => {
  const classificationFields = read("src/components/products/product-classification-fields.tsx");
  const relationshipFields = read("src/components/products/product-relationship-fields.tsx");
  const editForms = read("src/components/products/product-edit-forms.tsx");
  const relatedProductsForm = read("src/components/products/product-related-products-form.tsx");

  assert.match(classificationFields, /selectedSubcategory\?\.name\.trim\(\)\.toLowerCase\(\) === "part"/);
  assert.match(classificationFields, /showParentProduct=\{isPartSubcategory\}/);
  assert.match(classificationFields, /showRelatedProducts=\{false\}/);
  assert.match(relationshipFields, /\{showParentProduct \? \(/);
  assert.match(relationshipFields, /name="parent_product_id"/);
  assert.match(relatedProductsForm, /<ProductSetupGuide currentStep="related"/);
  assert.match(relatedProductsForm, /initialRelatedProductIds=\{product\.relatedProductIds\}/);
  assert.match(relatedProductsForm, /showParentProduct=\{false\}/);
  const channelStep = editForms.indexOf('label: "Channel Data"');
  const relatedStep = editForms.indexOf('label: "Related Products"', channelStep);
  const vendorsStep = editForms.indexOf('label: "Vendors"', relatedStep);
  assert.ok(channelStep >= 0 && channelStep < relatedStep);
  assert.ok(relatedStep < vendorsStep);
});

test("product relationship persistence validates part parents and stores directional recommendations", () => {
  const router = read("src/app/erp-router.tsx");
  const migration = read("supabase/migrations/202611140002_product_related_products.sql");

  assert.match(router, /Parent Product is available only for the Part subcategory/);
  assert.match(router, /\.from\("product_part"\)\.insert/);
  assert.match(router, /\.from\("product_related_product"\)/);
  assert.match(router, /edit-product-related-products/);
  assert.match(router, /updateProductRelatedProductsAction/);
  assert.match(migration, /primary key \(product_id, related_product_id\)/);
  assert.match(migration, /check \(product_id <> related_product_id\)/);
  assert.match(migration, /to service_role/);
});
