"use server";

import { requireErpPermission } from "@/lib/erp-workspace-access";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { DATA_MAPPING_PREFIX, emptyMapping, parseDataMapping, parseMappingWorkbook, seedFromLegacy, seedFromXo, validateDataMapping, type DataMapping } from "@/lib/data-mapping";
import { PRODUCT_EXPORT_SETTING_PREFIX } from "@/lib/product-data-export-workspace";
import { parseProductExportProfile } from "@/lib/product-data-export";
import { parseSavedXoMapping, XO_MAPPING_SETTING_KEY } from "@/lib/xo-logic-mapping";
import { parseExportMappingDraft, XO_PRODUCT_DRAFT_KEY } from "@/lib/export-mapping-draft";

const page = "/?module=admin&admin_tab=data_export";
const pathFor = (id: string) => `${page}&data_export_profile=${encodeURIComponent(id)}`;
const fail = (message: string, id?: string): never => redirect(`${id ? pathFor(id) : page}&error=${encodeURIComponent(message)}`);
const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

async function storedMapping(id: string) {
  const db = createSupabaseUntypedAdminClient();
  const { data, error } = await db.from("system_setting").select("setting_value").eq("setting_key", `${DATA_MAPPING_PREFIX}${id}`).maybeSingle();
  if (error) fail(error.message, id);
  return { db, mapping: parseDataMapping(data?.setting_value) };
}

async function legacyMapping(id: string): Promise<DataMapping | null> {
  const db = createSupabaseUntypedAdminClient();
  const { data, error } = await db.from("system_setting").select("setting_value").eq("setting_key", `${PRODUCT_EXPORT_SETTING_PREFIX}${id}`).maybeSingle();
  if (error) fail(error.message, id);
  const profile = parseProductExportProfile(data?.setting_value);
  if (!profile) return null;
  if (profile.name.trim().toLowerCase() !== "xo logic") return seedFromLegacy(profile);
  const [mappingResult, draftResult] = await Promise.all([
    db.from("system_setting").select("setting_value").eq("setting_key", XO_MAPPING_SETTING_KEY).maybeSingle(),
    db.from("system_setting").select("setting_value").eq("setting_key", XO_PRODUCT_DRAFT_KEY).maybeSingle(),
  ]);
  if (mappingResult.error || draftResult.error) fail(mappingResult.error?.message ?? draftResult.error?.message ?? "Could not load XO mapping.", id);
  const xo = parseSavedXoMapping(mappingResult.data?.setting_value);
  return xo ? seedFromXo(id, xo, parseExportMappingDraft(draftResult.data?.setting_value)) : seedFromLegacy(profile);
}

export async function createDataMappingAction(formData: FormData): Promise<void> {
  await requireErpPermission("export.settings");
  const dataset = field(formData, "dataset");
  const platform = field(formData, "platform");
  const fileName = field(formData, "file_name");
  const mapping = emptyMapping(crypto.randomUUID(), dataset as DataMapping["dataset"], platform, fileName);
  const errors = validateDataMapping(mapping, true);
  if (errors.length) fail(errors[0]);
  const db = createSupabaseUntypedAdminClient();
  const [definitionsResult, legacyResult] = await Promise.all([
    db.from("system_setting").select("setting_value").like("setting_key", `${DATA_MAPPING_PREFIX}%`),
    db.from("system_setting").select("setting_value").like("setting_key", `${PRODUCT_EXPORT_SETTING_PREFIX}%`),
  ]);
  if (definitionsResult.error || legacyResult.error) fail(definitionsResult.error?.message ?? legacyResult.error?.message ?? "Could not check existing mappings.");
  const sameTarget = (item: DataMapping) => item.dataset === dataset && (platform ? item.platform.toLowerCase() === platform.toLowerCase() : !item.platform && item.fileName.toLowerCase() === fileName.toLowerCase());
  if ((definitionsResult.data ?? []).map((row) => parseDataMapping(row.setting_value)).some((item) => item && sameTarget(item))) fail("A mapping for this data type and platform already exists.");
  if (dataset === "product" && platform && (legacyResult.data ?? []).map((row) => parseProductExportProfile(row.setting_value)).some((item) => item?.name.toLowerCase() === platform.toLowerCase())) fail("This platform already exists. Open its tab to use the Mapping Editor.");
  const { error } = await db.from("system_setting").insert({ category: "integration", setting_key: `${DATA_MAPPING_PREFIX}${mapping.id}`, setting_label: `${platform || dataset} / ${dataset} / ${fileName}`, setting_value: { ...mapping, version: 1, updatedAt: new Date().toISOString() }, default_value_json: {}, validation_json: { type: "object" }, value_type: "json", description: "Data export mapping definition. No export is activated by this setting." });
  if (error) fail(error.message);
  revalidatePath("/");
  redirect(pathFor(mapping.id));
}

