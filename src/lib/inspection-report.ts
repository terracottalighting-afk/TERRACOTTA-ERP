import { createHash } from "node:crypto";
import { inspectionAreaRecordingProgress, inspectionPointIssue, inspectionProductSummary } from "@/lib/purchasing";
import { missingInspectionColumn, readFactoryInspectionEvidence, readFactoryInspectionRounds, type FactoryInspectionRound } from "@/lib/factory-inspection-rounds";
import { failureNeedsPhoto } from "@/lib/inspection-requirements";
import { inspectionPointsWithAreas, readInspectionPlans, readInspectionProducts } from "@/lib/inspection-sku-data";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type InspectionReportPoint = {
  id: string;
  round: number;
  name: string;
  expected: string | null;
  observed: string | null;
  status: "PASS" | "FAIL" | "Pending" | "Not applicable" | "Applicability unconfirmed";
};

export type InspectionReportIssue = {
  id: string;
  area: string;
  point: string;
  failedRound: number;
  observation: string | null;
  correctiveAction: string | null;
  responsiblePerson: string | null;
  retestStatus: string;
  evidence: { round: number; missingRequired: boolean; files: string[]; unavailable: boolean }[];
};

export type InspectionReport = {
  inspectionNumber: string;
  vendorName: string;
  poNumber: string;
  purchaseOrderId: string;
  lineId: string;
  sku: string;
  productName: string;
  orderedQuantity: number;
  sampledQuantity: number | null;
  inspectionDate: string | null;
  finalizedAt: string | null;
  summary: ReturnType<typeof inspectionProductSummary>;
  issues: InspectionReportIssue[];
  areas: (Omit<ReturnType<typeof inspectionAreaRecordingProgress>, "status"> & {
    id: string;
    name: string;
    status: ReturnType<typeof inspectionAreaRecordingProgress>["status"] | "Recorded history";
    points: InspectionReportPoint[];
  })[];
};

export type OverallInspectionReport = {
  vendorName: string;
  poNumber: string;
  purchaseOrderId: string;
  inspectionDate: string | null;
  inspectedSkuCount: number;
  notInspectedSkuCount: number;
  products: {
    lineId: string;
    sku: string;
    productName: string;
    orderedQuantity: number;
    sampledQuantity: number | null;
    summary: InspectionReport["summary"];
    areas: Pick<InspectionReport["areas"][number], "id" | "name" | "summary">[];
  }[];
};

export function inspectionReportRevision(report: InspectionReport) {
  return createHash("sha256").update(JSON.stringify(report)).digest("hex");
}

export async function getOverallInspectionReport(purchaseOrderId: string): Promise<OverallInspectionReport | null> {
  const supabase = createSupabaseUntypedAdminClient();
  const [{ data: order, error: orderError }, { count: totalSkuCount, error: linesError }, { data: inspections, error: inspectionError }] = await Promise.all([
    supabase.from("vendor_purchase_order").select("id, vendor_po_number, vendor_name_snapshot").eq("id", purchaseOrderId).maybeSingle(),
    supabase.from("vendor_purchase_order_line").select("id", { count: "exact", head: true }).eq("vendor_purchase_order_id", purchaseOrderId),
    supabase.from("factory_inspection").select("id, inspection_date").eq("vendor_purchase_order_id", purchaseOrderId).order("created_at", { ascending: false }).limit(1),
  ]);
  const queryError = orderError ?? linesError ?? inspectionError;
  if (queryError) throw new Error(queryError.message);
  if (!order) return null;
  const inspection = inspections?.[0];
  let reports: InspectionReport[] = [];
  if (inspection) {
    const { data: selectedProducts, error: productsError } = await supabase.from("factory_inspection_product")
      .select("vendor_purchase_order_line_id").eq("factory_inspection_id", inspection.id).order("added_at");
    if (productsError) throw new Error(productsError.message);
    const lineIds = (selectedProducts ?? []).map((product) => product.vendor_purchase_order_line_id);
    reports = (await Promise.all(lineIds.map((lineId) => getInspectionReport(purchaseOrderId, lineId, { includeIssues: false })))).filter((report): report is InspectionReport => Boolean(report));
  }
  const products: OverallInspectionReport["products"] = reports.map((report) => ({
      lineId: report.lineId,
      sku: report.sku,
      productName: report.productName,
      orderedQuantity: report.orderedQuantity,
      sampledQuantity: report.sampledQuantity,
      summary: report.summary,
      areas: report.areas.map(({ id, name, summary }) => ({ id, name, summary })),
  }));
  const inspectedSkuCount = products.filter((product) => product.summary.inspected > 0).length;
  return {
    vendorName: order.vendor_name_snapshot,
    poNumber: order.vendor_po_number,
    purchaseOrderId,
    inspectionDate: inspection?.inspection_date ?? null,
    inspectedSkuCount,
    notInspectedSkuCount: Math.max(0, Number(totalSkuCount ?? 0) - inspectedSkuCount),
    products,
  };
}

