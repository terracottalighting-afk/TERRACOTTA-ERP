import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { missingInspectionColumn } from "@/lib/factory-inspection-rounds";
import { inspectionRequirement, type InspectionConfiguredPoint, type InspectionPlan, type InspectionSpecFacts } from "@/lib/inspection-requirements";

export type InspectionProductData = {
  vendor_purchase_order_line_id: string;
  sampled_quantity: number | null;
  finalized_at: string | null;
  finalized_by_user_id: string | null;
  finalized_checklist: InspectionPlan | null;
};

export async function readInspectionProducts(inspectionId: string) {
  const db = createSupabaseUntypedAdminClient();
  const query = async (columns: string) => {
    const products: InspectionProductData[] = [];
    for (;;) {
      const page = await db.from("factory_inspection_product").select(columns)
        .eq("factory_inspection_id", inspectionId).order("id")
        .range(products.length, products.length + 499).returns<InspectionProductData[]>();
      if (page.error) return page;
      if (!page.data?.length) return { ...page, data: products };
      products.push(...page.data);
    }
  };
  const base = "vendor_purchase_order_line_id, sampled_quantity";
  const response = await query(`${base}, finalized_at, finalized_by_user_id, finalized_checklist`);
  if (!response.error || !missingInspectionColumn(response.error.code)) return { ...response, finalizationAvailable: !response.error };
  const legacy = await query(base);
  return { ...legacy, finalizationAvailable: false };
}

export function inspectionPointsWithAreas(points: (InspectionConfiguredPoint & { area_id: string })[], areas: { id: string; area_name: string }[]) {
  const names = new Map(areas.map((area) => [area.id, area.area_name]));
  return points.map((point) => ({ ...point, area_name: names.get(point.area_id) }));
}

export async function readInspectionPlans(
  lines: { id: string; product_id: string }[],
  points: InspectionConfiguredPoint[],
  products: InspectionProductData[] = [],
) {
  const db = createSupabaseUntypedAdminClient();
  const ids = [...new Set(lines.map((line) => line.product_id))];
  const facts = new Map<string, InspectionSpecFacts>();
  for (let index = 0; index < ids.length; index += 100) {
    const batch = ids.slice(index, index + 100);
    const [specs, hanging] = await Promise.all([
      db.from("product_spec_attribute").select("product_id, attribute_name, attribute_value").in("product_id", batch).eq("is_active", true)
        .or("attribute_name.ilike.*integrated*led*,attribute_name.ilike.*dimmable*"),
      db.from("product_hanging_config").select("product_id, mounting_type").in("product_id", batch).eq("is_active", true),
    ]);
    if (specs.error || hanging.error) throw new Error(specs.error?.message ?? hanging.error?.message);
    for (const id of batch) {
      const saved = (specs.data ?? []).filter((spec) => spec.product_id === id);
      const flag = (names: string[]) => {
        const values = new Set(saved.filter((spec) => names.includes(spec.attribute_name.trim().toLowerCase().replace(/\s+/g, " ")))
          .map((spec) => spec.attribute_value?.trim().toLowerCase()));
        return values.size === 1 && (values.has("yes") || values.has("no")) ? values.has("yes") : undefined;
      };
      const mounts = new Set((hanging.data ?? []).filter((row) => row.product_id === id).map((row) => row.mounting_type));
      facts.set(id, {
        integratedLed: flag(["integrated led", "integrated led fixture"]),
        dimmable: flag(["dimmable"]),
        mountingType: mounts.size === 1 ? [...mounts][0] ?? undefined : undefined,
      });
    }
  }
  return Object.fromEntries(lines.map((line) => [
    line.id,
    products.find((product) => product.vendor_purchase_order_line_id === line.id)?.finalized_checklist ??
      Object.fromEntries(points.map((point) => [point.id, inspectionRequirement(point.point_name, facts.get(line.product_id) ?? {}, point.area_name)])),
  ])) as Record<string, InspectionPlan>;
}
