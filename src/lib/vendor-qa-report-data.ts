import { getErpLogoUrl } from "@/lib/erp-identity";
import { type FactoryInspectionRound, missingInspectionColumn } from "@/lib/factory-inspection-rounds";
import { inspectionFinalizationIssues } from "@/lib/inspection-finalization";
import type { InspectionPlan } from "@/lib/inspection-requirements";
import { inspectionPointsWithAreas, readInspectionPlans } from "@/lib/inspection-sku-data";
import { inspectionAreaSummary, inspectionProductResultLabel, inspectionProductSummary } from "@/lib/purchasing";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { scopeVendorInspectionLines } from "@/lib/vendor-qa-scope";

export type VendorQaEvidence = {
  id: string;
  caption: string;
  sourceBucket: string;
  sourcePath: string;
};

type EvidenceLink = {
  id: string;
  display_name: string | null;
  attachment: { original_file_name: string; content_type: string | null; storage_bucket: string; storage_path: string } | null;
};

type SavedRound = FactoryInspectionRound & { evidence: EvidenceLink[] };
type SavedVendor = { id: string; vendor_name: string };
type SavedPoLine = {
  id: string;
  product_id: string;
  product_sku_snapshot: string;
  product_name_snapshot: string;
  quantity_ordered: number;
  vendor_product_id: string | null;
  rounds: SavedRound[];
};
type AssignedPoLine = Pick<SavedPoLine, "id" | "product_id" | "product_sku_snapshot" | "product_name_snapshot" | "vendor_product_id">;
type SavedInspectionProduct = {
  vendor_purchase_order_line_id: string;
  sampled_quantity?: number | null;
  inspection_date?: string | null;
  finalized_at?: string | null;
  finalized_checklist?: InspectionPlan | null;
  line: SavedPoLine | null;
};

export type VendorQaPoint = {
  id: string;
  name: string;
  expected: string | null;
  observation: string | null;
  round: number | null;
  result: string;
  correctiveAction?: string;
  responsiblePerson?: string;
  photoRequired?: boolean;
  evidence: VendorQaEvidence[];
};
export type VendorQaProduct = {
  lineId: string;
  sku: string;
  name: string;
  ordered: number;
  sampled: number | null;
  status: ReturnType<typeof inspectionProductResultLabel>;
  inspectionDate: string | null;
  summary: ReturnType<typeof inspectionProductSummary>;
  unresolved: string[];
  requirements?: {
    missingSample: boolean;
    pending: number;
    unconfirmed: number;
    noChecklist: boolean;
    missingPhotos: { roundId: string; point: string; round: number }[];
  };
  areas: { id: string; name: string; points: VendorQaPoint[] }[];
};

export type VendorQaData = {
  purchaseOrderId: string;
  poNumber: string;
  inspectionNumber: string;
  inspectionDate: string | null;
  vendorId: string;
  vendorName: string;
  logoUrl: string | null;
  status: VendorQaProduct["status"];
  stage?: "Preliminary" | "Final";
  products: VendorQaProduct[];
};

export const validQaId = (id: string) => /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);

export function vendorQaStatus(products: Pick<VendorQaProduct, "status">[]): VendorQaProduct["status"] {
  if (products.some((product) => product.status.startsWith("Failed"))) return "Failed · Inspection incomplete";
  if (products.length && products.every((product) => product.status === "QA Pass")) return "QA Pass";
  if (products.length && products.every((product) => product.status === "QA Pass" || product.status === "Checklist passed · Ready to finalize")) {
    return "Checklist passed · Ready to finalize";
  }
  return "Inspection incomplete";
}

function qaEvidence(round: SavedRound, inspectionId: string): VendorQaEvidence[] {
  return [...round.evidence].sort((a, b) => a.id.localeCompare(b.id)).flatMap(({ id, display_name, attachment }) => {
    if (!validQaId(id) || !attachment?.content_type?.startsWith("image/") ||
        attachment.storage_bucket !== "customer-attachments" ||
        !attachment.storage_path.startsWith(`factory-inspections/${inspectionId}/${round.id}/`)) return [];
    return [{ id, caption: display_name?.trim() || attachment.original_file_name,
      sourceBucket: attachment.storage_bucket, sourcePath: attachment.storage_path }];
  });
}

