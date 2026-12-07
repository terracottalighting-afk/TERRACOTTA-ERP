import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { invoiceDueDate } from "./src/lib/invoice-due-date.ts";
import { invoiceCommissionAmount } from "./src/lib/invoice-commission.ts";
import { formatInvoiceMoneyInput, invoiceFreightAllocation, requiresFreeFreightOverride } from "./src/lib/invoice-freight-allocation.ts";
import { invoiceDraftFromForm, invoiceDraftHref, pendingInvoiceListHref, readInvoiceCommissionOverrides, readInvoiceCommissionReasons, readInvoiceDraftQuery } from "./src/lib/invoice-setup-draft.ts";

const page = readFileSync(
  new URL("src/components/financial/invoice-create-page.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(new URL("src/app/globals.css", import.meta.url), "utf8");
const setupForm = readFileSync(new URL("src/components/financial/invoice-setup-form.tsx", import.meta.url), "utf8");
const terms = readFileSync(
  new URL("src/components/financial/invoice-terms-and-freight-fields.tsx", import.meta.url),
  "utf8",
);
const router = readFileSync(new URL("src/app/erp-router.tsx", import.meta.url), "utf8");

test("invoice allocation rows keep hidden inputs inside table cells", () => {
  assert.doesNotMatch(terms, /<\/td>\s*:\s*<input/);
  assert.match(
    terms,
    /<td role="cell">[\s\S]*?name="brand_id"[\s\S]*?!hasDropshipFee[\s\S]*?name=\{`dropship_\$\{brand\.brand_id\}`\}[\s\S]*?<\/td>/,
  );
});

test("drop-ship fee cells are rendered only when their header is present", () => {
  assert.match(terms, /hasDropshipFee \? <th role="columnheader" scope="col">Drop-ship Fee<\/th> : null/);
  assert.match(
    terms,
    /\{hasDropshipFee \? \([\s\S]*?<td role="cell">[\s\S]*?name=\{`dropship_\$\{brand\.brand_id\}`\}[\s\S]*?<\/td>[\s\S]*?\) : null\}/,
  );
});

test("invoice setup links back to the pending invoicing list", () => {
  assert.match(page, /<InvoiceWorkflowBreadcrumb currentPage="Create Invoice" listPage=\{draftQuery.financial_page\} \/>/);
  assert.equal([...page.matchAll(/\{breadcrumb\}\s*<section className="dashboard-panel invoice-create-panel">/g)].length, 2);
  assert.match(page, /cancelHref=\{pendingListUrl\}/);
  assert.doesNotMatch(page, />\s*Invoice Work Queue\s*<\/Link>/);
});

test("pending invoice pagination survives the invoice workflow and returns to the list section", () => {
  const form = new FormData();
  form.set("financial_page", "2");
  const confirm = new URL(
    invoiceDraftHref("invoice-confirm", "packing-list", invoiceDraftFromForm(form)),
    "http://localhost:3000",
  );
  const draft = readInvoiceDraftQuery(confirm.searchParams);
  assert.equal(draft.financial_page, "2");
  const setup = new URL(invoiceDraftHref("invoice-create", "packing-list", draft), "http://localhost:3000");
  assert.equal(setup.searchParams.get("financial_page"), "2");
  assert.equal(pendingInvoiceListHref(draft.financial_page),
    "/?module=invoices&financial_section=pending-invoicing&financial_page=2#pending-invoicing-list");
  assert.equal(pendingInvoiceListHref("invalid"), "/?module=invoices&financial_section=pending-invoicing#pending-invoicing-list");
});

test("invoice setup centers the form and stacks fields and table rows at narrow widths", () => {
  assert.match(setupForm, /className="customer-form invoice-create-form"/);
  assert.match(
    styles,
    /\.dashboard-panel\.invoice-create-panel\s*\{[^}]*margin-inline: auto;[^}]*max-width: 1160px;/,
  );
  assert.match(
    styles,
    /\.invoice-create-form \.form-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/,
  );
  assert.match(
    styles,
    /@media \(max-width: 760px\)\s*\{\s*\.invoice-create-form \.form-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/,
  );
  assert.match(styles, /\.invoice-create-form \.editable-table tbody tr\s*\{[^}]*display: grid;/);
});

test("customer freight charge is editable and preserved through invoice creation", () => {
  assert.match(
    terms,
    /Customer Freight Charge[\s\S]*?<input\s+min="0"\s+name="customer_freight_charge"[\s\S]*?value=\{customerFreightCharge\}/,
  );
  assert.doesNotMatch(
    terms,
    /<input readOnly value=\{customerFreightCharge\}/,
  );
  assert.doesNotMatch(
    router,
    /customerFreightCharge\s*=\s*[\s\S]{0,160}?ground_freight_terms_snapshot/,
  );
  assert.doesNotMatch(
    router,
    /ground_freight_terms_snapshot !== "prepaid"[\s\S]{0,120}?freightAllocations/,
  );
  assert.match(
    router,
    /invoiceFreightCharge:[\s\S]*?ground_freight_terms_snapshot === "prepaid"[\s\S]*?packingList\.shipping_fee[\s\S]*?: 0/,
  );
  assert.match(
    terms,
    /Free freight override[\s\S]*?name="freight_override_reason"[\s\S]*?required/,
  );
});

test("invoice terms add calendar days to the shipment date when the invoice date differs", () => {
  assert.equal(invoiceDueDate("2026-12-03", 30, "2026-12-10"), "2027-01-02");
  assert.equal(invoiceDueDate("2026-12-03", 0, "2026-12-10"), "2026-12-03");
});

test("invoice date is the due-date basis when a shipment date is missing", () => {
  assert.equal(invoiceDueDate(null, 30, "2026-12-10"), "2027-01-09");
  assert.equal(invoiceDueDate(null, 30, ""), "");
});

test("brand freight reconciles to the customer charge in cents", () => {
  assert.deepEqual(invoiceFreightAllocation(0, [0, 0]), { allocated: 0, remaining: 0 });
  assert.deepEqual(invoiceFreightAllocation(0.30, [0.10, 0.20]), { allocated: 0.30, remaining: 0 });
  assert.deepEqual(invoiceFreightAllocation(25, [10, 5]), { allocated: 15, remaining: 10 });
  assert.deepEqual(invoiceFreightAllocation(0, [10, 0]), { allocated: 10, remaining: -10 });
  assert.equal(invoiceFreightAllocation(0.001, [0, 0]), null);
});

test("money fields display cents without rounding invalid entries and paid free freight requires a reason", () => {
  assert.equal(formatInvoiceMoneyInput("200"), "200.00");
  assert.equal(formatInvoiceMoneyInput("150.5"), "150.50");
  assert.equal(formatInvoiceMoneyInput("0.001"), "0.001");
  assert.equal(formatInvoiceMoneyInput(""), "");
  assert.equal(requiresFreeFreightOverride(0, 200), true);
  assert.equal(requiresFreeFreightOverride(0, 0), false);
  assert.equal(requiresFreeFreightOverride(150, 200), false);
});

test("commission amounts use discounted product lines and round each line to cents", () => {
  assert.equal(invoiceCommissionAmount([7396], 10), 739.60);
  assert.equal(invoiceCommissionAmount([1149], 10), 114.90);
  assert.equal(invoiceCommissionAmount([0.05, 0.05], 10), 0.02);
  assert.equal(invoiceCommissionAmount([1149], 0), 0);
});

test("invoice setup history round-trips the entered draft and preserves the commission reason", () => {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    brand_id: "brand-1",
    invoice_date: "2026-12-12",
    payment_terms: "Other",
    payment_days: "17",
    customer_freight_charge: "15.15",
    freight_override_reason: "Customer approved & confirmed",
    "freight_brand-1": "15.15",
    "dropship_brand-1": "2.50",
    "tax_brand-1": "7.75",
    "commission_payable_choice_brand-1": "false",
    "commission_rate_brand-1": "6.25",
    "commission_change_reason_brand-1": "Territory review & follow-up",
  })) form.set(field, value);
  const query = new URL(
    invoiceDraftHref("invoice-create", "packing-list", invoiceDraftFromForm(form)),
    "http://localhost:3000",
  ).searchParams;
  assert.equal(query.get("packing_list"), "packing-list");
  assert.equal(query.get("invoice_date"), "2026-12-12");
  assert.equal(query.get("invoice_payment_terms"), "Other");
  assert.equal(query.get("invoice_payment_days"), "17");
  assert.equal(query.get("invoice_customer_freight"), "15.15");
  assert.equal(query.get("invoice_freight_override_reason"), "Customer approved & confirmed");
  assert.equal(JSON.parse(query.get("invoice_freight_allocations"))["brand-1"], "15.15");
  assert.equal(JSON.parse(query.get("invoice_dropship_allocations"))["brand-1"], "2.50");
  assert.equal(JSON.parse(query.get("invoice_tax_allocations"))["brand-1"], "7.75");
  assert.deepEqual(readInvoiceCommissionOverrides(query.get("invoice_commission_overrides")), {
    "brand-1": { payable: false, percent: 6.25 },
  });
  assert.deepEqual(readInvoiceCommissionReasons(query.get("invoice_commission_override_reasons")), {
    "brand-1": "Territory review & follow-up",
  });
});
