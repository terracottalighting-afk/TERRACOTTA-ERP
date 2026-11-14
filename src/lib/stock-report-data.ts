import "server-only";
import { getNetProductSalesTotals } from "@/lib/best-sellers-data";
import { inclusiveDays, productPerformanceRange } from "@/lib/product-performance";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type StockSort = "stock" | "sellout_days";
export type StockRow = {
  productId: string;
  sku: string;
  name: string;
  status: string;
  stock: number;
  soldPieces: number;
  daysPerPiece: number | null;
  daysToSellOut: number | null;
};

export async function getStockReport(threshold: number, sort: StockSort) {
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 1_000_000) throw new Error("Enter a whole-number stock threshold between 1 and 1,000,000.");
  const { from, to } = productPerformanceRange("1y");
  const db = createSupabaseUntypedAdminClient();
  const [sales, products, balances, boxes] = await Promise.all([
    getNetProductSalesTotals(from, to, ""),
    (async () => {
      const rows: { id: string; sku: string; name: string; status: string; no_box_needed: boolean }[] = [];
      for (let start = 0; ; start += 1000) {
        const { data, error } = await db.from("product").select("id,sku,name,status,no_box_needed").neq("status", "deleted").order("id").range(start, start + 999);
        if (error) throw new Error(error.message);
        rows.push(...(data ?? []));
        if ((data ?? []).length < 1000) return rows;
      }
    })(),
    (async () => {
      const rows: { product_id: string; product_packing_box_id: string | null; quantity_available: number | string }[] = [];
      for (let start = 0; ; start += 1000) {
        const { data, error } = await db.from("inventory_balance").select("product_id,product_packing_box_id,quantity_available").gt("quantity_available", 0).order("id").range(start, start + 999);
        if (error) throw new Error(error.message);
        rows.push(...(data ?? []));
        if ((data ?? []).length < 1000) return rows;
      }
    })(),
    (async () => {
      const rows: { id: string; product_id: string }[] = [];
      for (let start = 0; ; start += 1000) {
        const { data, error } = await db.from("product_packing_box").select("id,product_id").eq("is_active", true).eq("is_required_for_sale", true).order("id").range(start, start + 999);
        if (error) throw new Error(error.message);
        rows.push(...(data ?? []));
        if ((data ?? []).length < 1000) return rows;
      }
    })(),
  ]);
  const balancesByProduct = new Map<string, { total: number; unboxed: number; byBox: Map<string, number> }>();
  for (const balance of balances) {
    const current = balancesByProduct.get(balance.product_id) ?? { total: 0, unboxed: 0, byBox: new Map<string, number>() };
    const quantity = Number(balance.quantity_available);
    current.total += quantity;
    if (balance.product_packing_box_id) current.byBox.set(balance.product_packing_box_id, (current.byBox.get(balance.product_packing_box_id) ?? 0) + quantity);
    else current.unboxed += quantity;
    balancesByProduct.set(balance.product_id, current);
  }
  const requiredBoxesByProduct = new Map<string, string[]>();
  for (const box of boxes) requiredBoxesByProduct.set(box.product_id, [...(requiredBoxesByProduct.get(box.product_id) ?? []), box.id]);
  const days = inclusiveDays(from, to);
  const rows: StockRow[] = products.map((product) => {
    const balance = balancesByProduct.get(product.id);
    const requiredBoxes = requiredBoxesByProduct.get(product.id) ?? [];
    const stock = product.no_box_needed ? balance?.unboxed ?? 0
      : requiredBoxes.length ? Math.min(...requiredBoxes.map((boxId) => balance?.byBox.get(boxId) ?? 0))
        : balance?.total ?? 0;
    const soldPieces = sales.totals.get(product.id)?.pieces ?? 0;
    const daysPerPiece = soldPieces > 0 ? days / soldPieces : null;
    return {
      productId: product.id, sku: product.sku, name: product.name, status: product.status,
      stock, soldPieces, daysPerPiece,
      daysToSellOut: stock <= 0 ? 0 : daysPerPiece === null ? null : stock * daysPerPiece,
    };
  }).filter((row) => row.stock < threshold)
    .sort((a, b) => sort === "stock"
      ? a.stock - b.stock || (a.daysToSellOut ?? Infinity) - (b.daysToSellOut ?? Infinity) || a.sku.localeCompare(b.sku)
      : (a.daysToSellOut ?? Infinity) - (b.daysToSellOut ?? Infinity) || a.stock - b.stock || a.sku.localeCompare(b.sku));
  return { from, to, rows, outOfStockCount: rows.filter((row) => row.stock <= 0).length };
}
