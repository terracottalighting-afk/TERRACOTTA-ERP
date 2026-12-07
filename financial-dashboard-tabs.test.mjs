import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { financialInvoiceListHref, paidInvoicePaymentActionHref, paidInvoicePaymentsHref } from "./src/lib/financial-invoice-list.ts";
import { paymentBrandLabel, paymentInvoiceBrandName, paymentListHref } from "./src/lib/financial-payment-list.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("payment brands come from applied invoices and are grouped by brand ID", () => {
  const kanova = { brand_id: "1", brand: { name: "Kanova & Company" }, brand_name_snapshot: "Kanova & Co." };
  const terracotta = { brand_id: "2", brand: { name: "Terracotta Designs" }, brand_name_snapshot: "Terracotta Designs" };
  assert.equal(paymentInvoiceBrandName(kanova), "Kanova & Company");
  assert.equal(paymentBrandLabel([kanova, { ...kanova, brand_name_snapshot: "Kanova & Company" }]), "Kanova & Company");
  assert.equal(paymentBrandLabel([kanova, terracotta]), "Multiple brands");
  assert.equal(paymentBrandLabel([{ ...terracotta, brand: null }]), "Terracotta Designs");
  assert.equal(paymentBrandLabel([]), "—");
});

test("Paid invoice payment actions route by distinct payments and retain the original list context", () => {
  const filters = { page: "2", pageSize: "20", query: "Bayside & Co.", advanced: "1", customer: "Bayside" };
  const params = (href) => new URL(href, "http://localhost").searchParams;
  assert.equal(paidInvoicePaymentActionHref("invoice-1", filters, new Set()), null);

  const single = params(paidInvoicePaymentActionHref("invoice-1", filters, new Set(["payment-1", "payment-1"])));
  assert.equal(single.get("module"), "payment-detail");
  assert.equal(single.get("payment"), "payment-1");
  assert.equal(single.get("payment_return"), "paid");
  assert.equal(single.get("financial_page"), "2");
  assert.equal(single.get("financial_advanced"), "1");

  const multiple = params(paidInvoicePaymentActionHref("invoice-1", filters, new Set(["payment-1", "payment-2"])));
  assert.equal(multiple.get("financial_section"), "payments");
  assert.equal(multiple.get("payment_invoice_id"), "invoice-1");
  assert.equal(multiple.get("financial_q"), filters.query);
  const fromInvoicePayments = params(paidInvoicePaymentsHref("invoice-1", filters, "payment-2"));
  const fromPayments = params(paymentListHref({ page: "3", query: "Bayside" }, "payment-2"));
  for (const key of ["module", "payment"]) assert.equal(fromInvoicePayments.get(key), fromPayments.get(key));
  assert.equal(fromPayments.get("payment_return"), null);
  assert.equal(fromPayments.get("payment_page"), "3");
  const returnToPaid = params(financialInvoiceListHref("paid", filters));
  assert.equal(returnToPaid.get("financial_tab"), "paid");
  assert.equal(returnToPaid.get("financial_page"), "2");
  assert.equal(returnToPaid.get("financial_customer"), filters.customer);
});

test("Invoices section opens the outstanding receivables list and displays its balance as a metric", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const styles = read("src/app/globals.css");

  assert.match(
    dashboard,
    /href="\/\?module=invoices&financial_section=invoices&financial_tab=outstanding"[\s\S]*?<span>Invoices<\/span>[\s\S]*?<small>Outstanding balance<\/small>/,
  );
  assert.match(dashboard, /<strong className="financial-outstanding-amount">\{money\(outstandingInvoiceAmount\)\}/);
  assert.match(dashboard, /<small>Invoices<\/small>[\s\S]*?outstandingInvoices\.length/);
  assert.match(dashboard, /<small>Overdue invoices<\/small>[\s\S]*?overdueInvoices\.length/);
  assert.match(
    styles,
    /\.financial-three-value-summary strong:not\(\.financial-bills-amount\)\s*\{[^}]*font-size:\s*12px;[^}]*font-weight:\s*400;/,
  );
  assert.doesNotMatch(
    dashboard,
    /href=\{`\/\?module=invoices&financial_section=invoices&financial_tab=\$\{selectedTab\}`\}/,
  );
});

