import assert from "node:assert/strict";
import test from "node:test";
import { inspectionAreaSummary, purchaseOrderLineQaStatuses } from "./src/lib/purchasing.ts";

const result = (lineId, pointId, status) => ({
  vendor_purchase_order_line_id: lineId,
  inspection_point_id: pointId,
  pass_fail_status: status,
});

test("an uninspected or partially inspected PO line is not inspected", () => {
  assert.equal(purchaseOrderLineQaStatuses(["line"], [], []).get("line"), "not_inspected");
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a", "b"], [result("line", "a", "pass")]).get("line"), "not_inspected");
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a"], [result("line", "a", "na")]).get("line"), "not_inspected");
});

test("a PO line passes only when every active checkpoint passes", () => {
  const statuses = purchaseOrderLineQaStatuses(["line", "other"], ["a", "b"], [
    result("line", "a", "pass"), result("line", "b", "pass"), result("other", "a", "pass"),
  ]);
  assert.equal(statuses.get("line"), "pass");
  assert.equal(statuses.get("other"), "not_inspected");
});

test("any failed active checkpoint fails the PO line", () => {
  const statuses = purchaseOrderLineQaStatuses(["line"], ["a", "b"], [
    result("line", "a", "fail"), result("line", "inactive", "pass"),
  ]);
  assert.equal(statuses.get("line"), "failed");
});

test("inspection area counts only saved PASS and FAIL results", () => {
  const summary = inspectionAreaSummary(["a", "b", "c"], [
    { inspection_point_id: "a", pass_fail_status: "pass" },
    { inspection_point_id: "b", pass_fail_status: "na" },
    { inspection_point_id: "other", pass_fail_status: "fail" },
  ]);
  assert.deepEqual(summary, { total: 3, inspected: 1, passed: 1, failed: 0, overall: "Pending" });
});

test("inspection area fails on any failed point and passes only when complete", () => {
  assert.equal(inspectionAreaSummary(["a", "b"], [
    { inspection_point_id: "a", pass_fail_status: "fail" },
  ]).overall, "Failed");
  assert.deepEqual(inspectionAreaSummary(["a", "b"], [
    { inspection_point_id: "a", pass_fail_status: "pass" },
    { inspection_point_id: "b", pass_fail_status: "pass" },
  ]), { total: 2, inspected: 2, passed: 2, failed: 0, overall: "Pass" });
});

test("a pending retry preserves the failed status without double-counting the point", () => {
  const attempts = [
    { ...result("line", "a", "fail"), round_number: 1 },
    { ...result("line", "a", "na"), round_number: 2 },
  ];
  assert.deepEqual(inspectionAreaSummary(["a"], attempts), { total: 1, inspected: 1, passed: 0, failed: 1, overall: "Failed" });
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a"], attempts).get("line"), "failed");
});

test("a passing retry supersedes earlier failures regardless of query order", () => {
  const attempts = [
    { ...result("line", "a", "pass"), round_number: 3 },
    { ...result("line", "a", "fail"), round_number: 1 },
    { ...result("line", "a", "fail"), round_number: 2 },
  ];
  assert.deepEqual(inspectionAreaSummary(["a"], attempts), { total: 1, inspected: 1, passed: 1, failed: 0, overall: "Pass" });
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a"], attempts).get("line"), "pass");
});
