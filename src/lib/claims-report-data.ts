import "server-only";
import { getNetProductSalesTotals } from "@/lib/best-sellers-data";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type ClaimsSort = "claims" | "defect_rate";
export type ClaimsRow = {
  productId: string;
  sku: string;
  name: string;
  claims: number;
  claimedPieces: number;
  defectClaims: number;
  defectPieces: number;
  soldPieces: number;
  defectRate: number | null;
};

type Claim = {
  id: string;
  product_id: string;
  product_sku_snapshot: string;
  product_name_snapshot: string;
  quantity_requested: number | string;
  rga: { id: string; rga_reason_category: string };
};

export async function getClaimsReport(from: string, to: string, sort: ClaimsSort) {
  const db = createSupabaseUntypedAdminClient();
  const claimLines: Claim[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db.from("rga_line")
      .select("id,product_id,product_sku_snapshot,product_name_snapshot,quantity_requested,rga:rga!inner(id,request_date,status,rga_reason_category)")
      .gte("rga.request_date", from).lte("rga.request_date", to)
      .in("rga.status", ["pending_review", "authorized", "awaiting_return", "received", "awaiting_credit_memo", "resolved", "closed"])
      .order("id").range(start, start + 999);
    if (error) throw new Error(error.message);
    claimLines.push(...(data ?? []).map((line) => ({ ...line, rga: (Array.isArray(line.rga) ? line.rga[0] : line.rga) as Claim["rga"] })));
    if ((data ?? []).length < 1000) break;
  }
  if (!claimLines.length) return { rows: [] as ClaimsRow[], claimCases: 0, defectCases: 0 };

  const { totals } = await getNetProductSalesTotals(from, to, "");
  const productIds = [...new Set(claimLines.map((line) => line.product_id))];
  const products = new Map<string, { sku: string; name: string }>();
  for (let start = 0; start < productIds.length; start += 100) {
    const { data, error } = await db.from("product").select("id,sku,name").in("id", productIds.slice(start, start + 100));
    if (error) throw new Error(error.message);
    for (const product of data ?? []) products.set(product.id, product);
  }

  const groups = new Map<string, { sku: string; name: string; cases: Set<string>; defectCases: Set<string>; claimedPieces: number; defectPieces: number }>();
  const allCases = new Set<string>();
  const allDefectCases = new Set<string>();
  for (const line of claimLines) {
    const group = groups.get(line.product_id) ?? {
      sku: products.get(line.product_id)?.sku ?? line.product_sku_snapshot,
      name: products.get(line.product_id)?.name ?? line.product_name_snapshot,
      cases: new Set<string>(), defectCases: new Set<string>(), claimedPieces: 0, defectPieces: 0,
    };
    const isDefect = line.rga.rga_reason_category === "product_defect";
    group.cases.add(line.rga.id);
    group.claimedPieces += Number(line.quantity_requested);
    allCases.add(line.rga.id);
    if (isDefect) {
      group.defectCases.add(line.rga.id);
      group.defectPieces += Number(line.quantity_requested);
      allDefectCases.add(line.rga.id);
    }
    groups.set(line.product_id, group);
  }
  const rows: ClaimsRow[] = [...groups].map(([productId, group]) => {
    const soldPieces = totals.get(productId)?.pieces ?? 0;
    return {
      productId, sku: group.sku, name: group.name,
      claims: group.cases.size, claimedPieces: group.claimedPieces,
      defectClaims: group.defectCases.size, defectPieces: group.defectPieces,
      soldPieces, defectRate: soldPieces > 0 ? group.defectPieces / soldPieces : null,
    };
  }).sort((a, b) => sort === "defect_rate"
    ? (b.defectRate ?? -1) - (a.defectRate ?? -1) || b.defectPieces - a.defectPieces || b.claims - a.claims || a.sku.localeCompare(b.sku)
    : b.claims - a.claims || b.defectClaims - a.defectClaims || b.claimedPieces - a.claimedPieces || a.sku.localeCompare(b.sku));
  return { rows, claimCases: allCases.size, defectCases: allDefectCases.size };
}
