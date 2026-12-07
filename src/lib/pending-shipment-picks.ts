export type PendingPickLine = {
  id: string;
  remaining: number;
  reserved?: number;
  boxes: {
    label: string;
    required?: false;
    bins: { id: string; label: string; available: number; quantity: number }[];
  }[];
};

export function reviewPendingShipmentPicks(lines: PendingPickLine[]) {
  const stockByBin = new Map<string, number>();
  for (const line of lines) {
    for (const box of line.boxes) {
      for (const bin of box.bins) {
        if (Number.isSafeInteger(bin.quantity) && bin.quantity > 0) {
          stockByBin.set(bin.id, (stockByBin.get(bin.id) ?? 0) + bin.quantity);
        }
      }
    }
  }

  return lines.map((line) => {
    const errors = new Set<string>();
    const boxes = line.boxes.flatMap((box) => {
      let picked = 0;
      for (const bin of box.bins) {
        if (!Number.isSafeInteger(bin.quantity) || bin.quantity < 0) {
          errors.add(`${box.label} at ${bin.label}: enter a whole quantity of zero or more.`);
        } else if (bin.quantity > 0) {
          picked += bin.quantity;
          if ((stockByBin.get(bin.id) ?? 0) > bin.available) {
            errors.add(`${box.label} at ${bin.label}: only ${bin.available} available across shipment lines.`);
          }
        }
      }
      return box.required === false ? [] : [{ label: box.label, picked }];
    });
    const planned = Math.max(0, ...boxes.map((box) => box.picked));
    const complete = boxes.length ? Math.min(...boxes.map((box) => box.picked)) : 0;
    if (planned > line.remaining) errors.add(`Only ${line.remaining} remain on this order line. Reduce the box picks.`);
    if (line.reserved !== undefined && planned > line.reserved) {
      errors.add(`Only ${line.reserved} sets are reserved in the fulfillment warehouse. Reduce the picks or update the reservation.`);
    }
    return {
      id: line.id,
      planned,
      ready: errors.size ? null : complete,
      incomplete: complete < planned,
      boxes: boxes.map((box) => ({ ...box, unmatched: box.picked - complete })),
      errors: [...errors],
    };
  });
}

export function summarizeSavedShipmentPicks(lines: {
  sku: string;
  expectedSets: number;
  hasLocatedPicks: boolean;
  progress: ReturnType<typeof reviewPendingShipmentPicks>[number];
}[]) {
  const missing = lines.filter((line) => !line.hasLocatedPicks).map((line) => line.sku);
  const invalid = lines.filter((line) => line.hasLocatedPicks && line.progress.errors.length > 0).map((line) => line.sku);
  const incomplete = lines.filter((line) => line.hasLocatedPicks &&
    (line.progress.incomplete || line.progress.planned !== line.expectedSets)).map((line) => line.sku);
  return {
    missing: [...new Set(missing)],
    invalid: [...new Set(invalid)],
    incomplete: [...new Set(incomplete)],
    allPicksSaved: lines.length > 0 && missing.length === 0 && invalid.length === 0,
    allSetsComplete: lines.length > 0 && missing.length === 0 && incomplete.length === 0,
  };
}
