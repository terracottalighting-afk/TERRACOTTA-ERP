export const DEFAULT_IMPORT_TARIFF_RATE_PERCENT = 39;
export const DEFAULT_VENDOR_PRODUCTION_COMMITMENT = "By accepting this purchase order, the vendor confirms its commitment to complete production by the stated Expected Ready Date. Delays may be subject to a late-performance charge of up to 1% of the applicable purchase-order value for each day of delay, subject to the agreed terms between Terracotta Designs / Kanova & Co. and the vendor.";
export const DEFAULT_CONTAINER_STATUSES = ["Draft", "Booked", "Loaded", "On Water", "Customs Clear", "Arrived at Port", "Delivered", "Delivered with Exceptions", "Cancelled"];

export type PurchaseOrderQaStatus = "not_inspected" | "pass" | "failed";

type InspectionPointResult = { inspection_point_id: string | null; pass_fail_status: string; round_number?: number | null };

export function latestCompletedPointResults<T extends InspectionPointResult>(results: T[]): Map<string, T> {
  const latest = new Map<string, T>();
  for (const result of results) {
    if (!result.inspection_point_id || (result.pass_fail_status !== "pass" && result.pass_fail_status !== "fail")) continue;
    const previous = latest.get(result.inspection_point_id);
    if (!previous || (result.round_number ?? 1) > (previous.round_number ?? 1)) latest.set(result.inspection_point_id, result);
  }
  return latest;
}

export function inspectionAreaSummary(
  pointIds: string[],
  results: InspectionPointResult[],
) {
  const latest = latestCompletedPointResults(results);
  const statuses = pointIds.map((pointId) => latest.get(pointId)?.pass_fail_status);
  const passed = statuses.filter((status) => status === "pass").length;
  const failed = statuses.filter((status) => status === "fail").length;
  const inspected = passed + failed;
  const overall = failed ? "Failed" : pointIds.length > 0 && inspected === pointIds.length ? "Pass" : "Pending";
  return { total: pointIds.length, inspected, passed, failed, overall };
}

export function purchaseOrderLineQaStatuses(
  lineIds: string[],
  pointIds: string[],
  results: (InspectionPointResult & { vendor_purchase_order_line_id: string | null })[],
): Map<string, PurchaseOrderQaStatus> {
  const requiredPoints = new Set(pointIds);
  const resultsByLine = new Map<string, Map<string, InspectionPointResult>>();
  for (const result of results) {
    if (!result.vendor_purchase_order_line_id || !result.inspection_point_id || !requiredPoints.has(result.inspection_point_id) || (result.pass_fail_status !== "pass" && result.pass_fail_status !== "fail")) continue;
    const lineResults = resultsByLine.get(result.vendor_purchase_order_line_id) ?? new Map<string, InspectionPointResult>();
    const previous = lineResults.get(result.inspection_point_id);
    if (!previous || (result.round_number ?? 1) > (previous.round_number ?? 1)) lineResults.set(result.inspection_point_id, result);
    resultsByLine.set(result.vendor_purchase_order_line_id, lineResults);
  }
  return new Map(lineIds.map((lineId) => {
    const lineResults = resultsByLine.get(lineId);
    const status: PurchaseOrderQaStatus = [...requiredPoints].some((pointId) => lineResults?.get(pointId)?.pass_fail_status === "fail")
      ? "failed"
      : requiredPoints.size > 0 && [...requiredPoints].every((pointId) => lineResults?.get(pointId)?.pass_fail_status === "pass")
        ? "pass"
        : "not_inspected";
    return [lineId, status];
  }));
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
