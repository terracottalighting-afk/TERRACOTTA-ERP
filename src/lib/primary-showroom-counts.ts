import "server-only";

import { cache } from "react";
import { isMarketingMaterialsCategory } from "@/lib/product-setup-category";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { isMarketingShowroomDisplay, type ShowroomDisplayIdentity } from "./primary-showroom-eligibility";

const pageSize = 500;

export const getMarketingShowroomProducts = cache(async () => {
  const db = createSupabaseUntypedAdminClient();
  const { data: categories, error } = await db.from("product_category").select("id,name").ilike("name", "%marketing%");
  if (error) throw new Error(error.message);
  const categoryIds = (categories ?? []).filter(({ name }) => isMarketingMaterialsCategory(name)).map(({ id }) => id);
  const ids = new Set<string>();
  const skus = new Set<string>();
  if (categoryIds.length) {
    for (let start = 0; ; start += pageSize) {
      const { data, error: productError } = await db.from("product").select("id,sku")
        .in("product_category_id", categoryIds).order("id").range(start, start + pageSize - 1);
      if (productError) throw new Error(productError.message);
      for (const product of data ?? []) {
        ids.add(product.id);
        skus.add(product.sku.trim().toLowerCase());
      }
      if ((data?.length ?? 0) < pageSize) break;
    }
  }
  return { ids, skus };
});

export async function getPrimaryShowroomDisplayTotals(enrollmentIds: string[], onlyWithMarketing = false) {
  const totals = new Map<string, { counted: number; excludedMarketing: boolean }>();
  if (!enrollmentIds.length) return totals;
  const marketing = await getMarketingShowroomProducts();
  if (onlyWithMarketing && !marketing.ids.size) return totals;
  const db = createSupabaseUntypedAdminClient();
  const ids = [...new Set(enrollmentIds)];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const batch = ids.slice(offset, offset + 100);
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await db.from("showroom_display")
        .select("primary_showroom_enrollment_id,product_id,sku_snapshot")
        .in("primary_showroom_enrollment_id", batch)
        .eq("display_status", "active").eq("counts_toward_primary_showroom", true)
        .order("id").range(start, start + pageSize - 1);
      if (error) throw new Error(error.message);
      for (const display of (data ?? []) as (ShowroomDisplayIdentity & { primary_showroom_enrollment_id: string })[]) {
        const total = totals.get(display.primary_showroom_enrollment_id) ?? { counted: 0, excludedMarketing: false };
        if (isMarketingShowroomDisplay(display, marketing)) total.excludedMarketing = true;
        else total.counted++;
        totals.set(display.primary_showroom_enrollment_id, total);
      }
      if ((data?.length ?? 0) < pageSize) break;
    }
  }
  return totals;
}

export async function activeShowroomCounts<T extends { id?: string; current_display_count?: number | string | null }>(enrollments: T[]) {
  const totals = await getPrimaryShowroomDisplayTotals(enrollments.flatMap(({ id }) => id ? [id] : []), true);
  return enrollments.map((enrollment) => {
    const total = enrollment.id ? totals.get(enrollment.id) : undefined;
    // Keep the enrollment's saved count unless tracked marketing displays would affect it.
    return total?.excludedMarketing ? { ...enrollment, current_display_count: total.counted } : enrollment;
  });
}