export async function saveExportMappingDraftAction(formData: FormData): Promise<void> {
  await requireErpPermission("export.settings");
  const raw = formData.get("draft_json");
  if (typeof raw !== "string" || raw.length > 300_000) fail("Invalid mapping size.");
  let value: unknown;
  try { value = JSON.parse(raw as string); } catch { fail("Invalid mapping data."); }
  const errors = validateDataMapping(value);
  if (errors.length) fail(errors[0]);
  const incoming = value as DataMapping;
  const { db, mapping } = await storedMapping(incoming.id);
  if (mapping) {
    if (incoming.version !== mapping.version) fail("This mapping changed since you opened it. Reload before saving.", incoming.id);
    if (incoming.dataset !== mapping.dataset || incoming.platform !== mapping.platform || incoming.fileName !== mapping.fileName) fail("Mapping identity cannot be changed in the editor.", incoming.id);
  } else {
    const { data, error } = await db.from("system_setting").select("setting_value").eq("setting_key", `${PRODUCT_EXPORT_SETTING_PREFIX}${incoming.id}`).maybeSingle();
    if (error) fail(error.message, incoming.id);
    const legacy = parseProductExportProfile(data?.setting_value);
    if (!legacy || legacy.name !== incoming.platform || incoming.dataset !== "product" || incoming.version !== 0) fail("Create a data mapping before saving.", incoming.id);
  }
  const saved = { ...incoming, version: (mapping?.version ?? 0) + 1, updatedAt: new Date().toISOString() };
  const result = mapping
    ? await db.from("system_setting").update({ setting_value: saved }).eq("setting_key", `${DATA_MAPPING_PREFIX}${incoming.id}`)
    : await db.from("system_setting").insert({ category: "integration", setting_key: `${DATA_MAPPING_PREFIX}${incoming.id}`, setting_label: `${saved.platform || saved.dataset} / ${saved.dataset} / ${saved.fileName}`, setting_value: saved, default_value_json: {}, validation_json: { type: "object" }, value_type: "json", description: "Data export mapping definition. No export is activated by this setting." });
  if (result.error) fail(result.error.message, incoming.id);
  revalidatePath("/");
  redirect(pathFor(incoming.id));
}

export async function uploadDataMappingAction(formData: FormData): Promise<void> {
  await requireErpPermission("export.settings");
  const id = field(formData, "mapping_id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) fail("Choose a saved data mapping.");
  const upload = formData.get("mapping_file");
  if (!(upload instanceof File) || !upload.name.toLowerCase().endsWith(".xlsx") || upload.size < 1 || upload.size > 2_000_000) fail("Choose an XLSX mapping file smaller than 2 MB.", id);
  const { db, mapping } = await storedMapping(id);
  const current = mapping ?? await legacyMapping(id);
  if (!current) return fail("Create a data mapping before uploading a workbook.", id);
  let columns;
  try { columns = parseMappingWorkbook(Buffer.from(await (upload as File).arrayBuffer()), current); }
  catch (error) { fail(error instanceof Error ? error.message : "Could not read the mapping workbook.", id); }
  const saved = { ...current, columns, version: current.version + 1, updatedAt: new Date().toISOString() };
  const result = mapping
    ? await db.from("system_setting").update({ setting_value: saved }).eq("setting_key", `${DATA_MAPPING_PREFIX}${id}`)
    : await db.from("system_setting").insert({ category: "integration", setting_key: `${DATA_MAPPING_PREFIX}${id}`, setting_label: `${saved.platform || saved.dataset} / ${saved.dataset} / ${saved.fileName}`, setting_value: saved, default_value_json: {}, validation_json: { type: "object" }, value_type: "json", description: "Data export mapping definition. No export is activated by this setting." });
  if (result.error) fail(result.error.message, id);
  revalidatePath("/");
  redirect(pathFor(id));
}
