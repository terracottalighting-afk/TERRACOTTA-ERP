import { effectivePointStatuses, inspectionApplicabilityUnconfirmed } from "./purchasing";
import { failureNeedsPhoto, type InspectionPlan } from "./inspection-requirements";
import type { FactoryInspectionRound } from "./factory-inspection-rounds";

export function inspectionFinalizationIssues(
  plan: InspectionPlan,
  rounds: FactoryInspectionRound[],
  sampledQuantity: number | null,
  imageRoundIds: Iterable<string>,
) {
  const statuses = effectivePointStatuses(rounds);
  const images = new Set(imageRoundIds);
  const missingSample = !sampledQuantity;
  const pending = Object.entries(plan).filter(([id, check]) => check.status === "required" && (!statuses.get(id) || statuses.get(id) === "na")).map(([id]) => id);
  const unconfirmed = Object.keys(plan).filter((id) => inspectionApplicabilityUnconfirmed(plan, id, statuses.get(id)));
  const unresolved = [
    ...[...statuses].filter(([, status]) => status === "fail").map(([id]) => id),
    ...rounds.filter((round) => round.pass_fail_status === "fail" && !round.inspection_point_id).map((round) => round.id),
  ];
  const missingPhotos = rounds.filter((round) => round.pass_fail_status === "fail" && failureNeedsPhoto(round) && !images.has(round.id));
  const noChecklist = Object.keys(plan).length === 0;
  const blocked = missingSample || noChecklist || pending.length > 0 || unconfirmed.length > 0 || unresolved.length > 0 || missingPhotos.length > 0;
  return { missingSample, pending, unconfirmed, unresolved, missingPhotos, noChecklist, blocked };
}
