import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { channelImageFileLists, channelImageFileNames, isChannelDataSection, latestSpecSheetName, normalizeOptionalWebUrl, parseChannelDataSectionFields, selectedSpecSheet, specSheetFileHref } from "./src/lib/product-channel-data.ts";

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

test("Channel Data editors use the shared breadcrumb and return to the Channel Data tab", () => {
  const form = read("src/components/products/product-channel-data-form.tsx");

  assert.match(form, /productEditorReturn\(product.id, channelContext, "channel"\)/);
  assert.match(form, /<header>\s*<ProductBreadcrumb product=\{product\} section="channel"[^>]+current=\{title\}/);
  assert.doesNotMatch(form, /<ProductEditHeader[^>]+destination=/);
  assert.match(form, /<ProductEditorDraftGuard section="Channel Data"/);
  assert.match(form, /setupFlow \? <ProductSetupGuide currentStep="channel"/);
  assert.doesNotMatch(form, /aria-label="Product detail tabs"/);
  assert.match(form, /aria-label="Channel Data sections"/);
  assert.match(form, /productEditHref\("edit-product-channel-data", product.id, channelContext, \{ channel_section: section.key \}\)/);
});

test("section editors share a return header and retain the product setup guide", () => {
  const editForms = read("src/components/products/product-edit-forms.tsx");
  const documents = read("src/components/products/product-setup-documents.tsx");

  assert.match(editForms, /export function ProductEditNavigation/);
  for (const activeTab of ["parts", "vendors"]) {
    assert.match(editForms, new RegExp(`activeTab="${activeTab}"`));
  }
  assert.match(editForms, /<ProductSetupGuide currentStep="pricing"/);
  for (const step of ["profile", "specs", "packing", "inventory"]) {
    assert.match(editForms, new RegExp(`setupFlow(?: && !returnToPart)? \\? <ProductSetupGuide currentStep="${step}"`));
  }
  assert.match(editForms, /<ProductEditHeader\s[^>]*\bdestination=\{destination\}/);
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

test("image filename lists keep commas inside filenames and retain the primary marker", () => {
  assert.deepEqual(channelImageFileLists([
    { image_category: "stock", is_default_thumbnail: false, original_file_name: "side.jpg" },
    { image_category: "detail", is_default_thumbnail: false, original_file_name: "detail, brass.jpg" },
    { image_category: "stock", is_default_thumbnail: true, original_file_name: "main.jpg" },
  ]), {
    stock: ["main.jpg (Primary)", "side.jpg"],
    detail: ["detail, brass.jpg"],
    lifestyle: [],
  });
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

test("the spec sheet selection survives a separate media form save", () => {
  const form = new FormData();
  form.set("spec_sheet_url", "https://example.com/unsaved.pdf");
  form.set("marketing_video_url", "https://example.com/video");
  const saved = parseChannelDataSectionFields("media", form);
  assert.equal(saved.error, null);
  assert.equal(saved.fields.marketing_video_url, "https://example.com/video");
  assert.equal(Object.hasOwn(saved.fields, "spec_sheet_url"), false);
});

test("selects the saved upload or external link and respects explicit removal", () => {
  const older = "aaaaaaaa-1111-2222-3333-444444444444";
  const latest = "bbbbbbbb-1111-2222-3333-444444444444";
  const documents = [
    { file_id: older, original_file_name: "selected.pdf", display_name: null, document_type: "spec_sheet", uploaded_at: "2026-11-01" },
    { file_id: latest, original_file_name: "latest.pdf", display_name: null, document_type: "spec_sheet", uploaded_at: "2026-12-01" },
  ];
  assert.equal(selectedSpecSheet(documents, specSheetFileHref(older)).name, "selected.pdf");
  assert.equal(selectedSpecSheet(documents, specSheetFileHref(older)).downloadHref, specSheetFileHref(older) + "?download=1");
  assert.equal(selectedSpecSheet(documents, null).name, "latest.pdf");
  assert.equal(selectedSpecSheet(documents, "https://example.com/spec.pdf").href, "https://example.com/spec.pdf");
  assert.equal(selectedSpecSheet(documents, ""), null);
  assert.equal(selectedSpecSheet(documents, specSheetFileHref("cccccccc-1111-2222-3333-444444444444")), null);
});
