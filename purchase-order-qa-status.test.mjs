import assert from "node:assert/strict";
import test from "node:test";
import { inspectionAreaRecordingProgress, inspectionAreaSummary, inspectionPointIssue, inspectionProductResultLabel, inspectionProductSummary, purchaseOrderLineQaStatuses } from "./src/lib/purchasing.ts";
import { failureNeedsPhoto, inspectionRequirement } from "./src/lib/inspection-requirements.ts";

const result = (lineId, pointId, status) => ({
  vendor_purchase_order_line_id: lineId,
  inspection_point_id: pointId,
  pass_fail_status: status,
});

test("integrated LED and dimming checks use recorded SKU specifications", () => {
  assert.equal(inspectionRequirement("闪烁 (LED Flicker)", { integratedLed: true }).status, "required");
  assert.equal(inspectionRequirement("闪烁 (LED Flicker)", { integratedLed: false }).status, "excluded");
  assert.equal(inspectionRequirement("闪烁 (LED Flicker)", {}).status, "unconfirmed");
  assert.equal(inspectionRequirement("Dimming Test", { integratedLed: true, dimmable: false }).status, "excluded");
  assert.equal(inspectionRequirement("Rod Diameter", { mountingType: "Chain Hung" }).status, "excluded");
  assert.equal(inspectionRequirement("Chain Length", { mountingType: "Chain Hung" }).status, "required");
});

test("LED area progress distinguishes required, excluded, and unconfirmed checks without hiding unfinished work", () => {
  const pointNames = { driver: "Driver", dimming: "Dimming Test" };
  const ids = Object.keys(pointNames);
  const plan = (facts) => Object.fromEntries(ids.map((id) => [id, inspectionRequirement(pointNames[id], facts, "LED Inspection")]));
  const progress = (facts, rounds = []) => inspectionAreaRecordingProgress(ids, rounds, plan(facts));
  const driverPass = result("line", "driver", "pass");
  const dimmingPass = result("line", "dimming", "pass");

  const unconfirmed = progress({});
  assert.equal(unconfirmed.status, "Applicability unconfirmed");
  assert.equal(unconfirmed.unconfirmedCount, 2);
  assert.equal(unconfirmed.summary.total, 0);
  assert.equal(progress({ integratedLed: false }).status, "Not applicable");

  const required = { integratedLed: true, dimmable: true };
  assert.equal(progress(required).status, "Pending");
  const underway = progress(required, [driverPass]);
  assert.equal(underway.status, "In progress");
  assert.equal(underway.summary.total, 2);
  assert.equal(underway.summary.pending, 1);
  assert.equal(progress(required, [driverPass, dimmingPass]).status, "Passed");

  const mixed = progress({ integratedLed: true }, [driverPass]);
  assert.equal(mixed.status, "Applicability unconfirmed");
  assert.equal(mixed.unconfirmedCount, 1);
  assert.equal(mixed.summary.total, 1);
  const unaudited = result("line", "dimming", "not_applicable");
  assert.equal(progress({ integratedLed: true }, [driverPass, unaudited]).status, "Applicability unconfirmed");
  assert.equal(progress({ integratedLed: true }, [driverPass, {
    ...unaudited, not_applicable_reason: "The approved specification confirms no dimming.",
  }]).status, "Passed");
});

test("audited not-applicable results leave required totals and cannot erase an earlier failure", () => {
  const plan = { a: { status: "required" }, b: { status: "excluded" }, c: { status: "unconfirmed" } };
  const recorded = [
    { ...result("line", "a", "not_applicable"), not_applicable_reason: "Mount is not present" },
    { ...result("line", "c", "not_applicable"), not_applicable_reason: "No LED in approved spec" },
  ];
  assert.equal(inspectionAreaSummary(["a", "b", "c"], recorded, plan).total, 0);
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a", "b", "c"], recorded, { line: plan }).get("line"), "pass");
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a", "b", "c"], recorded.slice(0, 1), { line: plan }).get("line"), "not_inspected");
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a", "b", "c"], [...recorded, result("line", "b", "fail")], { line: plan }).get("line"), "failed");
});

