import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const router = readFileSync(new URL("src/app/erp-router.tsx", import.meta.url), "utf8");
const page = readFileSync(
  new URL("src/components/financial/invoice-confirmation-page.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(new URL("src/app/globals.css", import.meta.url), "utf8");
const createdPage = readFileSync(
  new URL("src/components/financial/invoice-created-page.tsx", import.meta.url),
  "utf8",
);
const documentPage = readFileSync(
  new URL("src/components/financial/invoice-document-page.tsx", import.meta.url),
  "utf8",
);
const workflowBreadcrumb = readFileSync(
  new URL("src/components/financial/invoice-workflow-breadcrumb.tsx", import.meta.url),
  "utf8",
);

test("invoice setup and confirmation provide their own page headers", () => {
  assert.match(
    router,
    /!\["packing-list-document", "shipping-preparation-packing-list", "invoice-create", "invoice-confirm", "invoice-created", "invoice-document"\]\.includes\(activeModule\) \? <header className="workspace-header">/,
  );
  assert.match(page, /<InvoiceWorkflowBreadcrumb currentPage="Confirm Invoices" listPage=\{draftQuery.financial_page\} \/>/);
  assert.match(workflowBreadcrumb, /Financial Dashboard<\/Link>[\s\S]*?Pending for Invoicing List<\/Link>[\s\S]*?<span aria-current="page">\{currentPage\}<\/span>/);
  assert.match(page, /<h1>Confirm Brand-specific Invoice/);
  assert.doesNotMatch(workflowBreadcrumb, /Invoice Setup/);
  assert.match(page, /<InvoicePostSubmitButton multipleBrands=\{multipleBrands\} \/>\s*\{backToSetup\}/);
});

test("invoice confirmation uses compact outer and inner header spacing", () => {
  assert.match(router, /\["invoice-create", "invoice-confirm", "invoice-created", "invoice-document"\]\.includes\(activeModule\) \? " erp-workspace--financial-flow"/);
  assert.equal([...page.matchAll(/\{breadcrumb\}\s*<section className="dashboard-panel invoice-confirmation-panel">/g)].length, 2);
  assert.match(styles, /\.erp-workspace--financial-flow \{[\s\S]*?align-content: start;[\s\S]*?gap: 4px;[\s\S]*?padding-top: 6px;/);
  assert.match(styles, /\.dashboard-panel\.invoice-confirmation-panel,\s*\.dashboard-panel\.invoice-create-panel\s*\{[^}]*margin-inline: auto;[^}]*max-width: 1160px;/);
  assert.match(styles, /\.invoice-confirmation-summary \{[^}]*margin: 0;/);
});

test("invoice preview has print-hidden navigation and a destination-specific back button", () => {
  assert.match(
    documentPage,
    /<ErpBreadcrumb className="print-hidden">[\s\S]*?Financial Dashboard<\/Link>[\s\S]*?<\/ErpBreadcrumb>\s*<section className="quote-document-page invoice-document-page">\s*<header className="invoice-preview-header print-hidden">\s*<h1>Invoice Preview<\/h1>[\s\S]*?<InvoiceDocumentControls[\s\S]*?<\/header>\s*<article/,
  );
  assert.match(documentPage, /className="quote-document-page invoice-document-page"/);
  assert.match(
    documentPage,
    /module=invoice-created&invoice_ids=\$\{encodeURIComponent\(returnInvoiceIds\)\}/,
  );
  assert.match(documentPage, /orderReturnHref \? "Back to Sales Order" : returnInvoiceIds \? "Back to Invoice Results" : "Back to Invoices"/);
  assert.match(documentPage, /financialInvoiceListHref\(paid \? "paid" : "outstanding"/);
  assert.match(
    documentPage,
    /<h2>Invoice<\/h2>\s*<p className="invoice-document-number">\s*<strong>\{invoice\.invoice_number\}<\/strong>/,
  );
  assert.doesNotMatch(
    documentPage,
    /<dt>Invoice No\.<\/dt>/,
  );
  assert.match(
    styles,
    /\.invoice-document-page \.quote-document-header dd,[\s\S]*?\.invoice-document-page \.quote-document-addresses strong,[\s\S]*?font-weight:\s*400;/,
  );
  assert.match(
    styles,
    /\.invoice-document-page \.quote-document-header dt,[\s\S]*?\.invoice-document-page \.quote-document-addresses span\s*\{\s*font-weight:\s*800;/,
  );
  assert.match(
    styles,
    /\.invoice-document-page \.quote-document-header dl div\s*\{[^}]*margin-bottom:\s*2px;/,
  );
  assert.match(
    styles,
    /\.invoice-document-page \.quote-document-header dt,[\s\S]*?\.invoice-document-page \.quote-document-header dd\s*\{\s*line-height:\s*1\.2;/,
  );
  assert.match(
    styles,
    /\.invoice-document-page \.quote-document-addresses div\s*\{[^}]*gap:\s*2px;/,
  );
  assert.match(
    styles,
    /\.invoice-document-page \.quote-document-addresses strong\s*\{[^}]*font-size:\s*13px;[^}]*line-height:\s*1\.2;/,
  );
  assert.match(
    createdPage,
    /module=invoice-document&invoice=\$\{invoice\.id\}&return_invoice_ids=\$\{encodeURIComponent\(ids\.join\(","\)\)\}/,
  );
});

test("invoice completion links to the pending invoicing list", () => {
  assert.match(createdPage, /const title = "Brand-specific Invoices Created"/);
  assert.match(createdPage, /<InvoiceWorkflowBreadcrumb currentPage=\{title\} \/>\s*<section className="dashboard-panel"/);
  assert.match(workflowBreadcrumb, /href=\{pendingInvoiceListHref\(listPage\)\}>Pending for Invoicing List<\/Link>/);
  assert.doesNotMatch(createdPage, /Pending for Invoicing List|Back to Invoice Work Queue/);
});

test("invoice results keep one preview link and use the row's invoice for both actions", () => {
  assert.equal(createdPage.match(/module=invoice-document&invoice=/g)?.length, 1);
  assert.match(createdPage, /href=\{invoicePdfHref\(invoice\.id\)\}/);
  assert.match(createdPage, /invoiceEmailHref\(invoice\.invoice_number, invoice\.billing_email\)/);
});

test("invoice documents always show saved freight immediately after subtotal", () => {
  assert.match(documentPage, /<dt>Subtotal<\/dt>\s*<dd>\{money\(Number\(invoice\.subtotal_amount\)\)\}<\/dd>\s*<\/div>\s*<div>\s*<dt>Freight<\/dt>\s*<dd>\{money\(Number\(invoice\.freight_amount \?\? 0\)\)\}<\/dd>/);
  assert.match(documentPage, /<dt>Invoice Total<\/dt>\s*<dd>\{money\(Number\(invoice\.total_amount\)\)\}<\/dd>/);
});
