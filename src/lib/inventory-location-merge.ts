type InventoryLocationRow = {
  id: string | null;
  box_id: string | null;
  location_id: string;
  condition: string;
  on_hand: number;
  is_deleted: boolean;
};

export function mergeNewInventoryLocationRows<T extends InventoryLocationRow>(rows: T[]): T[] {
  const merged: T[] = [];
  const activeByKey = new Map<string, T>();

  for (const row of rows) {
    const copy = { ...row };
    const key = JSON.stringify([copy.box_id, copy.location_id, copy.condition]);
    const existing = activeByKey.get(key);

    if (copy.id === null && existing && !copy.is_deleted) {
      existing.on_hand += copy.on_hand;
      continue;
    }

    merged.push(copy);
    if (!copy.is_deleted && !existing) activeByKey.set(key, copy);
  }

  return merged;
}