const roundFields = "id, vendor_purchase_order_line_id, inspection_point_id, checkpoint_name, expected_result, actual_result, pass_fail_status, photo_required, round_number";
const roundEvidence = "evidence:factory_inspection_line_image(id, display_name, attachment:file_id(original_file_name, content_type, storage_bucket, storage_path))";

async function readSavedInspectionProducts(inspectionId: string, poId: string) {
  const db = createSupabaseUntypedAdminClient();
  const query = (fields: string) => {
    const select = `*,
      line:vendor_purchase_order_line!inner(id, product_id, product_sku_snapshot, product_name_snapshot, quantity_ordered,
        vendor_product_id,
        rounds:factory_inspection_line(${fields}, ${roundEvidence}))`;
    return db.from("factory_inspection_product").select(select, { count: "exact" })
      .eq("factory_inspection_id", inspectionId).eq("line.vendor_purchase_order_id", poId)
      .eq("line.rounds.factory_inspection_id", inspectionId).order("added_at").order("id").returns<SavedInspectionProduct[]>();
  };
  // The saved vendor-product assignment, samples, results and evidence links come from one statement.
  let response = await query(`${roundFields}, corrective_action, responsible_person, not_applicable_reason`);
  if (response.error && missingInspectionColumn(response.error.code)) {
    response = await query(`${roundFields}, corrective_action, responsible_person`);
    if (response.error && missingInspectionColumn(response.error.code)) {
      response = await query(roundFields);
    }
  }
  if (response.error) throw new Error(response.error.message);
  const rows = response.data ?? [];
  if ((response.count ?? 0) > rows.length || rows.some(({ line }) => (line?.rounds.length ?? 0) >= 1000 || line?.rounds.some((round) => round.evidence.length >= 1000))) {
    throw new Error("This inspection exceeds the QA export limit. A partial report was not created.");
  }
  return rows;
}

async function readAssignedVendors(saved: { line: AssignedPoLine | null }[]) {
  const db = createSupabaseUntypedAdminClient();
  type VendorLink = { id: string; vendor_id: string; product_id: string };
  const ids = [...new Set(saved.flatMap(({ line }) => line?.vendor_product_id ? [line.vendor_product_id] : []))];
  const links: VendorLink[] = [];
  for (let index = 0; index < ids.length; index += 100) {
    const { data, error } = await db.from("vendor_product").select("id, vendor_id, product_id").in("id", ids.slice(index, index + 100)).returns<VendorLink[]>();
    if (error) throw new Error(error.message);
    links.push(...(data ?? []));
  }
  const vendorIds = [...new Set(links.map((link) => link.vendor_id))];
  const vendors: SavedVendor[] = [];
  for (let index = 0; index < vendorIds.length; index += 100) {
    const { data, error } = await db.from("vendor").select("id, vendor_name:name").in("id", vendorIds.slice(index, index + 100)).returns<SavedVendor[]>();
    if (error) throw new Error(error.message);
    vendors.push(...(data ?? []));
  }
  return { links, vendors };
}