test("photo evidence is required for specified packing failures or a flagged round", () => {
  assert.equal(failureNeedsPhoto({ checkpoint_name: "纸箱跌落测试 (Carton Drop Test)", photo_required: false }), true);
  assert.equal(failureNeedsPhoto({ checkpoint_name: "Internal Packaging Secure", photo_required: false }), true);
  assert.equal(failureNeedsPhoto({ checkpoint_name: "Wire Length", photo_required: false }), false);
  assert.equal(failureNeedsPhoto({ checkpoint_name: "Wire Length", photo_required: true }), true);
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
  assert.deepEqual(summary, { total: 3, inspected: 1, pending: 2, passed: 1, failed: 0, overall: "Pending" });
});

test("inspection area fails on any failed point and passes only when complete", () => {
  assert.equal(inspectionAreaSummary(["a", "b"], [
    { inspection_point_id: "a", pass_fail_status: "fail" },
  ]).overall, "Failed");
  assert.deepEqual(inspectionAreaSummary(["a", "b"], [
    { inspection_point_id: "a", pass_fail_status: "pass" },
    { inspection_point_id: "b", pass_fail_status: "pass" },
  ]), { total: 2, inspected: 2, pending: 0, passed: 2, failed: 0, overall: "Pass" });
});

test("a pending retry preserves the failed status without double-counting the point", () => {
  const attempts = [
    { ...result("line", "a", "fail"), round_number: 1 },
    { ...result("line", "a", "na"), round_number: 2 },
  ];
  assert.deepEqual(inspectionAreaSummary(["a"], attempts), { total: 1, inspected: 1, pending: 0, passed: 0, failed: 1, overall: "Failed" });
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a"], attempts).get("line"), "failed");
});

test("area progress keeps initial checks separate from open failures and passing retests", () => {
  const ids = ["carton", "packaging", ...Array.from({ length: 9 }, (_, index) => `point-${index}`)];
  const initial = ids.map((id, index) => ({ ...result("line", id, index < 2 ? "fail" : "pass"), round_number: 1 }));
  const pending = ids.slice(0, 2).map((id) => ({ ...result("line", id, "na"), round_number: 2 }));
  const documentedPasses = pending.map((round) => ({
    ...round, pass_fail_status: "pass", corrective_action: "Packaging reinforced", responsible_person: "QA lead",
  }));

  const open = inspectionAreaRecordingProgress(ids, [...initial, ...pending]);
  assert.equal(open.initialRecorded, 11);
  assert.equal(open.summary.failed, 2);
  assert.equal(open.retestsPassed, 0);

  const partiallyResolved = inspectionAreaRecordingProgress(ids, [...initial, documentedPasses[0], {
    ...pending[1], pass_fail_status: "pass",
  }]);
  assert.equal(partiallyResolved.initialRecorded, 11);
  assert.equal(partiallyResolved.summary.failed, 1);
  assert.equal(partiallyResolved.retestsPassed, 1);
  assert.equal(partiallyResolved.needsCorrectionDetails, 1);

  const resolved = inspectionAreaRecordingProgress(ids, [...initial, ...documentedPasses]);
  assert.equal(resolved.initialRecorded, 11);
  assert.equal(resolved.summary.overall, "Pass");
  assert.equal(resolved.retestsPassed, 2);

  const untouched = inspectionAreaRecordingProgress(ids, []);
  assert.equal(untouched.initialRecorded, 0);
  assert.equal(untouched.summary.pending, 11);
  assert.equal(untouched.summary.overall, "Pending");
});

test("product counts distinguish failed points, pending points, and the recorded physical sample", () => {
  const areas = [
    inspectionAreaSummary(["a", "b"], [result("line", "a", "fail"), result("line", "b", "pass")]),
    inspectionAreaSummary(["c", "d"], [result("line", "c", "na")]),
  ];
  assert.deepEqual(inspectionProductSummary(areas, 1), {
    total: 4, inspected: 2, pending: 2, passed: 1, failed: 1, overall: "Failed", incomplete: true,
  });
  const completed = [inspectionAreaSummary(["a"], [result("line", "a", "pass")])];
  assert.deepEqual(inspectionProductSummary(completed, null), {
    total: 1, inspected: 1, pending: 0, passed: 1, failed: 0, overall: "Pass", incomplete: true,
  });
  assert.equal(inspectionProductSummary(completed, 1).incomplete, false);
});

