export type RequiredInventoryBox = {
  id: string;
  label: string;
  quantityPerSet: number;
};

type SetBalance = {
  boxId: string | null;
  warehouseId: string;
  warehouseName: string;
  warehouseInactive: boolean;
  onHand: number;
  usableForSets: boolean;
};

export function inventorySetsByWarehouse<T extends SetBalance>(balances: T[], requirements: RequiredInventoryBox[]) {
  if (!requirements.length) return [];
  const byWarehouse = new Map<string, T[]>();
  for (const balance of balances) {
    const warehouse = byWarehouse.get(balance.warehouseId);
    if (warehouse) warehouse.push(balance);
    else byWarehouse.set(balance.warehouseId, [balance]);
  }
  const ids = new Set(requirements.map((box) => box.id));
  return [...byWarehouse.values()].map((warehouse) => {
    const { warehouseId, warehouseName, warehouseInactive } = warehouse[0];
    const boxes = requirements.map((box) => {
      const locations = warehouse.filter((row) => row.boxId === box.id);
      // Inventory balances are stored to three decimal places.
      const total = locations.reduce((sum, row) => sum + Math.round(row.onHand * 1000), 0) / 1000;
      const usable = locations.reduce((sum, row) => sum + (row.usableForSets ? Math.round(row.onHand * 1000) : 0), 0) / 1000;
      return { ...box, locations, total, usable, excluded: Math.round((total - usable) * 1000) / 1000 };
    });
    const completeSets = Math.min(...boxes.map((box) => Math.floor(box.usable / box.quantityPerSet)));
    const requiredBoxes = boxes.map((box) => {
      const used = completeSets * box.quantityPerSet;
      const unmatched = box.usable - used;
      return { ...box, used, unmatched, shortageForNextSet: Math.max(0, box.quantityPerSet - unmatched) };
    });
    return {
      warehouseId, warehouseName, warehouseInactive, completeSets, requiredBoxes,
      unmatched: requiredBoxes.reduce((sum, box) => sum + box.unmatched, 0),
      otherBalances: warehouse.filter((row) => !row.boxId || !ids.has(row.boxId)),
    };
  }).sort((a, b) => a.warehouseName.localeCompare(b.warehouseName));
}
