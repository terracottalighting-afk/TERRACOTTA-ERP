import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("order detail sections have isolated edit links and save scopes", () => {
  const detail = read("src/components/orders/order-detail-page.tsx");
  const editor = read("src/components/orders/edit-order-page.tsx");
  const router = read("src/app/erp-router.tsx");

  for (const section of ["header", "coverage", "ship_to", "bill_to", "lines", "notes"]) {
    assert.match(detail, new RegExp(`sectionEditHref\\("${section}"\\)`));
    assert.match(router, new RegExp(`section === "${section}"`));
  }
  assert.match(editor, /<input name="edit_section" type="hidden" value=\{editSection\} \/>/);
  assert.match(editor, /editSection === "header" \? <fieldset>/);
  assert.match(editor, /editSection === "coverage" \? \(/);
  assert.match(editor, /editSection === "ship_to" \|\| editSection === "bill_to"/);
  assert.match(editor, /editSection === "lines" \? <fieldset>/);
  assert.match(editor, /editSection === "notes" \? <fieldset>/);
  assert.match(router, /updateSalesOrderSection\(formData, orderId, customerId, editSection, fallbackUrl\)/);
});
