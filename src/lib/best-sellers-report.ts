import "server-only";
import { getBestSellers, getBestSellerTerritories, getSellerBrands } from "@/lib/best-sellers-data";
import { productPerformanceRange } from "@/lib/product-performance";

export async function loadBestSellersReport(periodValue: string, fromValue: string, toValue: string, territoryId: string, sortValue: string, brandId = "") {
  const range = productPerformanceRange(["2y", "1y", "6m", "3m", "custom"].includes(periodValue) ? periodValue : "1y", fromValue, toValue);
  if (range.error) throw new Error(range.error);
  const [territories, brands] = await Promise.all([getBestSellerTerritories(), getSellerBrands()]);
  if (territoryId && !territories.some((item) => item.id === territoryId)) throw new Error("Select a valid territory.");
  if (brandId && !brands.some((item) => item.id === brandId)) throw new Error("Select a valid brand.");
  const sort: "pieces" | "amount" = sortValue === "amount" ? "amount" : "pieces";
  const data = await getBestSellers(range.from, range.to, territoryId, sort, brandId);
  return { data, range, sort, territoryName: territories.find((item) => item.id === territoryId)?.name ?? "All territories", brandName: brands.find((item) => item.id === brandId)?.name ?? "All brands" };
}