export async function getInspectionReport(purchaseOrderId: string, lineId: string, { includeIssues = true } = {}): Promise<InspectionReport | null> {
  const supabase = createSupabaseUntypedAdminClient();
  const [{ data: order, error: orderError }, { data: line, error: lineError }, { data: inspections, error: inspectionError }] = await Promise.all([
    supabase.from("vendor_purchase_order").select("id, vendor_po_number, vendor_name_snapshot").eq("id", purchaseOrderId).maybeSingle(),
    supabase.from("vendor_purchase_order_line").select("id, product_id, product_sku_snapshot, product_name_snapshot, quantity_ordered").eq("id", lineId).eq("vendor_purchase_order_id", purchaseOrderId).maybeSingle(),
    supabase.from("factory_inspection").select("id, inspection_number, inspection_date").eq("vendor_purchase_order_id", purchaseOrderId).order("created_at", { ascending: false }).limit(1),
  ]);
  const queryError = orderError ?? lineError ?? inspectionError;
  if (queryError) throw new Error(queryError.message);
  const inspection = inspections?.[0];
  if (!order || !line || !inspection) return null;

  const [{ data: areas, error: areasError }, { data: points, error: pointsError }, { data: results, error: resultsError }] = await Promise.all([
    supabase.from("factory_inspection_area_setting").select("id, area_name, is_active").order("sort_order").order("area_name"),
    supabase.from("factory_inspection_point_setting").select("id, area_id, point_name, expected_result, is_active").order("sort_order").order("point_name"),
    readFactoryInspectionRounds(inspection.id, [lineId]),
  ]);
  const reportResults = results;
  const detailError = areasError ?? pointsError ?? resultsError;
  if (detailError) throw new Error(detailError.message);
  const productResult = await supabase.from("factory_inspection_product").select("id, sampled_quantity, inspection_date").eq("factory_inspection_id", inspection.id).eq("vendor_purchase_order_line_id", lineId).maybeSingle();
  let product: { id: string; sampled_quantity: number | null; inspection_date: string | null } | null = productResult.data;
  if (productResult.error && ["42703", "PGRST204"].includes(productResult.error.code)) {
    const fallback = await supabase.from("factory_inspection_product").select("id, sampled_quantity").eq("factory_inspection_id", inspection.id).eq("vendor_purchase_order_line_id", lineId).maybeSingle();
    if (fallback.error && !["42703", "PGRST204"].includes(fallback.error.code)) throw new Error(fallback.error.message);
    if (fallback.error) {
      const oldestSchema = await supabase.from("factory_inspection_product").select("id").eq("factory_inspection_id", inspection.id).eq("vendor_purchase_order_line_id", lineId).maybeSingle();
      if (oldestSchema.error) throw new Error(oldestSchema.error.message);
      product = oldestSchema.data ? { id: oldestSchema.data.id, sampled_quantity: null, inspection_date: inspection.inspection_date } : null;
    } else {
      product = fallback.data ? { ...fallback.data, inspection_date: inspection.inspection_date } : null;
    }
  } else if (productResult.error) throw new Error(productResult.error.message);
  if (!product) return null;
  const finalizedProducts = await readInspectionProducts(inspection.id);
  if (finalizedProducts.error && !missingInspectionColumn(finalizedProducts.error.code)) {
    throw new Error(finalizedProducts.error.message);
  }
  const finalization = finalizedProducts.data?.find((row) => row.vendor_purchase_order_line_id === lineId);
  const areaIds = new Set((areas ?? []).filter((area) => area.is_active).map((area) => area.id));
  const plans = await readInspectionPlans([line], inspectionPointsWithAreas((points ?? []).filter((point) => point.is_active && areaIds.has(point.area_id)), areas ?? []), finalizedProducts.data ?? []);
  const plan = plans[lineId];
  const roundsByPoint = new Map<string, FactoryInspectionRound[]>();
  for (const result of reportResults) {
    if (!result.inspection_point_id) continue;
    const rounds = roundsByPoint.get(result.inspection_point_id) ?? [];
    rounds.push(result);
    roundsByPoint.set(result.inspection_point_id, rounds);
  }

  const sampledQuantity = product.sampled_quantity === null ? null : Number(product.sampled_quantity);
  const reportAreas: InspectionReport["areas"] = (areas ?? []).flatMap((area) => {
    const areaPoints = (points ?? []).filter((point) => point.area_id === area.id && ((area.is_active && point.is_active) || roundsByPoint.has(point.id)));
    if (!areaPoints.length) return [];
    return [{
      id: area.id,
      name: area.area_name,
      ...inspectionAreaRecordingProgress(areaPoints.map((point) => point.id), reportResults, plan),
      points: areaPoints.flatMap((point) => {
        const rounds = (roundsByPoint.get(point.id) ?? []).sort((a, b) => a.round_number - b.round_number);
        return (rounds.length ? rounds : [null]).map((result) => ({
          id: result?.id ?? point.id,
          round: result?.round_number ?? 1,
          name: result?.checkpoint_name ?? point.point_name,
          expected: result ? result.expected_result : point.expected_result,
          observed: result?.not_applicable_reason ?? result?.actual_result ?? plan[point.id]?.reason ?? null,
          status: result?.pass_fail_status === "pass" ? "PASS" as const : result?.pass_fail_status === "fail" ? "FAIL" as const :
            (result?.pass_fail_status === "not_applicable" && result.not_applicable_reason?.trim()) || plan[point.id]?.status === "excluded" ? "Not applicable" as const :
              plan[point.id]?.status === "unconfirmed" ? "Applicability unconfirmed" as const : "Pending" as const,
        }));
      }),
    }];
  });
  const knownPoints = new Set((points ?? []).map((point) => point.id));
  const legacyRounds = reportResults.filter((round) => !round.inspection_point_id || !knownPoints.has(round.inspection_point_id));
  if (legacyRounds.length) {
    reportAreas.push({
      id: "legacy-rounds",
      name: "Legacy inspection records",
      ...inspectionAreaRecordingProgress([], []),
      status: legacyRounds.some((round) => round.pass_fail_status === "fail") ? "Action needed" : "Recorded history",
      points: legacyRounds.map((round) => ({
        id: round.id,
        round: round.round_number,
        name: round.checkpoint_name,
        expected: round.expected_result,
        observed: round.actual_result ?? round.not_applicable_reason,
        status: round.pass_fail_status === "fail" ? "FAIL" : round.pass_fail_status === "pass" ? "PASS" : round.pass_fail_status === "not_applicable" ? "Not applicable" : "Pending",
      })),
    });
  }
  const areaNames = new Map((areas ?? []).map((area) => [area.id, area.area_name]));
  const pointAreas = new Map((points ?? []).map((point) => [point.id, areaNames.get(point.area_id)]));
  const issueRounds = includeIssues ? [
    ...roundsByPoint.values(),
    ...reportResults.filter((round) => !round.inspection_point_id).map((round) => [round]),
  ] : [];
  const issues = await readInspectionReportIssues(issueRounds, pointAreas);
  return {
    inspectionNumber: inspection.inspection_number,
    vendorName: order.vendor_name_snapshot,
    poNumber: order.vendor_po_number,
    purchaseOrderId,
    lineId,
    sku: line.product_sku_snapshot,
    productName: line.product_name_snapshot,
    orderedQuantity: Number(line.quantity_ordered),
    sampledQuantity,
    inspectionDate: product.inspection_date ?? inspection.inspection_date,
    finalizedAt: finalization?.finalized_at ?? null,
    summary: inspectionProductSummary(reportAreas.map(({ summary }) => summary), sampledQuantity),
    issues,
    areas: reportAreas,
  };
}