export async function loadVendorQaReport(purchaseOrderId: string, vendorId?: string) {
  if (!validQaId(purchaseOrderId) || (vendorId && !validQaId(vendorId))) return null;
  const db = createSupabaseUntypedAdminClient();
  const [orders, inspections] = await Promise.all([
    db.from("vendor_purchase_order").select("id, vendor_po_number").eq("id", purchaseOrderId).maybeSingle(),
    db.from("factory_inspection").select("id, inspection_number, inspection_date").eq("vendor_purchase_order_id", purchaseOrderId)
      .order("created_at", { ascending: false }).order("id").limit(1),
  ]);
  const headerError = orders.error ?? inspections.error;
  if (headerError) throw new Error(headerError.message);
  if (!orders.data) return null;
  const poNumber: string = orders.data.vendor_po_number;
  const inspection = inspections.data?.[0];
  const [saved, poLines, areas, points] = await Promise.all([
    inspection ? readSavedInspectionProducts(inspection.id, purchaseOrderId) : [],
    db.from("vendor_purchase_order_line").select("id, product_id, product_sku_snapshot, product_name_snapshot, vendor_product_id", { count: "exact" })
      .eq("vendor_purchase_order_id", purchaseOrderId).order("id").returns<AssignedPoLine[]>(),
    inspection ? db.from("factory_inspection_area_setting").select("id, area_name, is_active").order("sort_order").order("id") : { data: [], error: null },
    inspection ? db.from("factory_inspection_point_setting").select("id, area_id, point_name, expected_result, is_active").order("sort_order").order("id") : { data: [], error: null },
  ]);
  const setupError = poLines.error ?? areas.error ?? points.error;
  if (setupError) throw new Error(setupError.message);
  if ((poLines.count ?? 0) > (poLines.data?.length ?? 0)) throw new Error("This purchase order exceeds the QA export limit. A partial report was not created.");
  const allLines = (poLines.data ?? []).map((line) => ({ line }));
  const roster = await readAssignedVendors([...allLines, ...saved]);
  const poScope = scopeVendorInspectionLines<AssignedPoLine, { line: AssignedPoLine }, SavedVendor>(allLines, roster.links, roster.vendors);
  const scope = scopeVendorInspectionLines<SavedPoLine, SavedInspectionProduct, SavedVendor>(saved, roster.links, roster.vendors, vendorId);
  const unassigned = [...new Map([
    ...poScope.unassigned.map(({ line }) => ({ lineId: line.id, sku: line.product_sku_snapshot, name: line.product_name_snapshot })),
    ...scope.unassigned.map(({ line, vendor_purchase_order_line_id }) =>
      ({ lineId: vendor_purchase_order_line_id, sku: line?.product_sku_snapshot ?? "Unavailable SKU", name: line?.product_name_snapshot ?? "PO line unavailable" })),
  ].map((line) => [line.lineId, line])).values()];
  const assigned = scope.assigned;
  const areaIds = new Set((areas.data ?? []).map((area) => area.id));
  const activeAreas = new Set((areas.data ?? []).filter((area) => area.is_active).map((area) => area.id));
  const activePoints = (points.data ?? []).filter((point) => point.is_active && activeAreas.has(point.area_id));
  const plans = await readInspectionPlans(assigned.map(({ line }) => line), inspectionPointsWithAreas(activePoints, areas.data ?? []),
    assigned.map((row) => ({ vendor_purchase_order_line_id: row.line.id, sampled_quantity: row.sampled_quantity ?? null,
      finalized_at: row.finalized_at ?? null, finalized_by_user_id: null, finalized_checklist: row.finalized_checklist ?? null })));
  const grouped = new Map<string, { vendor: SavedVendor; products: VendorQaProduct[] }>();
  if (!vendorId) {
    for (const { vendor } of poScope.assigned) grouped.set(vendor.id, { vendor, products: [] });
  }
  for (const entry of assigned) {
    if (!inspection) break;
    const { line, vendor } = entry;
    const plan = plans[line.id];
    const rounds = [...line.rounds].sort((a, b) => a.round_number - b.round_number || a.id.localeCompare(b.id));
    const geometry = new Map<string, SavedRound[]>();
    for (const round of rounds) {
      const key = round.inspection_point_id ?? round.id;
      const related = geometry.get(key) ?? [];
      related.push(round);
      geometry.set(key, related);
    }
    const photoSources = new Map(rounds.map((round) => [round.id, qaEvidence(round, inspection.id)]));
    const sampled = entry.sampled_quantity == null ? null : Number(entry.sampled_quantity);
    const readiness = inspectionFinalizationIssues(plan, rounds, sampled, rounds.filter((round) => photoSources.get(round.id)?.length).map((round) => round.id));
    const unresolved = readiness.unresolved.map((id) => (points.data ?? []).find((point) => point.id === id)?.point_name
      ?? rounds.find((round) => round.id === id || round.inspection_point_id === id)?.checkpoint_name ?? "Legacy inspection point");
    const pointIds = (points.data ?? []).filter((point) => areaIds.has(point.area_id) &&
      ((point.is_active && activeAreas.has(point.area_id)) || geometry.has(point.id))).map((point) => point.id);
    const summary = inspectionProductSummary([inspectionAreaSummary(pointIds, rounds, plan)], sampled);
    const status = inspectionProductResultLabel(summary, readiness, Boolean(entry.finalized_at));
    const requirements = {
      missingSample: readiness.missingSample,
      pending: summary.pending,
      unconfirmed: readiness.unconfirmed.length,
      noChecklist: readiness.noChecklist,
      missingPhotos: readiness.missingPhotos.map((round) => ({ roundId: round.id, point: round.checkpoint_name, round: round.round_number })),
    };
    const missingPhotoIds = new Set(requirements.missingPhotos.map((round) => round.roundId));
    const savedPoint = (round: SavedRound): VendorQaPoint => ({
      id: round.id, name: round.checkpoint_name, expected: round.expected_result,
      observation: round.not_applicable_reason ?? round.actual_result, round: round.round_number,
      result: round.pass_fail_status === "pass" ? "Pass" : round.pass_fail_status === "fail" ? "Fail" :
        round.pass_fail_status === "not_applicable" ? "Not applicable" : "Pending",
      correctiveAction: round.corrective_action ?? undefined,
      responsiblePerson: round.responsible_person ?? undefined,
      photoRequired: missingPhotoIds.has(round.id), evidence: photoSources.get(round.id) ?? [],
    });
    const productAreas: VendorQaProduct["areas"] = [];
    if (vendorId) {
      const included = new Set<string>();
      for (const area of areas.data ?? []) {
        const detail = (points.data ?? []).filter((point) => point.area_id === area.id).flatMap<VendorQaPoint>((point) => {
          const saved = geometry.get(point.id) ?? [];
          if (saved.length) {
            saved.forEach((item) => included.add(item.id));
            return saved.map(savedPoint);
          }
          const rule = plan[point.id];
          if (!rule) return [];
          return [{ id: point.id, name: point.point_name, expected: point.expected_result, observation: rule.reason ?? null, round: null,
            result: rule.status === "excluded" ? "Not applicable" : rule.status === "unconfirmed" ? "Applicability unconfirmed" : "Pending", evidence: [] }];
        });
        if (detail.length) productAreas.push({ id: area.id, name: area.area_name, points: detail });
      }
      const legacy = rounds.filter((round) => !included.has(round.id)).map(savedPoint);
      if (legacy.length) productAreas.push({ id: "history", name: "Legacy inspection records", points: legacy });
    }
    const group = grouped.get(vendor.id) ?? { vendor, products: [] };
    group.products.push({ lineId: line.id, sku: line.product_sku_snapshot, name: line.product_name_snapshot, ordered: Number(line.quantity_ordered),
      sampled, status, inspectionDate: entry.inspection_date ?? null, summary, unresolved, requirements, areas: productAreas });
    grouped.set(vendor.id, group);
  }
  const vendors = [...grouped.values()].map(({ vendor, products }) =>
    ({ id: vendor.id, name: vendor.vendor_name, count: products.length, status: products.length ? vendorQaStatus(products) : "No inspection records" }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const selected = vendorId ? grouped.get(vendorId) : undefined;
  const status = selected ? vendorQaStatus(selected.products) : null;
  const report: VendorQaData | null = selected && inspection && status ? {
    purchaseOrderId, poNumber, inspectionNumber: inspection.inspection_number, inspectionDate: inspection.inspection_date,
    vendorId: selected.vendor.id, vendorName: selected.vendor.vendor_name, logoUrl: await getErpLogoUrl(),
    status, stage: status === "QA Pass" ? "Final" : "Preliminary", products: selected.products,
  } : null;
  return { poNumber, vendors, unassigned, report };
}
