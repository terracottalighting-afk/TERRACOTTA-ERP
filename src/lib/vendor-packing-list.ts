export type PackingBox = { label: string | null; width: number; depth: number; height: number };

export type ContainerPackingLine = {
  id: string;
  vendor_id: string;
  vendor_name: string;
  vendor_email: string | null;
  po_number: string;
  sku: string;
  name: string;
  hs_code: string | null;
  quantity_packed: number;
  pieces_per_carton: number;
  recorded_carton_count: number | null;
  packing_boxes: PackingBox[];
};

export type VendorPackingGroup<Line extends ContainerPackingLine = ContainerPackingLine> = {
  id: string;
  name: string;
  email: string | null;
  lines: Line[];
};

export function groupContainerPackingLines<Line extends ContainerPackingLine>(lines: Line[]) {
  const groups = new Map<string, VendorPackingGroup<Line>>();
  for (const line of lines) {
    const group = groups.get(line.vendor_id) ?? { id: line.vendor_id, name: line.vendor_name, email: line.vendor_email, lines: [] };
    group.lines.push(line);
    groups.set(line.vendor_id, group);
  }
  return [...groups.values()].sort((left, right) => left.name.localeCompare(right.name));
}

export function packingForLine(line: ContainerPackingLine) {
  return vendorPackingLine(line.quantity_packed, line.pieces_per_carton, line.recorded_carton_count, line.packing_boxes);
}

const cubicInchesPerCubicMeter = 61_023.744;
const cbmPrecision = 6;

export function vendorPackingLine(units: number, piecesPerCarton: number, savedBoxCount: number | null, packingBoxes: PackingBox[]) {
  const boxTypes = packingBoxes.map((box, index) => ({
    ...box,
    label: box.label || `Box ${index + 1}`,
    cbm: box.width > 0 && box.depth > 0 && box.height > 0
      ? box.width * box.depth * box.height / cubicInchesPerCubicMeter : null,
  }));
  const sets = piecesPerCarton > 0 && boxTypes.length ? Math.ceil(units / piecesPerCarton) : null;
  const calculatedBoxes = sets === null ? null : sets * boxTypes.length;
  const boxes = savedBoxCount ?? calculatedBoxes;
  const countPerType = boxTypes.length === 1 ? boxes : boxes === calculatedBoxes ? sets : null;
  const hasDimensions = boxTypes.length > 0 && boxTypes.every((box) => box.cbm !== null);
  const volume = countPerType === null || !hasDimensions ? null
    : boxTypes.reduce((total, box) => total + (box.cbm ?? 0), 0) * countPerType;
  return {
    units, boxes, boxTypes, volume,
    boxesPerUnit: sets === null ? null : boxTypes.length / piecesPerCarton,
    unmatchedCount: countPerType === null && savedBoxCount !== null && boxTypes.length > 1,
  };
}

export function vendorPackingTotals(rows: Pick<ReturnType<typeof vendorPackingLine>, "units" | "boxes" | "volume">[]) {
  return {
    units: rows.reduce((total, row) => total + row.units, 0),
    boxes: rows.some((row) => row.boxes === null) ? null : rows.reduce((total, row) => total + (row.boxes ?? 0), 0),
    volume: rows.some((row) => row.volume === null) ? null : rows.reduce((total, row) => total + (row.volume ?? 0), 0),
  };
}

export function packingVolumeLabel(volume: number | null) {
  // Keep rounding at the display boundary for boxes, product lines, and the document total.
  return volume === null ? "Not set" : `${volume.toFixed(cbmPrecision)} m³`;
}
