import assert from "node:assert/strict";
import test from "node:test";
import { linkedPartHref, productDetailHref, productEditHref, productEditReturnFromForm, productEditorReturn, productListHref, productListState } from "./src/lib/product-navigation.ts";

test("product detail and tab links carry the originating list state", () => {
  const list = new URLSearchParams({
    module: "products",
    q: "brass & glass + shade",
    advanced: "1",
    product_brand: "brand-id",
    product_view: "brand",
    product_metric: "in_stock",
    product_category: "category-id",
    product_subcategory: "subcategory-id",
    product_eligibility: "all",
    product_finish: "finish-id",
    product_lights: "4",
    product_status: "active",
    product_style: "style-id",
    product_page: "2",
    product_page_size: "25",
  });
  const state = productListState(list.toString());
  const detail = new URL(productDetailHref("product-id", state, "specs"), "http://localhost");
  assert.equal(detail.searchParams.get("product"), "product-id");
  assert.equal(detail.searchParams.get("product_tab"), "specs");
  const restored = new URL(productListHref(detail.searchParams.get("product_list")), "http://localhost");
  assert.deepEqual(Object.fromEntries(restored.searchParams), Object.fromEntries(list));
});

test("list return uses only supported product-list parameters", () => {
  assert.equal(
    productListHref("module=discontinued-products&product_status=discontinued&product=id&product_list=ignored&notice=ignored"),
    "/?module=discontinued-products&product_status=discontinued",
  );
  assert.equal(productListHref("module=orders&order=id"), "/?module=products");
  assert.equal(productListHref(), "/?module=products");
  assert.equal(productDetailHref("product-id"), "/?module=products&product=product-id");
});

test("product edit links and form submissions retain the originating detail tab and list", () => {
  const form = new FormData();
  form.set("product_list", "module=products&q=brass&advanced=1&product_page_size=25");
  form.set("product_return_tab", "channel");
  const context = productEditReturnFromForm(form);
  const editor = new URL(productEditHref("edit-product-specs", "item", context, { spec_section: "hanging", error: "Check length" }), "http://localhost");
  assert.equal(editor.searchParams.get("product_return_tab"), "channel");
  assert.equal(editor.searchParams.get("product_list"), context.listState);
  assert.equal(editor.searchParams.get("spec_section"), "hanging");
  assert.equal(editor.searchParams.get("error"), "Check length");
  assert.deepEqual(productEditorReturn("item", context, "specs"), {
    href: productDetailHref("item", context.listState, "channel"),
    label: "Channel Data",
  });
});

test("direct editors and unsupported return parameters use the editor's own product tab", () => {
  const form = new FormData();
  form.set("product_list", "module=invoices");
  form.set("product_return_tab", "other");
  assert.deepEqual(productEditorReturn("item", productEditReturnFromForm(form), "packing"), {
    href: "/?module=products&product=item&product_tab=packing",
    label: "Packing / Boxes",
  });
});

test("linked part URLs retain the parent product and filtered list across part tabs", () => {
  const listState = "module=products&q=brass&product_page=2&product_page_size=25";
  const parent = { productId: "parent-id", listState };
  for (const tab of [undefined, "parents"]) {
    const url = new URL(linkedPartHref("part-id", parent, tab), "http://localhost");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      module: "product-parts",
      part: "part-id",
      product_parent: "parent-id",
      product_list: listState,
      ...(tab ? { product_tab: tab } : {}),
    });
  }
});