test("Pending Bills box summarizes open and overdue bills", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );

  assert.match(
    dashboard,
    /const pendingBills = allPayableBills[\s\S]*?invoice_status === "open"/,
  );
  assert.match(
    dashboard,
    /const pendingBillAmount = pendingBills\.reduce/,
  );
  assert.match(
    dashboard,
    /const overduePendingBillCount = pendingBills\.filter[\s\S]*?bill\.due_date! < today/,
  );
  assert.match(
    dashboard,
    /financial_section=bills-to-pay[\s\S]*?<span>Pending Bills<\/span>[\s\S]*?pendingBills\.length[\s\S]*?pendingBillAmount[\s\S]*?overduePendingBillCount/,
  );
});

test("bill tabs add sorted Pending Bills and All views with red alerts", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const styles = read("src/app/globals.css");
  const billsTabs = dashboard.slice(
    dashboard.indexOf("const billsTabs = ["),
    dashboard.indexOf("const selectedBillsTab"),
  );

  assert.match(
    billsTabs,
    /key: "pending"[\s\S]*?key: "suppliers"[\s\S]*?key: "shipping-agency"[\s\S]*?key: "customs-services"[\s\S]*?key: "container-trucking"[\s\S]*?key: "all"/,
  );
  assert.match(dashboard, /: "pending";/);
  assert.match(
    dashboard,
    /const pendingBills = allPayableBills[\s\S]*?invoice_status === "open"[\s\S]*?left\.invoice_date[\s\S]*?right\.invoice_date/,
  );
  assert.match(
    dashboard,
    /const allPayableBills:[\s\S]*?right\.invoice_date[\s\S]*?left\.invoice_date/,
  );
  assert.match(
    dashboard,
    /selectedBillsTab === "pending"[\s\S]*?alertBillKeys=\{overduePendingBillKeys\}/,
  );
  assert.match(
    dashboard,
    /selectedBillsTab === "all"[\s\S]*?alertBillKeys=\{unpaidBillKeys\}/,
  );
  assert.match(styles, /\.payable-bill-row--alert[\s\S]*?color:\s*#b42318;/);
});

