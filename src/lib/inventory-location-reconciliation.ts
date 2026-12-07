import { distributeSkuAllocation } from "./inventory-allocation";
import { mergeNewInventoryLocationRows } from "./inventory-location-merge";
import { isDemolishedZone } from "./inventory-quantity";

export const UNSPECIFIED_PICK_LOCATION_CODE = "UNSPECIFIED-PICK";
export const DEFAULT_INVENTORY_BOX_TOKEN = "__create_default_box_1__";
export const BOX_ASSIGNMENT_NEEDED = "Box assignment needed";

export type InventorySaveRow = {
  id: string | null;
  box_id: string | null;
  location_id: string;
  condition: string;
  on_hand: number;
  allocated: number;
  current_allocated: number;
  is_deleted: boolean;
};

export function inventoryLocationCondition(condition: string, locationCode: string | undefined, zoneCode: string | null | undefined, holdUnassigned: boolean) {
  if (isDemolishedZone(zoneCode)) return "demolished_trash";
  if (locationCode === UNSPECIFIED_PICK_LOCATION_CODE && (condition === "regular" || condition === "hold")) {
    return holdUnassigned ? "hold" : "regular";
  }
  return condition;
}

export function addInventoryUnassignedStock(
  rows: InventorySaveRow[],
  needs: { boxId: string | null; quantity: number }[],
  fallbackId: string,
  holdUnassigned: boolean,
) {
  // Merging new rows below also adds the remainder to an existing balance at this location.
  for (const need of needs) {
    rows.push({
      id: null, box_id: need.boxId, location_id: fallbackId,
      condition: holdUnassigned ? "hold" : "regular",
      on_hand: need.quantity, allocated: 0, current_allocated: 0, is_deleted: false,
    });
  }
}

type UnassignedBalance = { locationId: string | null; boxId: string | null; condition: string; quantity: number };

export function inventoryUnassignedAdditions(
  before: UnassignedBalance[],
  after: UnassignedBalance[],
  isUnassigned: (locationId: string) => boolean,
  automatic: UnassignedBalance[] = [],
) {
  const changes = new Map<string, UnassignedBalance & { locationId: string }>();
  const keyFor = ({ locationId, boxId, condition }: UnassignedBalance) => JSON.stringify([locationId, boxId, condition]);
  for (const [balances, direction] of [[before, -1], [after, 1]] as const) {
    for (const balance of balances) {
      const { locationId, quantity } = balance;
      if (!locationId || !isUnassigned(locationId)) continue;
      const key = keyFor(balance);
      const change = changes.get(key) ?? { ...balance, locationId, quantity: 0 };
      change.quantity += direction * Math.round(quantity * 1000);
      changes.set(key, change);
    }
  }
  for (const balance of automatic) {
    const change = changes.get(keyFor(balance));
    if (change) change.quantity = Math.max(change.quantity, Math.round(balance.quantity * 1000));
  }
  return [...changes.entries()].filter(([, change]) => change.quantity > 0)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([, change]) => ({ ...change, quantity: change.quantity / 1000 }));
}

export function inventoryUnassignedConfirmation(additions: ReturnType<typeof inventoryUnassignedAdditions>, hold: boolean) {
  return JSON.stringify([hold, additions.map(({ locationId, boxId, condition, quantity }) => [locationId, boxId, condition, quantity])]);
}

export function allocateInventoryLocationRows(
  rows: InventorySaveRow[],
  requiredBoxIds: string[],
  noBoxNeeded: boolean,
  allocated: number,
  isPickable: (locationId: string) => boolean,
  committedByBalance: ReadonlyMap<string, number>,
) {
  const merged = mergeNewInventoryLocationRows(rows);
  const allocations = distributeSkuAllocation(
    merged.map((row) => ({
      id: row.id, boxId: row.box_id, onHand: row.on_hand,
      currentAllocated: row.current_allocated,
      committedAllocated: row.id ? committedByBalance.get(row.id) ?? 0 : 0,
      eligible: row.condition === "regular" && isPickable(row.location_id),
    })),
    requiredBoxIds, noBoxNeeded, allocated,
  );
  return merged.map((row, index) => ({ ...row, allocated: allocations[index] }));
}
