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
    /\.metric \.financial-outstanding-summary strong\s*\{[^}]*font-size:\s*11px;[^}]*font-weight:\s*400;/,
  );
  assert.doesNotMatch(
    dashboard,
    /href=\{`\/\?module=invoices&financial_section=invoices&financial_tab=\$\{selectedTab\}`\}/,
  );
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
    /selectedSection === "payments"[\s\S]*?orderedPayments\.map/,
  );
  assert.match(controls, /name="financial_section"[^>]*value="invoices"/);
  assert.match(table, /financial_section=invoices&financial_tab=\$\{tab\}/);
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
