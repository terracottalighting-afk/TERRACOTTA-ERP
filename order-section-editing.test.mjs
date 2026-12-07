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

test("quote detail removes order navigation and uses a compact quote profile", () => {
  const detail = read("src/components/orders/order-detail-page.tsx");
  const editor = read("src/components/orders/edit-order-page.tsx");

  assert.match(detail, /const activeTab = isQuote\s*\? "profile"/);
  assert.match(detail, /\{!isQuote \? <nav className="dashboard-tabs" aria-label="Order sections">/);
  assert.match(detail, /<div className="section-title"><h3>Quote Profile<\/h3>/);
  assert.match(detail, /className="quote-profile-summary"/);
  assert.match(detail, /<dt>Quote Date<\/dt>/);
  assert.match(detail, /<dt>Status<\/dt>/);
  assert.match(detail, /<dt>Quoted Amount<\/dt>/);
  assert.match(detail, /<h3 id="order-item-lines">Item Lines<\/h3>/);
  assert.match(detail, /<h3>\{isQuote \? "Quote Notes" : "Order Notes"\}<\/h3>/);
  assert.match(editor, /<OrderBreadcrumb listHref=\{orderListHref\(orderList, isQuote\)\}/);
  assert.match(editor, /<h1>\{editorTitle\}<\/h1>[\s\S]*?className="dashboard-panel customer-account-editor order-section-editor"/);
  assert.match(editor, /isQuote && editSection === "header" \? "Quote Header" : sectionLabels\[editSection\]/);
  assert.match(editor, /<legend>\{isQuote \? "Quote Header" : "Order Header"\}<\/legend>/);
});

test("order header and sales coverage share a two-column list layout", () => {
  const detail = read("src/components/orders/order-detail-page.tsx");
  const styles = read("src/app/globals.css");

  assert.match(detail, /detail-section order-profile-summary-section/);
  assert.match(detail, /<article className="info-panel">[\s\S]*?<h3>Order Header<\/h3>[\s\S]*?<dl className="order-detail-facts">/);
  assert.match(detail, /<dl className="order-detail-facts">\s*<div><dt>Customer PO<\/dt><dd>\{order\.customer_po_number\}<\/dd><\/div>/);
  assert.match(detail, /<dt>Partial shipments<\/dt><dd>\{order\.allow_partial_shipping \? "Allowed" : "Wait for all items"\}<\/dd>/);
  assert.match(detail, /<h3>Sales Coverage<\/h3>/);
  assert.match(styles, /\.order-detail-panel \.order-profile-summary-section \{[^}]*grid-template-columns: minmax\(0, 2fr\) minmax\(0, 1fr\)/);
  assert.match(styles, /\.detail-grid,[\s\S]*?\.order-profile-summary-section \{[\s\S]*?grid-template-columns: 1fr/);
});

test("customer PO remains editable until the order reaches a terminal status", () => {
  const detail = read("src/components/orders/order-detail-page.tsx");
  const editor = read("src/components/orders/edit-order-page.tsx");
  const router = read("src/app/erp-router.tsx");

  assert.match(detail, /const canEditHeader = !\["closed", "cancelled", "deleted", "converted"\]\.includes\(order\.status\)/);
  assert.match(editor, /const headerEditable = !\["closed", "cancelled", "deleted", "converted"\]\.includes\(order\.status\)/);
  assert.match(editor, /<input defaultValue=\{order\.customer_po_number\} disabled=\{!editable\} name="customer_po_number" required \/>/);
  assert.match(router, /const headerEditable = !\["closed", "cancelled", "deleted", "converted"\]\.includes\(currentOrder\.status\)/);
  assert.match(router, /customer_po_number: customerPoNumber/);
  assert.match(router, /if \(operationallyEditable\) \{[\s\S]*?headerUpdate\.status = requestedStatus/);
});

test("fully shipped item lines use both text and a light-green row highlight", () => {
  const detail = read("src/components/orders/order-detail-page.tsx");
  const styles = read("src/app/globals.css");

  assert.match(
    detail,
    /Number\(line\.quantity_ordered\) > 0 &&[\s\S]*?Number\(line\.quantity_shipped\) >= Number\(line\.quantity_ordered\)[\s\S]*?"order-item-line--fully-shipped"/,
  );
  assert.match(detail, /fullyShipped \? <small className="order-line-shipped-status">Fully shipped<\/small>/);
  assert.match(
    styles,
    /\.order-item-line--fully-shipped > td \{[\s\S]*?background: #edf8f0;/,
  );
});
