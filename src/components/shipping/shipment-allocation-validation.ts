export type ShipmentAllocationValidation = {
  error: string | null;
  hasAllocation: boolean;
};

export function validateShipmentAllocationForm(
  form: HTMLFormElement | null,
): ShipmentAllocationValidation {
  const inputs = Array.from(
    form?.querySelectorAll<HTMLInputElement>(
      'input[name^="shipment_balance_"]',
    ) ?? [],
  );
  const lines = new Map<
    string,
    {
      boxTotals: Map<string, number>;
      remaining: number;
      sku: string;
    }
  >();

  for (const input of inputs) {
    const lineId = input.dataset.shipmentLineId;
    const boxId = input.dataset.packingBoxId;
    if (!lineId || !boxId) continue;

    const line = lines.get(lineId) ?? {
      boxTotals: new Map<string, number>(),
      remaining: Number(input.dataset.remainingQuantity ?? 0),
      sku: input.dataset.sku ?? "item",
    };
    line.boxTotals.set(
      boxId,
      (line.boxTotals.get(boxId) ?? 0) + Math.max(0, Number(input.value) || 0),
    );
    lines.set(lineId, line);
  }

  const hasAllocation = [...lines.values()].some((line) =>
    [...line.boxTotals.values()].some((quantity) => quantity > 0),
  );

  for (const line of lines.values()) {
    const boxQuantities = [...line.boxTotals.values()];
    if (!boxQuantities.some((quantity) => quantity > 0)) continue;

    if (boxQuantities.some((quantity) => quantity > line.remaining)) {
      return {
        error: `Allocated quantity for ${line.sku} cannot exceed its remaining quantity of ${line.remaining}.`,
        hasAllocation,
      };
    }

    if (
      boxQuantities.length > 1 &&
      boxQuantities.some((quantity) => quantity !== boxQuantities[0])
    ) {
      return {
        error: `Allocate the same quantity for every required box of ${line.sku}. Each box quantity must not exceed the remaining quantity of ${line.remaining}.`,
        hasAllocation,
      };
    }
  }

  return { error: null, hasAllocation };
}