async function readInspectionReportIssues(pointRounds: FactoryInspectionRound[][], pointAreas: Map<string, string | undefined>) {
  const openIssues = pointRounds.flatMap((rounds) => {
    const issue = inspectionPointIssue(rounds);
    return issue && !issue.resolved ? [{ rounds, issue }] : [];
  });
  const attachments = await readFactoryInspectionEvidence(openIssues.flatMap(({ rounds }) => rounds.map((round) => round.id)));
  const attachmentsByRound = new Map<string, typeof attachments>();
  for (const attachment of attachments) {
    const roundId = attachment.factory_inspection_line_id;
    const roundAttachments = attachmentsByRound.get(roundId) ?? [];
    roundAttachments.push(attachment);
    attachmentsByRound.set(roundId, roundAttachments);
  }

  return openIssues.map(({ rounds, issue }): InspectionReportIssue => {
    const { firstFailure, latestFailure, retest } = issue;
    const correction = retest ?? latestFailure;
    const retestStatus = retest ? `${issue.passed ? "Retest passed" : "Retest pending"} · Round ${retest.round_number}`
      : latestFailure.round_number > 1 ? `Retest failed · Round ${latestFailure.round_number}` : "No retest recorded";
    const evidence = [...rounds].sort((a, b) => a.round_number - b.round_number).flatMap((round) => {
      const linked = attachmentsByRound.get(round.id) ?? [];
      const files = linked.flatMap((item) => item.attachment ? [item.display_name?.trim() || item.attachment.original_file_name] : []);
      const missingRequired = round.pass_fail_status === "fail" && failureNeedsPhoto(round) && !files.length;
      if (round.id !== firstFailure.id && !linked.length && !missingRequired) return [];
      return [{ round: round.round_number, missingRequired, files, unavailable: linked.some((item) => !item.attachment) }];
    });
    return {
      id: firstFailure.id,
      area: pointAreas.get(firstFailure.inspection_point_id ?? "") ?? "Legacy inspection records",
      point: firstFailure.checkpoint_name,
      failedRound: firstFailure.round_number,
      observation: firstFailure.actual_result,
      correctiveAction: correction.corrective_action,
      responsiblePerson: correction.responsible_person,
      retestStatus,
      evidence,
    };
  }).sort((a, b) => a.area.localeCompare(b.area) || a.point.localeCompare(b.point) || a.id.localeCompare(b.id));
}
