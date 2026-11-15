import assert from "node:assert/strict";
import test from "node:test";

import {
  configuredPaymentRiskSettings,
  DEFAULT_PAYMENT_RISK_SETTINGS,
  paymentRiskSummary,
} from "./src/lib/payment-risk.ts";

test("payment risk defaults to a 12-month contiguous four-rank model", () => {
  const settings = configuredPaymentRiskSettings(null);
  assert.equal(settings.lookbackMonths, 12);
  assert.deepEqual(
    settings.ranks.map((rank) => [rank.label, rank.maxDelayDays]),
    [
      ["Minimum", 10],
      ["Medium", 30],
      ["High", 60],
      ["Alarming", null],
    ],
  );
});

test("payment risk ranks average days after due date using final payments in the lookback", () => {
  const history = [
    { dueDate: "2026-08-01", finalPaymentDate: "2026-08-01" },
    { dueDate: "2026-09-01", finalPaymentDate: "2026-09-23" },
    { dueDate: "2025-01-01", finalPaymentDate: "2025-01-20" },
  ];
  const summary = paymentRiskSummary(
    history,
    DEFAULT_PAYMENT_RISK_SETTINGS,
    "2026-11-15",
  );
  assert.equal(summary.invoiceCount, 2);
  assert.equal(summary.averageDelayDays, 11);
  assert.equal(summary.rank.key, "medium");
});

test("early payments count as zero delay and missing history stays not rated", () => {
  const early = paymentRiskSummary(
    [{ dueDate: "2026-10-20", finalPaymentDate: "2026-10-10" }],
    DEFAULT_PAYMENT_RISK_SETTINGS,
    "2026-11-15",
  );
  assert.equal(early.averageDelayDays, 0);
  assert.equal(early.rank.key, "minimum");

  const empty = paymentRiskSummary(
    [],
    DEFAULT_PAYMENT_RISK_SETTINGS,
    "2026-11-15",
  );
  assert.equal(empty.averageDelayDays, null);
  assert.equal(empty.rank.key, "not_rated");
});

