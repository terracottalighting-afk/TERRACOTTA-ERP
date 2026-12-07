import { numberFormatter } from "@/lib/formatters";
import type { ShipmentPickProgress } from "./shipment-allocation-validation";

export function ShipmentPickProgressText({ progress, emptyLabel, limit = Infinity, plannedSets, confirmed = false }: {
  progress: ShipmentPickProgress;
  emptyLabel: string;
  limit?: number;
  plannedSets?: number;
  confirmed?: boolean;
}) {
  if (!progress.hasPicks) return <>{emptyLabel}</>;
  const quantity = numberFormatter.format(progress.completeSets);
  const status = confirmed ? "physically confirmed" : "planned";
  return <>
    {progress.completeSets > limit ? "Check planned quantity" : progress.completeSets > 0 ? (
      progress.boxes.length > 1 ? `${quantity} complete ${progress.completeSets === 1 ? "set" : "sets"} ${status}` : `${quantity} ${status}`
    ) : null}
    {progress.incomplete || (progress.boxes.length > 1 && plannedSets != null && progress.completeSets < plannedSets) ? <span className="shipment-pick-box-progress">
      {progress.boxes.map((box, i) => <span key={i}>{i > 0 ? " · " : ""}{box.label}: {numberFormatter.format(box.quantity)} ${status}</span>)}
    </span> : null}
  </>;
}
