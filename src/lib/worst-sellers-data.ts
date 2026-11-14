import "server-only";
import { getNetProductSalesTotals } from "@/lib/best-sellers-data";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type WorstSeller = { productId: string; sku: string; name: string; status: string; pieces: number };
type Product = { id: string; sku: string; name: string; status: string };

export async function getWorstSellers(from: string, to: string, threshold: number, brandId = "") {
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 1_000_000) throw new Error("Enter a whole-number threshold between 1 and 1,000,000.");
  const db = createSupabaseUntypedAdminClient();
  const [{ totals, unlinkedCreditsByProduct }, products] = await Promise.all([
    getNetProductSalesTotals(from, to, ""),
    (async () => {
      const rows: Product[] = [];
      for (let start = 0; ; start += 1000) {
        let query = db.from("product").select("id,sku,name,status").neq("status", "deleted");
        if (brandId) query = query.eq("brand_id", brandId);
        const { data, error } = await query.order("id").range(start, start + 999);
        if (error) throw new Error(error.message);
        rows.push(...(data ?? []));
        if ((data ?? []).length < 1000) return rows;
      }
    })(),
  ]);
  const rows: WorstSeller[] = products.map((product) => ({
    productId: product.id,
    sku: product.sku,
    name: product.name,
    status: product.status,
    pieces: totals.get(product.id)?.pieces ?? 0,
  })).filter((product) => product.pieces < threshold)
    .sort((a, b) => (a.pieces === 0 && b.pieces !== 0 ? -1 : b.pieces === 0 && a.pieces !== 0 ? 1 : a.pieces - b.pieces) || a.sku.localeCompare(b.sku));
  return { rows, zeroCount: rows.filter((row) => row.pieces === 0).length, unlinkedCredits: products.reduce((count, product) => count + (unlinkedCreditsByProduct.get(product.id) ?? 0), 0) };
}
