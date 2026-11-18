type PackingLine = { id: string };

type PackingLineAllocation = {
  boxQuantityShipped: number;
  packingListLineId: string;
  warehouseId: string | null;
  warehouseLocationId: string | null;
};

export function allPackingLinesHaveWarehouseLocations(
  lines: PackingLine[],
  allocations: PackingLineAllocation[],
) {
  return (
    lines.length > 0 &&
    lines.every((line) => {
      const lineAllocations = allocations.filter(
        (allocation) =>
          allocation.packingListLineId === line.id &&
          allocation.boxQuantityShipped > 0,
      );
      return (
        lineAllocations.length > 0 &&
        lineAllocations.every(
          (allocation) =>
            Boolean(allocation.warehouseId) &&
            Boolean(allocation.warehouseLocationId),
        )
      );
    })
  );
}
