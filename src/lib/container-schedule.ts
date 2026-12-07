export const containerScheduleColumns = "container_status, loaded_date, actual_loading_date, actual_vessel_departure_date, eta, arrival_date, warehouse_delivery_date";
export const warehouseReceiptDateLabel = "Our Warehouse Receipt Date";

export type ContainerScheduleField = "actual_loading_date" | "actual_vessel_departure_date" | "actual_arrival_date" | "expected_arrival_date";
type ReviewTarget = ContainerScheduleField | "receipt" | "loaded_milestone" | "status";

export type ContainerSchedule = {
  container_status: string;
  loaded_date: string | null;
  actual_loading_date: string | null;
  actual_vessel_departure_date: string | null;
  eta: string | null;
  arrival_date: string | null;
  // Set by destination warehouse receiving, independently of vendor loading and ocean milestones.
  warehouse_delivery_date: string | null;
};

const businessDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const deliveredStatuses = new Set(["delivered", "delivered_with_exceptions"]);
const transitStatuses = new Set(["on_water", "in_transit"]);

export function completedWarehouseReceivingLabel(status: string, completedAt: string | null) {
  if (!completedAt) return undefined;
  if (status === "delivered") return "Warehouse Receiving Complete";
  if (status === "delivered_with_exceptions") return "Warehouse Receiving Complete with Exceptions";
}

export function containerScheduleSummary(container: ContainerSchedule, today = businessDate.format(new Date())) {
  const {
    container_status: status, loaded_date: loaded, actual_loading_date: actualLoading,
    actual_vessel_departure_date: departed, eta, arrival_date: arrived, warehouse_delivery_date: delivered,
  } = container;
  const markedDelivered = deliveredStatuses.has(status);
  const receiptBeforeDeparture = Boolean(delivered && departed && delivered < departed);
  const hasActualMilestone = markedDelivered || Boolean(delivered || arrived);
  const showExpected = !markedDelivered && !delivered && (!arrived || transitStatuses.has(status));
  const primary = showExpected
    ? { label: "Expected Arrival", date: eta }
    : delivered
      ? { label: warehouseReceiptDateLabel, date: delivered }
      : arrived
        ? { label: "Actual Port Arrival", date: arrived }
        : { label: warehouseReceiptDateLabel, date: null };
  const warnings: { message: string; targets: ReviewTarget[] }[] = [];
  const flag = (message: string, ...targets: ReviewTarget[]) => warnings.push({ message, targets });

  if (receiptBeforeDeparture) flag(`Our warehouse receipt (${delivered}) is dated before actual vessel departure (${departed}). Compare the carrier record with the posted receipt.`, "actual_vessel_departure_date", "receipt");
  if (markedDelivered && !delivered) flag("The container is marked Delivered without a receipt date at our warehouse.", "receipt", "status");
  if (delivered && !markedDelivered && status !== "closed") flag(`Our warehouse receipt (${delivered}) is recorded, but the container status is not Delivered.`, "receipt", "status");
  if (arrived && transitStatuses.has(status)) flag(`Actual port arrival (${arrived}) is recorded while the container is still marked in transit.`, "actual_arrival_date", "status");
  if (eta && eta > today && hasActualMilestone) {
    const milestone = delivered ? `our warehouse receipt (${delivered})` : arrived ? `actual port arrival (${arrived})` : "the Delivered status";
    flag(`The historical arrival estimate (${eta}) is still in the future despite ${milestone}. Check the original estimate against the booking record.`, "expected_arrival_date");
  }
  if (eta && eta < today && !hasActualMilestone && !["draft", "booked", "cancelled", "closed"].includes(status)) {
    flag(`Expected arrival (${eta}) has passed and no actual port arrival or warehouse receipt date is recorded.`, "expected_arrival_date", "actual_arrival_date", "receipt");
  }
  const actualDates = [
    ["Recorded Loaded milestone", loaded, "loaded_milestone"], ["Actual loading date", actualLoading, "actual_loading_date"],
    ["Actual vessel departure", departed, "actual_vessel_departure_date"], ["Actual port arrival", arrived, "actual_arrival_date"],
    [warehouseReceiptDateLabel, delivered, "receipt"],
  ] as const;
  for (const [label, date, target] of actualDates) {
    if (date && date > today) flag(`${label} (${date}) is in the future.`, target);
  }
  if (loaded && actualLoading && actualLoading > loaded) flag(`Actual loading (${actualLoading}) is dated after the recorded Loaded milestone (${loaded}). The milestone is the date the ERP recorded the status change.`, "actual_loading_date", "loaded_milestone");
  if (actualLoading && departed && departed < actualLoading) flag(`Actual vessel departure (${departed}) is dated before actual loading (${actualLoading}).`, "actual_vessel_departure_date", "actual_loading_date");
  if (departed && arrived && arrived < departed) flag(`Actual port arrival (${arrived}) is dated before actual vessel departure (${departed}).`, "actual_arrival_date", "actual_vessel_departure_date");
  if (delivered && arrived && delivered < arrived) flag(`Our warehouse receipt (${delivered}) is dated before actual port arrival (${arrived}).`, "receipt", "actual_arrival_date");
  if (delivered && loaded && delivered < loaded) flag(`Our warehouse receipt (${delivered}) is dated before the recorded Loaded milestone (${loaded}).`, "receipt", "loaded_milestone");

  return { primary, historicalEta: hasActualMilestone && !showExpected, receiptBeforeDeparture, warnings };
}
