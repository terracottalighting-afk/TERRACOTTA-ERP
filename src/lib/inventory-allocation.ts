export type AllocationRow = {
  id: string | null;
  boxId: string | null;
  onHand: number;
  currentAllocated: number;
  committedAllocated: number;
  eligible: boolean;
};

export function distributeSkuAllocation(
  rows: AllocationRow[],
  requiredBoxIds: string[],
  noBoxNeeded: boolean,
  target: number,
) {
  if (!Number.isInteger(target) || target < 0) {
    throw new Error("Allocated quantity must be a whole number zero or higher.");
  }
  if (!noBoxNeeded && !requiredBoxIds.length && target > 0) {
    throw new Error("Define a required packing box before allocating this SKU.");
  }

  const groups = noBoxNeeded ? [null] : requiredBoxIds;
  const allocations = rows.map((row) => groups.some((boxId) => boxId === row.boxId)
    ? row.committedAllocated
    : Math.max(row.currentAllocated, row.committedAllocated));

  for (const boxId of groups) {
    const indexes = rows.flatMap((row, index) => row.boxId === boxId ? [index] : []);
    let remaining = target - indexes.reduce((sum, index) => sum + allocations[index], 0);
    if (remaining < 0) {
      throw new Error("Allocated quantity cannot be lower than existing order reservations.");
    }

    for (const index of indexes) {
      const row = rows[index];
      if (allocations[index] > row.onHand) {
        throw new Error("A location has less stock than its existing order reservations.");
      }
      const preserved = Math.min(remaining, Math.max(0, Math.min(row.currentAllocated, row.onHand) - allocations[index]));
      allocations[index] += preserved;
      remaining -= preserved;
    }

    for (const index of indexes) {
      const row = rows[index];
      if (!row.eligible) continue;
      const added = Math.min(remaining, row.onHand - allocations[index]);
      allocations[index] += added;
      remaining -= added;
    }

    if (remaining > 0) {
      throw new Error("Allocated quantity exceeds regular stock available for a required box.");
    }
  }

  rows.forEach((row, index) => {
    if (allocations[index] > row.onHand) {
      throw new Error("A location has less stock than its existing allocation.");
    }
  });
  return allocations;
}
