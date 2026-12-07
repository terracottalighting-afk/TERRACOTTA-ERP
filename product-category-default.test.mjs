import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { productTaxonomyDisplayLabel } from "./src/lib/formatters.ts";
import { isMarketingMaterialsCategory, marketingSetupReplacement, productSetupAfterContent, productSetupAfterProfile } from "./src/lib/product-setup-category.ts";
import { validateNewProductFields } from "./src/lib/add-product-validation.ts";
import { effectiveShowroomDisplays } from "./src/lib/primary-showroom-eligibility.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("new products default to the indoor fixtures category", () => {
  const forms = read("src/components/products/product-edit-forms.tsx");

  assert.match(forms, /category\.name\.trim\(\)\.toLowerCase\(\)\.startsWith\("all indoor fixtures"\)/);
  assert.match(forms, /initialCategoryId=\{defaultCategoryId\}/);
  assert.match(forms, /initialCategoryId=\{product\.category_id \?\? ""\}/);
});

test("classification labels shorten known descriptions and keep distinct taxonomy choices", () => {
  assert.equal(productTaxonomyDisplayLabel("All Indoor fixtures -Chandelier, Pendant, Sconce..."), "Indoor Fixtures");
  assert.equal(productTaxonomyDisplayLabel("All Outdoor Fixtures – chandelier, Sconce, pendant"), "Outdoor Fixtures");
  assert.equal(productTaxonomyDisplayLabel("All lighting products on a table - Table Lamp, Portable Lamp"), "Table Lighting");
  assert.equal(productTaxonomyDisplayLabel("Chandelier"), "Chandelier");
  assert.equal(productTaxonomyDisplayLabel("Linear Chandeliers"), "Linear Chandeliers");
  assert.equal(productTaxonomyDisplayLabel("Custom line - wall"), "Custom line - wall");
});

test("marketing materials skip fixture pricing, specs and packing while fixtures keep their setup path", () => {
  assert.equal(isMarketingMaterialsCategory("All Marketing related products - Not for sale"), true);
  assert.equal(isMarketingMaterialsCategory("Marketing Materials"), true);
  assert.equal(isMarketingMaterialsCategory("All Indoor fixtures - Chandelier"), false);
  assert.equal(isMarketingMaterialsCategory(null), false);
  assert.equal(productSetupAfterProfile(true), "edit-product-description");
  assert.equal(productSetupAfterProfile(false), "edit-product-pricing-finishes");
  assert.equal(productSetupAfterContent(true), "edit-product-images");
  assert.equal(productSetupAfterContent(false), "edit-product-specs");
  assert.equal(marketingSetupReplacement("edit-product-pricing-finishes"), "edit-product-description");
  for (const module of ["edit-product-specs", "edit-product-boxes", "add-product-box"]) {
    assert.equal(marketingSetupReplacement(module), "edit-product-images");
  }
  assert.equal(marketingSetupReplacement("edit-product-inventory"), undefined);
});

test("marketing materials need no showroom answer or reason and fixtures retain both rules", () => {
  const data = new FormData();
  data.set("sku", "CATALOG");
  data.set("name", "Catalog Book");
  data.set("brand_id", "brand");
  assert.deepEqual(validateNewProductFields(data, true), {});
  assert.ok(validateNewProductFields(data).counts_toward_primary_showroom_default);
  data.set("counts_toward_primary_showroom_default", "no");
  assert.deepEqual(validateNewProductFields(data, true), {});
  assert.ok(validateNewProductFields(data).primary_showroom_exclusion_reason);
  data.set("primary_showroom_exclusion_reason", "Not a display fixture");
  assert.deepEqual(validateNewProductFields(data), {});
});

test("showroom eligibility excludes old counted marketing displays linked by product or legacy SKU", () => {
  const marketing = { ids: new Set(["catalog"]), skus: new Set(["catalog-2026"]) };
  const displays = [
    { product_id: "catalog", sku_snapshot: "old-sku", counts_toward_primary_showroom: true },
    { product_id: null, sku_snapshot: " CATALOG-2026 ", counts_toward_primary_showroom: true },
    { product_id: "fixture", sku_snapshot: "F-1", counts_toward_primary_showroom: true },
    { product_id: "other", sku_snapshot: "F-2", counts_toward_primary_showroom: false },
  ];
  assert.deepEqual(effectiveShowroomDisplays(displays, marketing).map((display) => display.counts_toward_primary_showroom), [false, false, true, false]);
  assert.equal(displays[0].counts_toward_primary_showroom, true);
});
