import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type FactoryInspectionRound = {
  id: string;
  vendor_purchase_order_line_id: string | null;
  inspection_point_id: string | null;
  checkpoint_name: string;
  expected_result: string | null;
  actual_result: string | null;
  pass_fail_status: "pass" | "fail" | "na" | "not_applicable";
  photo_required: boolean;
  not_applicable_reason: string | null;
  recorded_at: string | null;
  recorded_by_user_id: string | null;
  round_number: number;
  corrective_action: string | null;
  responsible_person: string | null;
};

export const missingInspectionColumn = (code: string) => code === "42703" || code === "PGRST204";

type FactoryInspectionEvidenceRow = {
  id: string;
  factory_inspection_line_id: string;
  display_name: string | null;
  uploaded_at: string;
  attachment: { original_file_name: string; storage_bucket: string; storage_path: string } | null;
};

export async function readFactoryInspectionEvidence(roundIds: string[]) {
  if (!roundIds.length) return [];
  const supabase = createSupabaseUntypedAdminClient();
  const evidence: FactoryInspectionEvidenceRow[] = [];
  for (let batch = 0; batch < roundIds.length; batch += 100) {
    const ids = roundIds.slice(batch, batch + 100);
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from("factory_inspection_line_image")
        .select("id, factory_inspection_line_id, display_name, uploaded_at, attachment:file_id(original_file_name, storage_bucket, storage_path)")
        .in("factory_inspection_line_id", ids).order("uploaded_at", { ascending: false }).order("id")
        .range(offset, offset + 999).returns<FactoryInspectionEvidenceRow[]>();
      if (error) {
        if (missingInspectionColumn(error.code) || error.code === "42P01" || error.code === "PGRST205") return evidence;
        throw new Error(error.message);
      }
      const rows = data ?? [];
      evidence.push(...rows.map((row) => ({
        ...row, attachment: Array.isArray(row.attachment) ? row.attachment[0] ?? null : row.attachment,
      })));
      if (rows.length < 1000) break;
    }
  }
  return evidence;
}

export async function readFactoryInspectionRounds(inspectionId: string, lineIds?: string[]) {
  const supabase = createSupabaseUntypedAdminClient();
  const base = "id, vendor_purchase_order_line_id, inspection_point_id, checkpoint_name, expected_result, actual_result, pass_fail_status, photo_required";
  const results: FactoryInspectionRound[] = [];
  let correctionsAvailable = true;
  let finalizationAvailable = true;
  let roundsAvailable = true;
  const batches = lineIds
    ? Array.from({ length: Math.ceil(lineIds.length / 100) }, (_, index) => lineIds.slice(index * 100, index * 100 + 100))
    : [undefined];

  for (const ids of batches) {
    for (let offset = 0; ; offset += 1000) {
      const page = (columns: string) => {
        const query = supabase.from("factory_inspection_line").select(columns).eq("factory_inspection_id", inspectionId);
        return (ids ? query.in("vendor_purchase_order_line_id", ids) : query)
          .order("id").range(offset, offset + 999).returns<FactoryInspectionRound[]>();
      };
      const corrections = `${base}, round_number, corrective_action, responsible_person`;
      let response = await page(finalizationAvailable ? `${corrections}, not_applicable_reason, recorded_at, recorded_by_user_id`
        : correctionsAvailable ? corrections : roundsAvailable ? `${base}, round_number` : base);
      if (response.error && finalizationAvailable && missingInspectionColumn(response.error.code)) {
        finalizationAvailable = false;
        response = await page(corrections);
      }
      if (response.error && correctionsAvailable && missingInspectionColumn(response.error.code)) {
        correctionsAvailable = false;
        response = await page(`${base}, round_number`);
      }
      if (response.error && roundsAvailable && missingInspectionColumn(response.error.code)) {
        roundsAvailable = false;
        response = await page(base);
      }
      if (response.error) return { data: [], error: response.error, correctionsAvailable: false, finalizationAvailable: false };
      const rows = response.data ?? [];
      results.push(...rows.map((row) => ({
        ...row,
        round_number: row.round_number ?? 1,
        corrective_action: row.corrective_action ?? null,
        responsible_person: row.responsible_person ?? null,
        not_applicable_reason: row.not_applicable_reason ?? null,
        recorded_at: row.recorded_at ?? null,
        recorded_by_user_id: row.recorded_by_user_id ?? null,
      })));
      if (rows.length < 1000) break;
    }
  }
  return { data: results, error: null, correctionsAvailable, finalizationAvailable };
}
