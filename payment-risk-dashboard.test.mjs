import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const router = readFileSync(
  new URL("src/app/erp-router.tsx", import.meta.url),
  "utf8",
);
const admin = readFileSync(
  new URL("src/components/admin/admin-dashboard.tsx", import.meta.url),
  "utf8",
);
const manager = readFileSync(
  new URL(
    "src/components/admin/payment-risk-settings-manager.tsx",
    import.meta.url,
  ),
  "utf8",
);
const action = readFileSync(
  new URL(
    "src/components/admin/payment-risk-settings-actions.ts",
    import.meta.url,
  ),
  "utf8",
);

test("customer header replaces the 12-month amount box with payment risk rank", () => {
  assert.match(router, /<span>Payment Risk Rank<\/span>/);
  assert.match(router, /dashboard\.paymentRisk\.rank\.label/);
  assert.match(router, /dashboard\.paymentRisk\.averageDelayDays/);
  assert.match(router, /dashboard\.paymentRisk\.invoiceCount/);
  assert.doesNotMatch(router, /<span>Order Total of Last 12 Months<\/span>/);
});

test("payment risk uses final posted payments for fully paid invoices", () => {
  assert.match(router, /payment_status === "paid"/);
  assert.match(router, /customer_payment_application/);
  assert.match(router, /application_status", "posted"/);
  assert.match(router, /finalPaymentDateByInvoice/);
  assert.match(router, /paymentRiskSummary/);
});

test("Admin Customer Settings manages lookback and four risk ranks", () => {
  assert.match(admin, /PaymentRiskSettingsManager/);
  assert.match(admin, /PAYMENT_RISK_SETTING_KEY/);
  assert.match(manager, /Backtracking Period \(Months\)/);
  assert.match(manager, /Average Payment Delay/);
  assert.match(manager, /name={`\$\{rankKey\}_max_days`}/);
  assert.match(manager, /rankKey="minimum"/);
  assert.match(manager, /rankKey="medium"/);
  assert.match(manager, /rankKey="high"/);
  assert.match(action, /Save Payment Risk Settings|Customer Payment Risk/);
  assert.match(action, /maximums\[1\] <= maximums\[0\]/);
  assert.match(action, /maximums\[2\] <= maximums\[1\]/);
});

