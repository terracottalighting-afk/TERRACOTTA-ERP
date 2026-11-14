import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("part workflows use Fixture Part Product Types instead of Part Roles", () => {
  const router = read("src/app/erp-router.tsx");
  const settings = read("src/components/admin/product-settings-manager.tsx");
  const partForm = read("src/components/products/product-edit-forms.tsx");
  const partsTable = read("src/components/products/product-detail-parts-table.tsx");
  const orderForm = read("src/components/orders/order-entry-form.tsx");
  const migration = read("supabase/migrations/202611140001_replace_part_roles_with_product_types.sql");

  assert.doesNotMatch(settings, /Part Roles|part_role/);
  assert.match(partForm, /name="new_part_product_type_id"/);
  assert.match(partForm, /name="new_part_product_name"[\s\S]*?required/);
  assert.match(partForm, /name\.ilike\.Part/);
  assert.match(partForm, /<legend>Previously Added Parts<\/legend>/);
  assert.match(partForm, /product\.parts\.map\(\(part\)/);
  assert.match(partForm, /part\.product_type_name/);
  assert.match(partForm, /part\.sellable_quantity/);
  assert.match(partForm, /<legend>Create a Part<\/legend>/);
  assert.match(partForm, /inputName="existing_part_product_ids"/);
  assert.match(partForm, /part_action=associate|activeAction === "associate"/);
  assert.doesNotMatch(partForm, /name="new_part_role"|name="part_role"/);
  assert.match(partsTable, />\s*Create a Part\s*</);
  assert.match(partsTable, /part_action=associate/);
  assert.match(partsTable, />\s*Add Part\s*</);
  assert.match(router, /product_type_id: newPartProductType!\.id/);
  assert.match(router, /product_subcategory_id: activePartSubcategory\.id/);
  assert.match(router, /\["fixture part", "part", "parts"\]/);
  assert.match(router, /edit-product-parts&product=\$\{productId\}&part_action=add&setup=product&notice=/);
  assert.match(router, /partSaveAction === "associate"/);
  assert.match(router, /existing_part_product_ids/);
  assert.match(router, /\.from\("product_subcategory"\)[\s\S]*?\.in\("id", selectedSubcategoryIds\)/);
  assert.doesNotMatch(router, /\.from\("product"\)\s*\.select\("id, name, product_subcategory:product_subcategory_id/);
  assert.doesNotMatch(router, /part_role: optionalText|part_role: newPartRole/);
  assert.match(orderForm, /productTypeName/);
  assert.match(migration, /having count\(distinct product_type_id\) = 1/i);
  assert.match(migration, /on public\.product_part\(parent_product_id, component_product_id\)/i);
});
