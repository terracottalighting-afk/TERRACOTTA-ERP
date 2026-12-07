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

export function summarizePreparationBoxPicks(
  selectedSets: number,
  requiredBoxes: { id: string; label: string; hasDetails?: boolean }[],
  picks: { boxId: string | null; quantity: number }[],
  noBoxNeeded = false,
) {
  const totals = new Map<string | null, number>();
  for (const { boxId, quantity } of picks) {
    totals.set(boxId, (totals.get(boxId) ?? 0) + quantity);
  }

  const boxes = requiredBoxes.map(({ id, label }) => ({
    id,
    label,
    required: selectedSets,
    selected: totals.get(id) ?? 0,
  }));
  const completeSets = boxes.length ? Math.min(selectedSets, ...boxes.map((box) => box.selected)) : 0;
  const missingBoxSetup = !noBoxNeeded && boxes.length === 0;
  const missingBoxDetails = noBoxNeeded ? [] : requiredBoxes.filter((box) => box.hasDetails === false).map((box) => box.label);
  const incomplete = !noBoxNeeded && (missingBoxSetup || missingBoxDetails.length > 0 ||
    boxes.some((box) => box.selected !== box.required) ||
    picks.some((pick) => !boxes.some((box) => box.id === pick.boxId)));
  return { boxes, completeSets, incomplete, missingBoxSetup, missingBoxDetails };
}

function boxName(label?: string | null) {
  const name = label?.trim();
  return name && name.toLowerCase() !== "no packing box" ? name : null;
}

export function packingBoxLabel(sequence: number, label?: string | null) {
  const name = boxName(label);
  return name ? `Box ${sequence}: ${name}` : `Box ${sequence}`;
}

export function preparationBoxLabel(sequence: number, label?: string | null) {
  const number = packingBoxLabel(sequence);
  const name = boxName(label);
  return !name || name.replace(/\s+/g, " ").toLowerCase() === number.toLowerCase()
    ? number
    : `${number} — ${name}`;
}

export function hasPackingBoxDetails(box: {
  box_label: string | null;
  notes?: string | null;
  box_length: number | null;
  box_width: number | null;
  box_height: number | null;
  gross_weight: number | null;
}) {
  return Boolean(boxName(box.box_label) || box.notes?.trim() ||
    [box.box_length, box.box_width, box.box_height, box.gross_weight].some((value) => value !== null && Number.isFinite(Number(value)) && Number(value) > 0));
}

type SavedPackingBoxRow = PreparationMeasurementRow & {
  box_label_snapshot: string | null;
  box_sequence_snapshot: number;
};

type PackingBoxDisplayRow = {
  description: string;
  quantity: number | null;
  dimensionsInches: number[] | null;
  volumePerBoxCbm: number | null;
  lineVolumeCbm: number | null;
  missingDimensionsNote: string | null;
  grossWeightPerBoxLb: number | null;
  lineWeightLb: number | null;
  missingGrossWeightNote: string | null;
};

function unavailablePackingBox(
  description: string,
  missingDimensionsNote: string,
  missingGrossWeightNote: string | null,
): PackingBoxDisplayRow {
  return {
    description, quantity: null, dimensionsInches: null, volumePerBoxCbm: null, lineVolumeCbm: null, missingDimensionsNote,
    grossWeightPerBoxLb: null, lineWeightLb: null, missingGrossWeightNote,
  };
}

