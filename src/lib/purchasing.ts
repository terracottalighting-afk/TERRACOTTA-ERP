export const DEFAULT_IMPORT_TARIFF_RATE_PERCENT = 39;
export const DEFAULT_VENDOR_PRODUCTION_COMMITMENT = "By accepting this purchase order, the vendor confirms its commitment to complete production by the stated Expected Ready Date. Delays may be subject to a late-performance charge of up to 1% of the applicable purchase-order value for each day of delay, subject to the agreed terms between Terracotta Designs / Kanova & Co. and the vendor.";
export const DEFAULT_CONTAINER_STATUSES = ["Draft", "Booked", "Loaded", "On Water", "Customs Clear", "Arrived at Port", "Delivered", "Delivered with Exceptions", "Cancelled"];

export type PurchaseOrderQaStatus = "not_inspected" | "pass" | "failed";

type InspectionPointResult = {
  inspection_point_id: string | null;
  pass_fail_status: string;
  round_number?: number | null;
  corrective_action?: string | null;
  responsible_person?: string | null;
  not_applicable_reason?: string | null;
};

export function hasInspectionCorrection(round: InspectionPointResult | undefined) {
  return Boolean(round?.corrective_action?.trim() && round?.responsible_person?.trim());
}

export function inspectionPointIssue<T extends InspectionPointResult>(rounds: T[]) {
  const sorted = [...rounds].sort((a, b) => (a.round_number ?? 1) - (b.round_number ?? 1));
  const firstFailure = sorted.find((round) => round.pass_fail_status === "fail");
  if (!firstFailure) return null;
  const latestFailure = sorted.filter((round) => round.pass_fail_status === "fail").at(-1)!;
  const latestRound = sorted.at(-1);
  const retest = latestRound !== latestFailure ? latestRound : undefined;
  const passed = retest?.pass_fail_status === "pass";
  const correctionRecorded = hasInspectionCorrection(retest);
  const resolved = passed && correctionRecorded;
  const status = resolved ? "Resolved" : correctionRecorded ? "Retest pending" : "Failed — awaiting correction";
  return { firstFailure, latestFailure, retest, passed, correctionRecorded, resolved, status };
}

export function effectivePointStatuses(results: InspectionPointResult[]) {
  const byPoint = new Map<string, InspectionPointResult[]>();
  for (const result of results) {
    if (!result.inspection_point_id) continue;
    const rounds = byPoint.get(result.inspection_point_id) ?? [];
    rounds.push(result);
    byPoint.set(result.inspection_point_id, rounds);
  }
  return new Map([...byPoint].map(([id, rounds]) => {
    const issue = inspectionPointIssue(rounds);
    return [id, issue ? issue.resolved ? "pass" : "fail"
      : rounds.some((round) => round.pass_fail_status === "pass") ? "pass"
        : rounds.some((round) => round.pass_fail_status === "not_applicable" && round.not_applicable_reason?.trim()) ? "not_applicable" : "na"];
  }));
}

export function inspectionApplicabilityUnconfirmed(plan: InspectionPlan | undefined, pointId: string, effectiveStatus?: string) {
  return plan?.[pointId]?.status === "unconfirmed" && effectiveStatus !== "not_applicable";
}

function inspectionAreaPointStatuses(pointIds: string[], effective: ReturnType<typeof effectivePointStatuses>, plan?: InspectionPlan) {
  return pointIds.flatMap((id) => {
    const status = effective.get(id);
    const applicable = status === "fail" || !plan || plan[id]?.status === "required";
    return applicable && status !== "not_applicable" ? [{ id, status }] : [];
  });
}

function summarizeInspectionArea(points: ReturnType<typeof inspectionAreaPointStatuses>) {
  const passed = points.filter(({ status }) => status === "pass").length;
  const failed = points.filter(({ status }) => status === "fail").length;
  const inspected = passed + failed;
  const total = points.length;
  const overall = failed ? "Failed" : total > 0 && inspected === total ? "Pass" : "Pending";
  return { total, inspected, pending: total - inspected, passed, failed, overall };
}

export function inspectionAreaSummary(pointIds: string[], results: InspectionPointResult[], plan?: InspectionPlan) {
  return summarizeInspectionArea(inspectionAreaPointStatuses(pointIds, effectivePointStatuses(results), plan));
}

export function inspectionAreaRecordingProgress(pointIds: string[], results: InspectionPointResult[], plan?: InspectionPlan) {
  const effective = effectivePointStatuses(results);
  const points = inspectionAreaPointStatuses(pointIds, effective, plan);
  const summary = summarizeInspectionArea(points);
  const initialResults = new Set(results.filter((round) => (round.round_number ?? 1) === 1 &&
    (round.pass_fail_status === "pass" || round.pass_fail_status === "fail")).map((round) => round.inspection_point_id));
  const failureHistory = new Set(results.filter((round) => round.pass_fail_status === "fail").map((round) => round.inspection_point_id));
  const initialRecorded = points.filter(({ id }) => initialResults.has(id)).length;
  const unconfirmedCount = pointIds.filter((id) => inspectionApplicabilityUnconfirmed(plan, id, effective.get(id))).length;
  const status = summary.failed ? "Action needed" : unconfirmedCount ? "Applicability unconfirmed" :
    summary.total === 0 ? "Not applicable" : summary.overall === "Pass" && initialRecorded === summary.total ? "Passed" :
      initialRecorded ? "In progress" : "Pending";
  return {
    summary,
    initialRecorded,
    status,
    unconfirmedCount,
    retestsPassed: points.filter(({ id, status }) => status === "pass" && failureHistory.has(id)).length,
    needsCorrectionDetails: points.filter(({ id, status }) => status === "fail" &&
      inspectionPointIssue(results.filter((round) => round.inspection_point_id === id))?.passed).length,
  };
}

