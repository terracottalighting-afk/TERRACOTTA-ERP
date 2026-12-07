export type ProductFinishDetail = {
  name: string;
  category: string | null;
  subcategory: string | null;
  surfaceProcess: string | null;
  description: string | null;
};

export type ProductFinishRelationRow = {
  finish: {
    finish_name: string;
    description: string | null;
    finish_category?: { name: string } | null;
    finish_surface_process: {
      name: string;
      finish_subcategory: {
        name: string;
        finish_category: { name: string } | null;
      } | null;
    } | null;
  } | null;
};

export function productFinishDetails(rows: ProductFinishRelationRow[]): ProductFinishDetail[] {
  return rows.flatMap(({ finish }) => finish ? [{
    name: finish.finish_name,
    category: finish.finish_category?.name ?? finish.finish_surface_process?.finish_subcategory?.finish_category?.name ?? null,
    subcategory: finish.finish_surface_process?.finish_subcategory?.name ?? null,
    surfaceProcess: finish.finish_surface_process?.name ?? null,
    description: finish.description,
  }] : []);
}

export function summarizeProductFinishes(finishes: ProductFinishDetail[]) {
  const distinct = (key: "name" | "category" | "subcategory" | "surfaceProcess") =>
    [...new Set(finishes.map((finish) => finish[key]).filter((value): value is string => Boolean(value)))].join(", ") || null;
  const described = finishes.filter((finish) => finish.description);
  return {
    name: distinct("name"),
    category: distinct("category"),
    subcategory: distinct("subcategory"),
    surfaceProcess: distinct("surfaceProcess"),
    description: described.length === 1 ? described[0].description : described.map((finish) => `${finish.name}: ${finish.description}`).join("; ") || null,
  };
}