export function summarizeSavedPackingBoxes(rows: SavedPackingBoxRow[]) {
  const verifiedBoxes = new Map<string, Pick<PackingBoxDisplayRow, "description" | "dimensionsInches" | "grossWeightPerBoxLb"> & { quantity: number }>();
  let hasUnavailableDetails = rows.length === 0;
  let hasUnboxedUnits = false;
  for (const row of rows) {
    const quantity = Number(row.box_quantity_shipped);
    const hasQuantity = Number.isFinite(quantity) && quantity > 0;
    const label = row.box_label_snapshot?.trim().toLowerCase();
    if (!row.product_packing_box_id && label === "no packing box" && hasQuantity) {
      hasUnboxedUnits = true;
      continue;
    }
    // A linked allocation can point to a legacy placeholder. Use the saved
    // shipment snapshot as evidence, independent of later catalog edits.
    const hasDetails = hasPackingBoxDetails({
      box_label: row.box_label_snapshot,
      box_length: row.box_length_snapshot,
      box_width: row.box_width_snapshot,
      box_height: row.box_height_snapshot,
      gross_weight: row.gross_weight_snapshot,
    });
    if (!row.product_packing_box_id || !hasQuantity || !hasDetails) {
      hasUnavailableDetails = true;
      continue;
    }
    const description = packingBoxLabel(row.box_sequence_snapshot, row.box_label_snapshot);
    // Shipment snapshots already store inches and pounds, regardless of the product box's display units.
    const { dimensions: dimensionsInches, weight: grossWeightPerBoxLb } = preparationMeasurements(row);
    const key = JSON.stringify([row.product_packing_box_id, description, dimensionsInches, grossWeightPerBoxLb]);
    const existing = verifiedBoxes.get(key);
    if (existing) existing.quantity += quantity;
    else verifiedBoxes.set(key, { description, quantity, dimensionsInches, grossWeightPerBoxLb });
  }
  const displayRows: PackingBoxDisplayRow[] = [...verifiedBoxes.values()].map((box) => {
    const volumePerBoxCbm = box.dimensionsInches?.reduce((volume, dimension) => volume * dimension * 0.0254, 1) ?? null;
    return {
      ...box,
      volumePerBoxCbm,
      lineVolumeCbm: volumePerBoxCbm === null ? null : volumePerBoxCbm * box.quantity,
      missingDimensionsNote: volumePerBoxCbm === null ? "Dimensions not recorded" : null,
      lineWeightLb: box.grossWeightPerBoxLb === null ? null : box.grossWeightPerBoxLb * box.quantity,
      missingGrossWeightNote: box.grossWeightPerBoxLb === null ? "Gross weight not recorded" : null,
    };
  });
  const verifiedQuantity = displayRows.reduce((total, box) => total + (box.quantity ?? 0), 0);
  if (hasUnboxedUnits) displayRows.push(unavailablePackingBox("Unboxed", "No box dimensions for unboxed units", null));
  if (hasUnavailableDetails) displayRows.push(unavailablePackingBox("Packing details unavailable", "No verified box dimensions", "No verified box gross weight"));
  return { displayRows, verifiedQuantity, hasUnavailableDetails };
}

export function summarizePackingListVolume(rows: PackingBoxDisplayRow[]) {
  let volumeCbm: number | null = null;
  let isComplete = rows.length > 0;
  for (const row of rows) {
    if (row.lineVolumeCbm === null) isComplete = false;
    else volumeCbm = (volumeCbm ?? 0) + row.lineVolumeCbm;
  }
  return { volumeCbm, isComplete };
}

export function summarizePackingListWeight(rows: PackingBoxDisplayRow[]) {
  let weightLb: number | null = null;
  let hasMissingWeight = false;
  for (const row of rows) {
    if (row.missingGrossWeightNote) hasMissingWeight = true;
    if (row.lineWeightLb !== null) weightLb = (weightLb ?? 0) + row.lineWeightLb;
  }
  return { weightLb, isComplete: weightLb !== null && !hasMissingWeight, hasMissingWeight };
}

type PreparationMeasurementRow = {
  product_packing_box_id: string | null;
  box_quantity_shipped: number;
  gross_weight_snapshot: number | null;
  box_length_snapshot: number | null;
  box_width_snapshot: number | null;
  box_height_snapshot: number | null;
};

export function preparationMeasurements(row: PreparationMeasurementRow) {
  const positive = (value: number | null) => Number.isFinite(Number(value)) && Number(value) > 0;
  const dimensions = [row.box_length_snapshot, row.box_width_snapshot, row.box_height_snapshot];
  return {
    weight: positive(row.gross_weight_snapshot) ? Number(row.gross_weight_snapshot) : null,
    dimensions: dimensions.every(positive) ? dimensions.map(Number) : null,
  };
}

export function summarizePreparationMeasurements(rows: PreparationMeasurementRow[]) {
  const weight = { known: 0, missingBoxes: 0, missingItems: 0 };
  const volume = { known: 0, missingBoxes: 0, missingItems: 0 };
  for (const row of rows) {
    const quantity = Number(row.box_quantity_shipped);
    if (quantity <= 0) continue;
    const measurements = preparationMeasurements(row);
    const missingQuantity = row.product_packing_box_id ? "missingBoxes" : "missingItems";
    if (measurements.weight === null) weight[missingQuantity] += quantity;
    else weight.known += measurements.weight * quantity;
    if (measurements.dimensions === null) volume[missingQuantity] += quantity;
    else {
      const [length, width, height] = measurements.dimensions;
      volume.known += length * width * height * quantity;
    }
  }
  return { weight, volume };
}
