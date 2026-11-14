import "server-only";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type PriceBasis = "default_price" | "imap_price" | "msrp_price";
export type DistributionRow = { label: string; count: number; percent: number };
export type ProductDistributionsData = {
  total: number;
  types: DistributionRow[];
  styles: DistributionRow[];
  prices: DistributionRow[];
  priceBasis: PriceBasis;
};

type Product = {
  product_subcategory_id: string | null;
  signature_suite_id: string | null;
  default_price: number | string | null;
  imap_price: number | string | null;
  msrp_price: number | string | null;
  currency: string;
};

const priceBands = [
  { label: "$1–$300", max: 300 },
  { label: "$301–$600", max: 600 },
  { label: "$601–$1,000", max: 1000 },
  { label: "$1,001–$1,500", max: 1500 },
  { label: "$1,501–$2,000", max: 2000 },
  { label: "Over $2,000", max: Infinity },
] as const;

function rows(counts: Map<string, number>, total: number) {
  return [...counts].map(([label, count]) => ({ label, count, percent: total ? count / total * 100 : 0 }));
}

export async function getProductDistributions(brandId: string, priceBasis: PriceBasis): Promise<ProductDistributionsData> {
  const db = createSupabaseUntypedAdminClient();
  const [products, subcategoriesResult, suitesResult] = await Promise.all([
    (async () => {
      const items: Product[] = [];
      for (let start = 0; ; start += 1000) {
        let query = db.from("product").select("product_subcategory_id,signature_suite_id,default_price,imap_price,msrp_price,currency").neq("status", "deleted");
        if (brandId) query = query.eq("brand_id", brandId);
        const { data, error } = await query.order("id").range(start, start + 999);
        if (error) throw new Error(error.message);
        items.push(...(data ?? []));
        if ((data ?? []).length < 1000) return items;
      }
    })(),
    db.from("product_subcategory").select("id,name"),
    db.from("product_signature_suite").select("id,name"),
  ]);
  if (subcategoriesResult.error || suitesResult.error) throw new Error(subcategoriesResult.error?.message ?? suitesResult.error!.message);
  const subcategories = new Map((subcategoriesResult.data ?? []).map((item) => [item.id, item.name]));
  const suites = new Map((suitesResult.data ?? []).map((item) => [item.id, item.name]));
  const typeCounts = new Map<string, number>();
  const styleCounts = new Map<string, number>();
  const priceCounts = new Map<string, number>(priceBands.map((band) => [band.label, 0]));
  priceCounts.set("Unpriced / $0", 0);
  priceCounts.set("Non-USD price", 0);
  const increment = (counts: Map<string, number>, label: string) => counts.set(label, (counts.get(label) ?? 0) + 1);
  for (const product of products) {
    increment(typeCounts, subcategories.get(product.product_subcategory_id ?? "") ?? "Unassigned type");
    increment(styleCounts, suites.get(product.signature_suite_id ?? "") ?? "Unassigned Style / Suite");
    const price = product[priceBasis] === null ? null : Number(product[priceBasis]);
    if (price === null || !Number.isFinite(price) || price <= 0) increment(priceCounts, "Unpriced / $0");
    else if (product.currency !== "USD") increment(priceCounts, "Non-USD price");
    else increment(priceCounts, priceBands.find((band) => price <= band.max)!.label);
  }
  const total = products.length;
  return {
    total, priceBasis,
    types: rows(typeCounts, total).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    styles: rows(styleCounts, total).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    prices: rows(priceCounts, total),
  };
}