export function inspectionProductSummary(areas: ReturnType<typeof inspectionAreaSummary>[], sampledQuantity: number | null) {
  const counts = areas.reduce((sum, area) => ({
    total: sum.total + area.total,
    inspected: sum.inspected + area.inspected,
    pending: sum.pending + area.pending,
    passed: sum.passed + area.passed,
    failed: sum.failed + area.failed,
  }), { total: 0, inspected: 0, pending: 0, passed: 0, failed: 0 });
  const overall = counts.failed > 0 ? "Failed" : counts.total > 0 && counts.pending === 0 ? "Pass" : "Pending";
  const incomplete = sampledQuantity === null || counts.total === 0 || counts.pending > 0;
  return { ...counts, overall, incomplete };
}

export function inspectionProductResultLabel(
  summary: Pick<ReturnType<typeof inspectionProductSummary>, "overall">,
  readiness: { blocked: boolean; unresolved: readonly string[] },
  finalized: boolean,
) {
  if (summary.overall === "Failed" || readiness.unresolved.length) return "Failed · Inspection incomplete";
  if (summary.overall !== "Pass" || readiness.blocked) return "Inspection incomplete";
  return finalized ? "QA Pass" : "Checklist passed · Ready to finalize";
}

export function purchaseOrderLineQaStatuses(
  lineIds: string[],
  pointIds: string[],
  results: (InspectionPointResult & { vendor_purchase_order_line_id: string | null })[],
  plans?: Record<string, InspectionPlan>,
): Map<string, PurchaseOrderQaStatus> {
  const resultsByLine = new Map<string, InspectionPointResult[]>();
  for (const result of results) {
    if (!result.vendor_purchase_order_line_id) continue;
    const lineResults = resultsByLine.get(result.vendor_purchase_order_line_id) ?? [];
    lineResults.push(result);
    resultsByLine.set(result.vendor_purchase_order_line_id, lineResults);
  }
  return new Map(lineIds.map((lineId) => {
    const lineResults = effectivePointStatuses(resultsByLine.get(lineId) ?? []);
    const plan = plans?.[lineId];
    const requirementsMet = pointIds.length > 0 && pointIds.every((pointId) => {
      const result = lineResults.get(pointId);
      if (result === "not_applicable") return true;
      const requirement = plan?.[pointId]?.status;
      return plan && (!requirement || requirement === "excluded") ? true : requirement !== "unconfirmed" && result === "pass";
    });
    const status: PurchaseOrderQaStatus = [...lineResults.values()].includes("fail")
      ? "failed"
      : requirementsMet
        ? "pass"
        : "not_inspected";
    return [lineId, status];
  }));
}

export function factoryInspectionStatus(statuses: Iterable<PurchaseOrderQaStatus>, results: InspectionPointResult[]) {
  const lines = [...statuses];
  if (lines.includes("failed")) return "failed";
  if (lines.length > 0 && lines.every((status) => status === "pass")) return "passed";
  return results.some((result) => ["pass", "fail", "not_applicable"].includes(result.pass_fail_status)) ? "partial" : "draft";
}

export type ContainerStatusOption = { code: string; label: string };

export function containerStatusCode(value: string) {
  const code = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (code === "customs_clear") return "customs_cleared";
  if (code === "arrived_at_port") return "arrived";
  return code;
}

export function configuredContainerStatusOptions(value: unknown): ContainerStatusOption[] {
  const labels = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : DEFAULT_CONTAINER_STATUSES;
  const options = labels.map((label) => label.trim()).filter(Boolean).map((label) => ({ code: containerStatusCode(label), label })).filter((option) => option.code);
  const unique = options.filter((option, index) => options.findIndex((candidate) => candidate.code === option.code) === index);
  if (!unique.length) return configuredContainerStatusOptions(DEFAULT_CONTAINER_STATUSES);
  const onWaterIndex = unique.findIndex((option) => option.code === "on_water");
  if (onWaterIndex >= 0) {
    const otherStatuses = unique.filter((option) => !["customs_cleared", "arrived", "delivered", "delivered_with_exceptions", "cancelled"].includes(option.code));
    const splitIndex = otherStatuses.findIndex((option) => option.code === "on_water") + 1;
    const beforeOnWater = otherStatuses.slice(0, splitIndex);
    const afterOnWater = otherStatuses.slice(splitIndex);
    return [...beforeOnWater, { code: "customs_cleared", label: "Customs Clear" }, { code: "arrived", label: "Arrived at Port" }, ...afterOnWater, { code: "delivered", label: "Delivered" }, { code: "delivered_with_exceptions", label: "Delivered with Exceptions" }, { code: "cancelled", label: "Cancelled" }];
  }
  return unique;
}

export function availableContainerStatusOptions(options: ContainerStatusOption[], currentCode: string): ContainerStatusOption[] {
  if (["partially_received", "delivered", "delivered_with_exceptions", "cancelled"].includes(currentCode)) return [];
  const currentIndex = options.findIndex((option) => option.code === currentCode);
  return options.filter((option, index) => !["delivered", "delivered_with_exceptions"].includes(option.code) && (option.code === "cancelled" || index > currentIndex));
}

export function expectedImportTariff(subtotal: number, tariffRatePercent = DEFAULT_IMPORT_TARIFF_RATE_PERCENT) {
  return Math.round(subtotal * (tariffRatePercent / 100) * 100) / 100;
}
import type { InspectionPlan } from "./inspection-requirements";
