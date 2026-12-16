import { NextRequest, NextResponse } from "next/server";
import { searchPerformanceProducts } from "@/lib/product-performance-data";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: NextRequest) {
  const denied = await denyUnlessStaffMayUse("reports.dashboard");
  if (denied) return denied;
  const query = request.nextUrl.searchParams.get("q") ?? "";
  if (query.trim().length < 2) return NextResponse.json({ products: [] }, { headers: { "Cache-Control": "no-store" } });

  try {
    const products = (await searchPerformanceProducts(query)).slice(0, 10);
    return NextResponse.json({ products }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Product suggestions are unavailable." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
