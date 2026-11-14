import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { channelImageFileNames, isChannelDataSection, latestSpecSheetName, normalizeOptionalWebUrl, parseChannelDataSectionFields } from "./src/lib/product-channel-data.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("section saves include only their own channel data fields", () => {
  const form = new FormData();
  form.set("base_item_number", "BASE-1");
  form.set("compatible_items", " SKU-1, SKU-2 , ,SKU-3 ");
  form.set("shipping_method", "LTL");
  form.set("min_height_in", "40");
  form.set("max_height_in", "80");
  assert.deepEqual(parseChannelDataSectionFields("catalog", form), {
    fields: { base_item_number: "BASE-1", short_description: null, keywords: null, compatible_items: "SKU-1, SKU-2, SKU-3" }, error: null,
  });
  assert.deepEqual(parseChannelDataSectionFields("fixture", form), {
    fields: { outdoor: null, glass_description: null, shade_description: null, backplate_dimension: null, min_height_in: 40, max_height_in: 80 }, error: null,
  });
  assert.deepEqual(parseChannelDataSectionFields("shipping", form), {
    fields: { shipping_method: "LTL", country_of_origin: null, warranty: null, prop_65: null }, error: null,
  });
  assert.equal(isChannelDataSection("placement"), true);
  assert.equal(isChannelDataSection("unknown"), false);
});

test("section-specific validation retains the selected section", () => {
  const form = new FormData();
  form.set("min_height_in", "90");
  form.set("max_height_in", "80");
  assert.match(parseChannelDataSectionFields("fixture", form).error, /minimum cannot exceed maximum/);
  form.set("marketing_video_url", "not a url");
  assert.match(parseChannelDataSectionFields("media", form).error, /Marketing Video URL/);
});

test("every Channel Data editor includes product and section navigation", () => {
  const form = read("src/components/products/product-channel-data-form.tsx");

  assert.match(form, /PRODUCT_DETAIL_TABS\.map/);
  assert.match(form, /aria-label="Product detail tabs"/);
  assert.match(form, /aria-label="Channel Data sections"/);
  assert.match(form, /module=edit-product-channel-data&product=/);
});

test("product main-tab editors share product navigation", () => {
  const editForms = read("src/components/products/product-edit-forms.tsx");
  const documents = read("src/components/products/product-setup-documents.tsx");

  assert.match(editForms, /export function ProductEditNavigation/);
  for (const activeTab of ["profile", "packing", "inventory", "parts", "vendors"]) {
    assert.match(editForms, new RegExp(`activeTab="${activeTab}"`));
  }
  assert.match(documents, /activeTab="documents"/);
  assert.match(documents, /setupFlow=\{setupFlow\}/);
});

test("lists original image filenames with the primary stock image first", () => {
  assert.deepEqual(channelImageFileNames([
    { image_category: "stock", is_default_thumbnail: false, original_file_name: "stock-side.jpg" },
    { image_category: "detail", is_default_thumbnail: false, original_file_name: "detail-1.jpg" },
    { image_category: "stock", is_default_thumbnail: true, original_file_name: "stock-main.jpg" },
    { image_category: "lifestyle", is_default_thumbnail: false, original_file_name: "room.jpg" },
    { image_category: "detail", is_default_thumbnail: false, original_file_name: "detail-2.jpg" },
  ]), {
    stock: "stock-main.jpg (Primary), stock-side.jpg",
    detail: "detail-1.jpg, detail-2.jpg",
    lifestyle: "room.jpg",
  });
  assert.deepEqual(channelImageFileNames([]), { stock: null, detail: null, lifestyle: null });
});

test("uses the latest spec sheet, not an unrelated product document", () => {
  assert.equal(latestSpecSheetName([
    { document_type: "spec_sheet", display_name: "Old sheet", original_file_name: "old.pdf", uploaded_at: "2026-01-01" },
    { document_type: "manual", display_name: "Manual", original_file_name: "manual.pdf", uploaded_at: "2026-03-01" },
    { document_type: "spec_sheet", display_name: "Current sheet", original_file_name: "new.pdf", uploaded_at: "2026-02-01" },
  ]), "Current sheet");
});

test("falls back to filename and handles no spec sheet", () => {
  assert.equal(latestSpecSheetName([{ document_type: "spec_sheet", display_name: null, original_file_name: "fixture.pdf", uploaded_at: "2026-01-01" }]), "fixture.pdf");
  assert.equal(latestSpecSheetName([]), null);
});

test("optional web addresses accept blanks and domains without a scheme", () => {
  assert.equal(normalizeOptionalWebUrl(null), null);
  assert.equal(normalizeOptionalWebUrl("  "), null);
  assert.equal(normalizeOptionalWebUrl("www.youtube.com"), "https://www.youtube.com/");
  assert.equal(normalizeOptionalWebUrl("https://example.com/spec.pdf"), "https://example.com/spec.pdf");
  assert.throws(() => normalizeOptionalWebUrl("not a url"));
});