test("the QA result requires finalization and has the same labels for the workspace and report", () => {
  const summary = { overall: "Pass" };
  const ready = { blocked: false, unresolved: [] };
  assert.equal(inspectionProductResultLabel(summary, ready, false), "Checklist passed · Ready to finalize");
  assert.equal(inspectionProductResultLabel(summary, ready, true), "QA Pass");
  assert.equal(inspectionProductResultLabel(summary, { ...ready, blocked: true }, false), "Inspection incomplete");
  assert.equal(inspectionProductResultLabel({ overall: "Failed" }, { blocked: true, unresolved: ["carton"] }, false), "Failed · Inspection incomplete");
  assert.equal(inspectionProductResultLabel({ overall: "Pending" }, { blocked: true, unresolved: ["legacy"] }, false), "Failed · Inspection incomplete");
});

test("a documented passing retest resolves earlier failures regardless of query order", () => {
  const attempts = [
    { ...result("line", "a", "pass"), round_number: 3, corrective_action: "Replaced wire", responsible_person: "QA lead" },
    { ...result("line", "a", "fail"), round_number: 1 },
    { ...result("line", "a", "fail"), round_number: 2 },
  ];
  assert.deepEqual(inspectionAreaSummary(["a"], attempts), { total: 1, inspected: 1, pending: 0, passed: 1, failed: 0, overall: "Pass" });
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a"], attempts).get("line"), "pass");
  const issue = inspectionPointIssue(attempts);
  assert.equal(issue.status, "Resolved");
  assert.equal(issue.firstFailure.pass_fail_status, "fail");
  assert.equal(issue.firstFailure.round_number, 1);
});

test("the responsible person and correction are required even for an existing passing retest", () => {
  const first = { ...result("line", "a", "fail"), round_number: 1 };
  const retest = { ...result("line", "a", "pass"), round_number: 2, corrective_action: "Replaced wire", responsible_person: " " };
  assert.equal(inspectionPointIssue([first, retest]).status, "Failed — awaiting correction");
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a"], [first, retest]).get("line"), "failed");
  assert.equal(inspectionPointIssue([first, { ...retest, pass_fail_status: "na", responsible_person: "QA lead" }]).status, "Retest pending");
  assert.equal(purchaseOrderLineQaStatuses(["line"], ["a"], [first, { ...retest, pass_fail_status: "na", responsible_person: "QA lead" }]).get("line"), "failed");
});

test("resolving all three failed points keeps QA incomplete while other checks are pending", () => {
  const failedPoints = ["Carton Drop Test", "Internal Packaging Secure", "Wire Length"];
  const points = [...failedPoints, "Other required check"];
  const originals = failedPoints.map((point) => ({
    ...result("line", point, "fail"), round_number: 1, actual_result: `Original failure for ${point}`,
  }));
  const retests = failedPoints.map((point) => ({
    ...result("line", point, "pass"), round_number: 2,
    corrective_action: `Correction for ${point}`, responsible_person: "QA lead",
  }));

  assert.equal(purchaseOrderLineQaStatuses(["line"], points, [...originals, ...retests.slice(0, 2)]).get("line"), "failed");
  const reloaded = JSON.parse(JSON.stringify([...originals, ...retests]));
  assert.deepEqual(inspectionAreaSummary(points, reloaded), {
    total: 4, inspected: 3, pending: 1, passed: 3, failed: 0, overall: "Pending",
  });
  assert.equal(purchaseOrderLineQaStatuses(["line"], points, reloaded).get("line"), "not_inspected");
  for (const original of originals) {
    const history = reloaded.filter((round) => round.inspection_point_id === original.inspection_point_id);
    const issue = inspectionPointIssue(history);
    assert.equal(issue.status, "Resolved");
    assert.deepEqual(issue.firstFailure, original);
  }
});
