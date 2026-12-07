export type InventoryQuantityRow = {
  product_packing_box_id: string | null;
  quantity_on_hand: number;
  quantity_allocated?: number;
};

export type SellableInventoryQuantityRow = InventoryQuantityRow & {
  inventory_condition: string;
  location_is_pickable: boolean;
  zone_code?: string | null;
};

export function isDemolishedZone(zoneCode: string | null | undefined) {
  return zoneCode?.trim().toUpperCase().replace(/[\s_-]+/g, " ") === "DEMOLISHED ZONE";
}

export function isQuarantineZone(zoneCode: string | null | undefined) {
  return zoneCode?.trim().toUpperCase().replace(/[\s_-]+/g, " ") === "QUARANTINE ZONE";
}

export function isDemolishedBalance(row: { inventory_condition: string; zone_code?: string | null }) {
  return row.inventory_condition === "demolished_trash" || isDemolishedZone(row.zone_code);
}

export function isUnassignedInventoryBalance(row: { inventory_condition: string; location_code: string }) {
  return row.location_code === "UNSPECIFIED-PICK";
}

export function physicalSkuOnHand(
  rows: (InventoryQuantityRow & { inventory_condition: string; zone_code?: string | null })[],
  requiredBoxIds: string[],
  noBoxNeeded: boolean,
) {
  return completeSkuOnHand(
    rows.filter((row) => !isDemolishedBalance(row)),
    requiredBoxIds,
    noBoxNeeded,
  );
}

export function unassignedStockNeeded(
  rows: (InventoryQuantityRow & { inventory_condition: string; zone_code?: string | null })[],
  requiredBoxIds: string[],
  noBoxNeeded: boolean,
  expected: number,
): { boxId: string | null; quantity: number }[] {
  if (!Number.isSafeInteger(expected) || expected < 0) {
    throw new Error(noBoxNeeded
      ? "Enter the expected physical units as a whole number zero or higher."
      : "Expected physical inventory must be a whole number zero or higher.");
  }
  const physicalRows = rows.filter((row) => !isDemolishedBalance(row));
  const current = completeSkuOnHand(physicalRows, requiredBoxIds, noBoxNeeded);
  if (expected < current) {
    const quantityLabel = noBoxNeeded ? (current === 1 ? "unit" : "units") : "complete SKU sets";
    throw new Error(`Location quantities total ${current} ${quantityLabel}, but expected physical total is ${expected}. Reduce a location quantity or increase the expected total.`);
  }
  if (noBoxNeeded) {
    return expected > current ? [{ boxId: null, quantity: expected - current }] : [];
  }
  if (!requiredBoxIds.length) {
    if (expected > 0) throw new Error("Define a required packing box before entering physical inventory for this SKU.");
    return [];
  }
  return requiredBoxIds.flatMap((boxId) => {
    const boxTotal = physicalRows
      .filter((row) => row.product_packing_box_id === boxId)
      .reduce((sum, row) => sum + row.quantity_on_hand, 0);
    return expected > boxTotal ? [{ boxId, quantity: expected - boxTotal }] : [];
  });
}

export function inventoryLocationSavePlan(
  rows: Omit<SellableInventoryQuantityRow, "location_is_pickable">[],
  requiredBoxIds: string[],
  noBoxNeeded: boolean,
  expected: number | null,
) {
  if (!noBoxNeeded && requiredBoxIds.length > 1) {
    // The save RPC checks the global box totals. Warehouse-level set counts are shown separately.
    return { expectedOnHand: physicalSkuOnHand(rows, requiredBoxIds, false), unassignedNeeds: [] };
  }
  if (expected === null) throw new Error(noBoxNeeded
    ? "Enter the expected physical units as a whole number zero or higher."
    : "Enter a whole proposed physical total of zero or higher.");
  return { expectedOnHand: expected, unassignedNeeds: unassignedStockNeeded(rows, requiredBoxIds, noBoxNeeded, expected) };
}

export function completeSkuOnHand(rows: InventoryQuantityRow[], requiredBoxIds: string[], noBoxNeeded: boolean) {
  if (noBoxNeeded) {
    return rows.filter((row) => row.product_packing_box_id === null)
      .reduce((total, row) => total + row.quantity_on_hand, 0);
  }
  if (!requiredBoxIds.length) return 0;
  return Math.min(...requiredBoxIds.map((boxId) => rows
    .filter((row) => row.product_packing_box_id === boxId)
    .reduce((total, row) => total + row.quantity_on_hand, 0)));
}

export function sellableSkuOnHand(rows: SellableInventoryQuantityRow[], requiredBoxIds: string[], noBoxNeeded: boolean) {
  return completeSkuOnHand(
    rows.filter((row) => row.inventory_condition === "regular" && row.location_is_pickable && !isDemolishedZone(row.zone_code)),
    requiredBoxIds,
    noBoxNeeded,
  );
}

export function skuAllocatedQuantity(rows: InventoryQuantityRow[], requiredBoxIds: string[], noBoxNeeded: boolean) {
  if (noBoxNeeded) {
    return rows.filter((row) => row.product_packing_box_id === null)
      .reduce((total, row) => total + (row.quantity_allocated ?? 0), 0);
  }
  if (!requiredBoxIds.length) return 0;
  return Math.max(...requiredBoxIds.map((boxId) => rows
    .filter((row) => row.product_packing_box_id === boxId)
    .reduce((total, row) => total + (row.quantity_allocated ?? 0), 0)));
}

