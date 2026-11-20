import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Outstanding Invoices box opens the outstanding receivables list", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const styles = read("src/app/globals.css");

  assert.match(
    dashboard,
    /href="\/\?module=invoices&financial_section=invoices&financial_tab=outstanding"[\s\S]*?<span>Outstanding Invoices<\/span>/,
  );
  assert.match(dashboard, /<small>Total Number<\/small>[\s\S]*?outstandingInvoices\.length/);
  assert.match(dashboard, /<small>Total Amount<\/small>[\s\S]*?money\(outstandingInvoiceAmount\)/);
  assert.match(dashboard, /<small>Number Overdue<\/small>[\s\S]*?overdueInvoices\.length/);
  assert.match(
    styles,
    /\.metric \.financial-three-value-summary strong\s*\{[^}]*font-size:\s*11px;[^}]*font-weight:\s*400;/,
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
    /href="\/\?module=invoices&financial_section=payments"[\s\S]*?<span>Payments<\/span>[\s\S]*?Amount of Last 12 Months[\s\S]*?money\(twelveMonthPaymentAmount\)/,
  );
  assert.match(
    dashboard,
    /selectedSection === "payments"[\s\S]*?<PaymentListControls \{\.\.\.paymentFilters\} \/>[\s\S]*?paymentPageRows\.map/,
  );
  assert.match(controls, /name="financial_section"[^>]*value="invoices"/);
  assert.match(table, /financial_section=invoices&financial_tab=\$\{tab\}/);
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
  assert.match(dashboard, /paymentPageRows = filteredPayments\.slice/);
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
    "<span>Packing Lists Pending for Invoicing</span>",
  );
  const outstandingBoxIndex = dashboard.indexOf(
    "<span>Outstanding Invoices</span>",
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
    /selectedSection === "pending-invoicing"[\s\S]*?<PendingInvoicePackingLists packingLists=\{newestUninvoiced\} \/>/,
  );
  assert.doesNotMatch(tabsDefinition, /uninvoiced/i);
  assert.doesNotMatch(dashboard, /Uninvoiced Packing Lists/);
});
