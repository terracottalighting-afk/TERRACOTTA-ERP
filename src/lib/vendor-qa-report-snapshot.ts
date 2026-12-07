import { createHash } from "node:crypto";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { validQaId, type VendorQaData } from "@/lib/vendor-qa-report-data";

const storageBucket = "customer-attachments";
const snapshotPrefix = "qa-vendor-reports/v1";
const validVersion = (value: string) => /^[a-f\d]{64}$/.test(value);

export type VendorQaSnapshot = VendorQaData & { version: string; generatedAt: string };

function folder(poId: string, vendorId: string, version: string) {
  return `${snapshotPrefix}/${poId}/${vendorId}/${version}`;
}

function storedObjectMissing(error: { message: string; statusCode?: string }) {
  return Number(error.statusCode) === 404 || /not found|does not exist/i.test(error.message);
}

export function vendorQaVersion(version: string) {
  return `QA-v1-${version.slice(0, 12)}`;
}

export function vendorQaGeneratedAt(generatedAt: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "long", timeZone: "UTC" }).format(new Date(generatedAt));
}

export function vendorQaFilename(report: VendorQaSnapshot) {
  const vendor = report.vendorName.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || report.vendorId.slice(0, 8);
  return `${report.poNumber.replace(/[^a-zA-Z0-9._-]+/g, "-")}-${vendor}-${vendorQaVersion(report.version)}.pdf`;
}

export function vendorQaHref(poId: string, vendorId: string, version: string) {
  return `/inspection-reports/${encodeURIComponent(poId)}/vendors/${encodeURIComponent(vendorId)}/${encodeURIComponent(version)}`;
}

export async function readVendorQaSnapshot(poId: string, vendorId: string, version: string): Promise<VendorQaSnapshot | null> {
  if (!validQaId(poId) || !validQaId(vendorId) || !validVersion(version)) return null;
  const storage = createSupabaseUntypedAdminClient().storage.from(storageBucket);
  const { data, error } = await storage.download(`${folder(poId, vendorId, version)}/report.txt`);
  if (error || !data) {
    if (error && !storedObjectMissing(error)) throw new Error("The saved QA report could not be read.");
    return null;
  }
  const snapshot = JSON.parse(await data.text()) as VendorQaSnapshot;
  if (snapshot.purchaseOrderId !== poId || snapshot.vendorId !== vendorId || snapshot.version !== version) return null;
  return snapshot;
}

export async function readVendorQaPdf(report: VendorQaSnapshot) {
  const storage = createSupabaseUntypedAdminClient().storage.from(storageBucket);
  const { data, error } = await storage.download(`${folder(report.purchaseOrderId, report.vendorId, report.version)}/report.pdf`);
  if (error && !storedObjectMissing(error)) throw new Error("The saved QA PDF could not be read.");
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}

export async function saveVendorQaPdf(report: VendorQaSnapshot, pdf: Uint8Array) {
  const storage = createSupabaseUntypedAdminClient().storage.from(storageBucket);
  const { error } = await storage.upload(`${folder(report.purchaseOrderId, report.vendorId, report.version)}/report.pdf`,
    Buffer.from(pdf), { contentType: "application/pdf", upsert: false });
  if (!error) return pdf;
  const existing = await readVendorQaPdf(report);
  if (existing) return existing;
  throw new Error("The QA PDF could not be saved.");
}

export async function saveVendorQaSnapshot(report: VendorQaData) {
  if (!validQaId(report.purchaseOrderId) || !validQaId(report.vendorId)) throw new Error("The report vendor or purchase order is invalid.");
  const version = createHash("sha256").update(JSON.stringify(report)).digest("hex");
  const previous = await readVendorQaSnapshot(report.purchaseOrderId, report.vendorId, version);
  if (previous) return previous;
  const storage = createSupabaseUntypedAdminClient().storage.from(storageBucket);
  const prefix = folder(report.purchaseOrderId, report.vendorId, version);
  const evidence = new Map(report.products.flatMap((product) => product.areas.flatMap((area) => area.points.flatMap((point) =>
    point.evidence.map((item) => [item.id, item] as const)))));
  for (const item of evidence.values()) {
    const filename = item.sourcePath.split("/").at(-1);
    const extension = filename?.match(/\.[a-zA-Z0-9]{1,5}$/)?.[0] ?? "";
    const target = `${prefix}/images/${item.id}${extension}`;
    const { error } = await storage.copy(item.sourcePath, target);
    if (error && !/already exists|duplicate/i.test(error.message)) {
      throw new Error(`Evidence could not be included in this report. Check the attachment “${item.caption}” and try again.`);
    }
  }
  const snapshot: VendorQaSnapshot = { ...report, version, generatedAt: new Date().toISOString(),
    products: report.products.map((product) => ({ ...product, areas: product.areas.map((area) => ({
      ...area, points: area.points.map((point) => ({ ...point, evidence: point.evidence.map(({ id, caption, sourcePath }) => {
        const extension = sourcePath.split("/").at(-1)?.match(/\.[a-zA-Z0-9]{1,5}$/)?.[0] ?? "";
        return { id, caption, sourceBucket: storageBucket, sourcePath: `${prefix}/images/${id}${extension}` };
      }) })),
    })) })),
  };
  const { error } = await storage.upload(`${prefix}/report.txt`, Buffer.from(JSON.stringify(snapshot)), { contentType: "text/plain", upsert: false });
  if (error) {
    const concurrent = await readVendorQaSnapshot(report.purchaseOrderId, report.vendorId, version);
    if (concurrent) return concurrent;
    throw new Error("The QA report snapshot could not be saved.");
  }
  return snapshot;
}

export async function vendorQaImageUrls(report: VendorQaSnapshot): Promise<Record<string, string>> {
  const storage = createSupabaseUntypedAdminClient().storage.from(storageBucket);
  const prefix = `${folder(report.purchaseOrderId, report.vendorId, report.version)}/images/`;
  const paths = new Map(report.products.flatMap((product) => product.areas.flatMap((area) => area.points.flatMap((point) =>
    point.evidence.filter((item) => item.sourcePath.startsWith(prefix)).map((item) => [item.sourcePath, item.id] as const)))));
  if (!paths.size) return {};
  const { data, error } = await storage.createSignedUrls([...paths.keys()], 3600);
  if (error || data?.some((item) => !item.signedUrl)) throw new Error("The report evidence could not be loaded.");
  return Object.fromEntries((data ?? []).flatMap((item) => item.path && item.signedUrl && paths.has(item.path) ? [[paths.get(item.path)!, item.signedUrl]] : []));
}