test("invoice tabs and payment box use the requested order and sorting", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const controls = read(
    "src/components/financial/financial-invoice-controls.tsx",
  );
  const table = read("src/components/financial/financial-invoice-table.tsx");
  const tabsDefinition = dashboard.slice(
    dashboard.indexOf("const tabs = ["),
    dashboard.indexOf("const selectedTab"),
  );

  assert.match(
    tabsDefinition,
    /key: "outstanding"[\s\S]*?key: "overdue"[\s\S]*?key: "paid"[\s\S]*?key: "all"/,
  );
  assert.doesNotMatch(tabsDefinition, /key: "payments"/);
  assert.match(dashboard, /: "outstanding";/);
  assert.match(
    dashboard,
    /const outstandingInvoices = oldestInvoiceFirst\([\s\S]*?const overdueInvoices = outstandingInvoices\.filter/,
  );
  assert.match(
    dashboard,
    /const paidInvoices = newestInvoiceFirst\([\s\S]*?const orderedAllInvoices = newestInvoiceFirst\(allInvoices\)/,
  );
  assert.match(
    dashboard,
    /href="\/\?module=invoices&financial_section=payments"[\s\S]*?<span>Payments<\/span>[\s\S]*?Received in the last 12 months[\s\S]*?money\(twelveMonthPaymentAmount\)/,
  );
  assert.match(
    dashboard,
    /selectedSection === "payments"[\s\S]*?<PaymentListControls \{\.\.\.paymentFilters\} \/>[\s\S]*?paymentPageRows\.map/,
  );
  assert.match(controls, /name="financial_section"[^>]*value="invoices"/);
  assert.match(table, /financialInvoiceListHref\(tab, \{ \.\.\.currentFilters, page: String\(page\) \}\)/);
  assert.match(
    table,
    /financialInvoiceListHref\("outstanding", currentFilters\)/,
  );
  assert.match(table, /href=\{`\$\{outstandingHref\}&invoice=\$\{encodeURIComponent\(invoice\.id\)\}`\}/);
  assert.doesNotMatch(table, /module=ar/);
  assert.match(table, />\s*Record Payment\s*<\/Link>/);
  assert.doesNotMatch(table, />\s*Make Payment\s*<\/Link>/);
});

test("invoice payment entry stays within the Financial Dashboard route", () => {
  const router = read("src/app/erp-router.tsx");

  assert.match(
    router,
    /params\.module === "ar"[\s\S]*?module=invoices&financial_section=invoices&financial_tab=outstanding/,
  );
  assert.match(
    router,
    /activeModule === "invoices" && params\.invoice[\s\S]*?<PaymentEntryPage/,
  );
  assert.doesNotMatch(router, /activeModule === "ar" \? \(/);
  assert.doesNotMatch(router, /ar: "Payments \/ AR"/);
  const paymentEntry = read("src/components/financial/payment-entry-page.tsx");
  assert.match(paymentEntry, /<h2>Record Payment<\/h2>/);
  assert.doesNotMatch(paymentEntry, /<h2>Make Payment<\/h2>/);
});

test("payment search supports quick and advanced filters", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const controls = read(
    "src/components/financial/payment-list-controls.tsx",
  );

  assert.match(controls, /placeholder="PO#, invoice#, or customer name"/);
  assert.match(controls, /Hide Advanced Search/);
  for (const field of [
    "payment_date_from",
    "payment_date_to",
    "payment_customer",
    "payment_po",
    "payment_invoice",
    "payment_method_filter",
    "payment_status_filter",
  ]) {
    assert.match(controls, new RegExp(`name="${field}"`));
  }
  assert.match(
    controls,
    /Credit Card[\s\S]*?Check[\s\S]*?ACH Transfer[\s\S]*?Others/,
  );
  assert.match(controls, />Full<[\s\S]*?>Partial<[\s\S]*?>Pending</);
  assert.match(
    dashboard,
    /const filteredPayments = orderedPayments\.filter[\s\S]*?invoiceNumbers[\s\S]*?poNumbers[\s\S]*?paymentMethod[\s\S]*?paymentStatus[\s\S]*?paymentQuery/,
  );
  assert.match(controls, /id="payment-list-page-size"/);
  assert.match(controls, /defaultValue=\{String\(pageSize\)\}/);
  assert.match(
    controls,
    /payment-list-toolbar[\s\S]*?order-page-size-form[\s\S]*?payment-list-search-actions[\s\S]*?order-search-form/,
  );
  assert.match(dashboard, /const paymentPageSize = \[10, 20, 30, 50, 100\]/);
  assert.match(dashboard, /paymentPagination = financialPage\(filteredPayments, paymentFilters.page, paymentPageSize\)/);
  assert.match(
    dashboard,
    /payment-list-footer[\s\S]*?Date Range:[\s\S]*?Total Number of Payments:[\s\S]*?Total Amount:/,
  );
});

test("overdue invoice numbers are red in the outstanding list", () => {
  const table = read("src/components/financial/financial-invoice-table.tsx");
  const styles = read("src/app/globals.css");

  assert.match(
    table,
    /tab === "outstanding"[\s\S]*?invoice\.due_date! < today[\s\S]*?financial-invoice-number--overdue/,
  );
  assert.match(
    styles,
    /\.table-link\.financial-invoice-number--overdue\s*\{[^}]*color:\s*#b42318;/,
  );
});

test("pending packing lists are the first top-level financial box", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const pendingBoxIndex = dashboard.indexOf(
    "<span>Pending For Invoicing</span>",
  );
  const outstandingBoxIndex = dashboard.indexOf(
    "<small>Outstanding balance</small>",
  );
  const tabsDefinition = dashboard.slice(
    dashboard.indexOf("const tabs = ["),
    dashboard.indexOf("const selectedTab"),
  );

  assert.ok(pendingBoxIndex >= 0);
  assert.ok(outstandingBoxIndex > pendingBoxIndex);
  assert.match(
    dashboard,
    /href="\/\?module=invoices&financial_section=pending-invoicing"/,
  );
  assert.match(
    dashboard,
    /selectedSection === "pending-invoicing"[\s\S]*?<PendingInvoicePackingLists packingLists=\{newestUninvoiced\} page=\{financialFilters.page\} \/>/,
  );
  assert.doesNotMatch(tabsDefinition, /uninvoiced/i);
  assert.doesNotMatch(dashboard, /Uninvoiced Packing Lists/);
  assert.match(
    dashboard,
    /href=\{`\/\?module=packing-list-document&packing_list=\$\{packingList\.id\}`\}[\s\S]*?packingList\.packing_list_number/,
  );
  assert.match(
    dashboard,
    /href=\{`\/\?customer=\$\{packingList\.customer_account_id\}`\}[\s\S]*?packingList\.customer_name/,
  );
});
