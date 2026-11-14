import { inspectionAreaSummary } from "@/lib/purchasing";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type InspectionReportPoint = {
  id: string;
  round: number;
  name: string;
  expected: string | null;
  observed: string | null;
  status: "PASS" | "FAIL" | "Not inspected";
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
  areas: {
    id: string;
    name: string;
    summary: ReturnType<typeof inspectionAreaSummary>;
    points: InspectionReportPoint[];
  }[];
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
    passedAreas: number;
    failedAreas: number;
    overall: "Pass" | "Failed" | "Pending";
    areas: Pick<InspectionReport["areas"][number], "id" | "name" | "summary">[];
  }[];
};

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
    const [{ data: selectedProducts, error: productsError }, { data: completedResults, error: resultsError }] = await Promise.all([
      supabase.from("factory_inspection_product").select("vendor_purchase_order_line_id").eq("factory_inspection_id", inspection.id).order("added_at"),
      supabase.from("factory_inspection_line").select("vendor_purchase_order_line_id, pass_fail_status").eq("factory_inspection_id", inspection.id).in("pass_fail_status", ["pass", "fail"]),
    ]);
    const detailError = productsError ?? resultsError;
    if (detailError) throw new Error(detailError.message);
    const completedLineIds = new Set((completedResults ?? []).map((result) => result.vendor_purchase_order_line_id));
    const lineIds = (selectedProducts ?? []).map((product) => product.vendor_purchase_order_line_id).filter((lineId) => completedLineIds.has(lineId));
    reports = (await Promise.all(lineIds.map((lineId) => getInspectionReport(purchaseOrderId, lineId)))).filter((report): report is InspectionReport => Boolean(report));
  }
  const products: OverallInspectionReport["products"] = reports.filter((report) => report.areas.some((area) => area.summary.inspected > 0)).map((report) => {
    const passedAreas = report.areas.filter((area) => area.summary.overall === "Pass").length;
    const failedAreas = report.areas.filter((area) => area.summary.overall === "Failed").length;
    return {
      lineId: report.lineId,
      sku: report.sku,
      productName: report.productName,
      orderedQuantity: report.orderedQuantity,
      sampledQuantity: report.sampledQuantity,
      passedAreas,
      failedAreas,
      overall: failedAreas > 0 ? "Failed" : passedAreas > 0 && passedAreas === report.areas.length ? "Pass" : "Pending",
      areas: report.areas.map(({ id, name, summary }) => ({ id, name, summary })),
    };
  });
  return {
    vendorName: order.vendor_name_snapshot,
    poNumber: order.vendor_po_number,
    purchaseOrderId,
    inspectionDate: inspection?.inspection_date ?? null,
    inspectedSkuCount: products.length,
    notInspectedSkuCount: Math.max(0, Number(totalSkuCount ?? 0) - products.length),
    products,
  };
}

export async function getInspectionReport(purchaseOrderId: string, lineId: string): Promise<InspectionReport | null> {
  const supabase = createSupabaseUntypedAdminClient();
  const [{ data: order, error: orderError }, { data: line, error: lineError }, { data: inspections, error: inspectionError }] = await Promise.all([
    supabase.from("vendor_purchase_order").select("id, vendor_po_number, vendor_name_snapshot").eq("id", purchaseOrderId).maybeSingle(),
    supabase.from("vendor_purchase_order_line").select("id, product_sku_snapshot, product_name_snapshot, quantity_ordered").eq("id", lineId).eq("vendor_purchase_order_id", purchaseOrderId).maybeSingle(),
    supabase.from("factory_inspection").select("id, inspection_number, inspection_date").eq("vendor_purchase_order_id", purchaseOrderId).order("created_at", { ascending: false }).limit(1),
  ]);
  const queryError = orderError ?? lineError ?? inspectionError;
  if (queryError) throw new Error(queryError.message);
  const inspection = inspections?.[0];
  if (!order || !line || !inspection) return null;

  const [{ data: areas, error: areasError }, { data: points, error: pointsError }, { data: results, error: resultsError }] = await Promise.all([
    supabase.from("factory_inspection_area_setting").select("id, area_name").eq("is_active", true).order("sort_order").order("area_name"),
    supabase.from("factory_inspection_point_setting").select("id, area_id, point_name, expected_result").eq("is_active", true).order("sort_order").order("point_name"),
    supabase.from("factory_inspection_line").select("inspection_point_id, actual_result, pass_fail_status, round_number").eq("factory_inspection_id", inspection.id).eq("vendor_purchase_order_line_id", lineId),
  ]);
  const missingRoundColumn = resultsError && ["42703", "PGRST204"].includes(resultsError.code);
  const legacyResults = missingRoundColumn ? await supabase.from("factory_inspection_line").select("inspection_point_id, actual_result, pass_fail_status").eq("factory_inspection_id", inspection.id).eq("vendor_purchase_order_line_id", lineId) : null;
  const reportResults = results ?? (legacyResults?.data ?? []).map((result) => ({ ...result, round_number: 1 }));
  const detailError = areasError ?? pointsError ?? legacyResults?.error ?? (missingRoundColumn ? null : resultsError);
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
  const roundsByPoint = new Map<string, NonNullable<typeof results>>();
  for (const result of reportResults) {
    if (!result.inspection_point_id) continue;
    const rounds = roundsByPoint.get(result.inspection_point_id) ?? [];
    rounds.push(result);
    roundsByPoint.set(result.inspection_point_id, rounds);
  }

  return {
    inspectionNumber: inspection.inspection_number,
    vendorName: order.vendor_name_snapshot,
    poNumber: order.vendor_po_number,
    purchaseOrderId,
    lineId,
    sku: line.product_sku_snapshot,
    productName: line.product_name_snapshot,
    orderedQuantity: Number(line.quantity_ordered),
    sampledQuantity: product.sampled_quantity === null ? null : Number(product.sampled_quantity),
    inspectionDate: product.inspection_date,
    areas: (areas ?? []).map((area) => {
      const areaPoints = (points ?? []).filter((point) => point.area_id === area.id);
      return {
        id: area.id,
        name: area.area_name,
        summary: inspectionAreaSummary(areaPoints.map((point) => point.id), reportResults),
        points: areaPoints.flatMap((point) => {
          const rounds = (roundsByPoint.get(point.id) ?? []).sort((a, b) => a.round_number - b.round_number);
          return (rounds.length ? rounds : [null]).map((result) => ({
            id: point.id,
            round: result?.round_number ?? 1,
            name: point.point_name,
            expected: point.expected_result,
            observed: result?.actual_result ?? null,
            status: result?.pass_fail_status === "pass" ? "PASS" as const : result?.pass_fail_status === "fail" ? "FAIL" as const : "Not inspected" as const,
          }));
        }),
      };
    }),
  };
}
