import assert from "node:assert/strict";
import test from "node:test";
import {
  buildProductPerformanceSummary,
  creditedPieces,
  inclusiveDays,
  productPerformanceRange,
} from "./src/lib/product-performance.ts";

test("one year is the default and custom periods validate dates", () => {
  assert.deepEqual(productPerformanceRange(undefined, undefined, undefined, "2026-10-25"), {
    period: "1y", from: "2025-10-26", to: "2026-10-25", error: null,
  });
  assert.equal(productPerformanceRange("custom", "2026-02-30", "2026-03-31", "2026-10-25").error, "Enter both dates for a custom period.");
  assert.equal(productPerformanceRange("custom", "2026-04-02", "2026-04-01", "2026-10-25").error, "Start date must be on or before end date.");
  assert.equal(inclusiveDays("2024-02-28", "2024-03-01"), 3);
});

test("net pieces and dollars deduct return credits; non-return credits deduct only dollars", () => {
  const report = buildProductPerformanceSummary([
    { kind: "sale", amount: 500, pieces: 5, territory: "East", accountType: "Stocking Dealer", primaryShowroom: true },
    { kind: "sale", amount: 300, pieces: 3, territory: "West", accountType: "Designer", primaryShowroom: false },
    { kind: "credit", amount: -100, pieces: -1, territory: "East", accountType: "Stocking Dealer", primaryShowroom: true },
    { kind: "credit", amount: -25, pieces: 0, territory: "West", accountType: "Designer", primaryShowroom: false },
  ], "2026-01-01", "2026-01-31");
  assert.deepEqual(report.net, { amount: 675, pieces: 7 });
  assert.deepEqual(report.credits, { amount: 125, pieces: 1 });
  assert.equal(report.daysPerPiece, 31 / 7);
  assert.deepEqual(report.territories.map((row) => [row.label, row.amount, row.pieces]), [["East", 400, 4], ["West", 275, 3]]);
  assert.deepEqual(report.showrooms.map((row) => [row.label, row.amount]), [["Primary showroom", 400], ["Non-primary showroom", 275]]);
  assert.equal(Math.round(report.accountTypes.reduce((sum, row) => sum + (row.amountPercent ?? 0), 0)), 100);
});

test("no net pieces leaves the sales index undefined", () => {
  const report = buildProductPerformanceSummary([
    { kind: "sale", amount: 100, pieces: 1, territory: "East", accountType: "Dealer", primaryShowroom: false },
    { kind: "credit", amount: -100, pieces: -1, territory: "East", accountType: "Dealer", primaryShowroom: false },
  ], "2026-01-01", "2026-01-31");
  assert.equal(report.daysPerPiece, null);
  assert.equal(report.territories[0].amountPercent, null);
});

test("calendar days per net piece uses the inclusive length of each selected period", () => {
  const sales = [{ kind: "sale", amount: 400, pieces: 4, territory: "East", accountType: "Dealer", primaryShowroom: false }];
  for (const [period, days] of [["1y", 365], ["3m", 91]]) {
    const { from, to } = productPerformanceRange(period, undefined, undefined, "2026-12-05");
    assert.equal(buildProductPerformanceSummary(sales, from, to).daysPerPiece, days / 4);
  }
  assert.equal(buildProductPerformanceSummary(sales, "2024-02-28", "2024-03-01").daysPerPiece, 3 / 4);
});

test("RGA defect credits reverse pieces while price-only credits do not", () => {
  assert.equal(creditedPieces("defect", "rga-line-id", 2), 2);
  assert.equal(creditedPieces("return", null, 1), 1);
  assert.equal(creditedPieces("adjustment", null, 1), 0);
});
