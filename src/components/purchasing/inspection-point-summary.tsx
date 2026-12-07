import { numberFormatter } from "@/lib/formatters";
import type { inspectionAreaRecordingProgress, inspectionAreaSummary, inspectionProductSummary } from "@/lib/purchasing";

export function inspectionAreaProgressLabels({
  summary, initialRecorded, retestsPassed, needsCorrectionDetails,
}: Pick<ReturnType<typeof inspectionAreaRecordingProgress>, "summary" | "initialRecorded" | "retestsPassed" | "needsCorrectionDetails">) {
  const awaitingRetest = summary.failed - needsCorrectionDetails;
  return {
    initial: summary.total ? `${initialRecorded} of ${summary.total} initial checks recorded` : "No applicable initial checks",
    followUp: [
      awaitingRetest ? `${awaitingRetest} unresolved ${awaitingRetest === 1 ? "failure" : "failures"} awaiting retest` : "",
      needsCorrectionDetails ? `${needsCorrectionDetails} passing ${needsCorrectionDetails === 1 ? "retest needs" : "retests need"} correction details` : "",
      retestsPassed ? `${retestsPassed} ${retestsPassed === 1 ? "retest" : "retests"} passed` : "",
    ].filter(Boolean),
  };
}

export function InspectionPointCounts({ summary }: { summary: Pick<ReturnType<typeof inspectionAreaSummary>, "total" | "inspected" | "pending" | "passed" | "failed"> }) {
  return <>{numberFormatter.format(summary.total)} applicable points · {numberFormatter.format(summary.inspected)} completed · {numberFormatter.format(summary.pending)} pending · {numberFormatter.format(summary.passed)} passed · {numberFormatter.format(summary.failed)} failed</>;
}

export function InspectionProductResult({ summary }: { summary: ReturnType<typeof inspectionProductSummary> }) {
  return <strong className="inspection-report-result" data-result={summary.overall.toLowerCase()}>
    {summary.overall}{summary.incomplete ? " · Inspection incomplete" : ""}
  </strong>;
}
