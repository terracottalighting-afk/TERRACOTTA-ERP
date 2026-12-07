import type { ShipmentCreationFailure } from "./shipment-create-form";

export type PickReviewRow = { field: string; sku: string; box: string; location: string; quantity: number };

export function summarizeShipmentPicks(boxes: { label: string; quantity: number }[]) {
  const completeSets = boxes.length ? Math.min(...boxes.map((box) => box.quantity)) : 0;
  return {
    boxes,
    completeSets,
    hasPicks: boxes.some((box) => box.quantity > 0),
    incomplete: boxes.some((box) => box.quantity !== completeSets),
  };
}

export type ShipmentPickProgress = ReturnType<typeof summarizeShipmentPicks>;

export function reviewShipmentAllocation(form: HTMLFormElement, allowPartialShipping: boolean) {
  const lines = Array.from(form.querySelectorAll<HTMLElement>("[data-shipment-pick-line]"), (row) => ({
    id: row.dataset.shipmentPickLine!,
    sku: row.dataset.pickSku ?? "",
    remaining: Number(row.dataset.remainingQuantity),
    ready: Number(row.dataset.readyQuantity),
    boxes: Array.from(row.querySelectorAll<HTMLElement>("[data-pick-box-type]")),
    picks: Array.from(row.querySelectorAll<HTMLInputElement>('input[name^="shipment_balance_"]')),
  }));
  const hasPicks = lines.some((line) => line.picks.some((input) => Number(input.value) > 0));
  const itemErrors: Record<string, string> = {};
  const rows: PickReviewRow[] = [];
  const progressByLine = new Map<string, ShipmentPickProgress & { changed: boolean }>();
  let shipmentUnits = 0;

  for (const { id, sku, remaining, ready, boxes, picks } of lines) {
    const boxTotals = new Map<string, number>();
    const validBoxTotals = new Map<string, number>();
    for (const pick of picks) {
      const boxId = pick.dataset.packingBoxId!;
      const quantity = Number(pick.value);
      boxTotals.set(boxId, (boxTotals.get(boxId) ?? 0) + quantity);
      if (quantity > 0 && pick.validity.valid) validBoxTotals.set(boxId, (validBoxTotals.get(boxId) ?? 0) + quantity);
      if (quantity > 0) rows.push({ field: pick.name, sku, box: pick.dataset.pickBox ?? "", location: pick.dataset.pickLocation ?? "", quantity });
    }
    progressByLine.set(id, {
      ...summarizeShipmentPicks(boxes.map((box) => ({
        label: box.dataset.pickBoxLabel ?? "Box",
        quantity: validBoxTotals.get(box.dataset.pickBoxType ?? "") ?? 0,
      }))),
      changed: picks.some((pick) => Number(pick.value) !== Number(pick.defaultValue) || pick.validity.badInput),
    });
    const quantities = [...boxTotals.values()];
    const picked = Math.max(0, ...quantities);
    shipmentUnits += picked;
    if (picks.some((input) => !input.validity.valid)) {
      itemErrors[id] = "Enter a whole pick quantity between zero and the amount available at that location.";
    } else if (picked === 0) {
      if (!allowPartialShipping || (!hasPicks && ready > 0)) {
        itemErrors[id] = picks.length ? "Enter a quantity at a pick location for this item." : "No pick location is available for this item.";
      }
    } else if (picked > ready || picked > remaining) {
      itemErrors[id] = `Pick no more than ${Math.min(ready, remaining)} sets for this item.`;
    } else if (quantities.some((quantity) => quantity !== picked)) {
      itemErrors[id] = "Enter the same pick quantity for each required box type.";
    } else if (!allowPartialShipping && picked !== remaining) {
      itemErrors[id] = `Pick all ${remaining} remaining sets. This order requires a full shipment.`;
    }
  }

  const failure: ShipmentCreationFailure | null = Object.keys(itemErrors).length
    ? { error: "Review the pick quantities and locations beside the affected items.", itemErrors }
    : hasPicks ? null : { error: "Enter a quantity at a pick location for at least one item." };
  return { rows, shipmentUnits, totalPicked: rows.reduce((total, row) => total + row.quantity, 0), failure, progressByLine };
}
