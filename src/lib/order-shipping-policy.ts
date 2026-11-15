export type ShippingPolicyLine = {
  id: string;
  productId: string | null;
  quantityCancelled?: number | null;
  quantityCleared?: number | null;
  quantityOrdered: number;
  quantityShipped: number;
};

export type ShippingPolicySummary = {
  allRemainingItemsReady: boolean;
  backorderedQuantity: number;
  canShip: boolean;
  readyByLineId: Map<string, number>;
  readyQuantity: number;
  remainingQuantity: number;
};

export function summarizeShippingPolicy(
  lines: ShippingPolicyLine[],
  availableByProduct: ReadonlyMap<string | null, number>,
  allowPartialShipping: boolean,
): ShippingPolicySummary {
  const remainingByLine = lines.map((line) => ({
    ...line,
    remaining: Math.max(
      0,
      Number(line.quantityOrdered) -
        Number(line.quantityShipped) -
        Number(line.quantityCancelled ?? 0) -
        Number(line.quantityCleared ?? 0),
    ),
  }));
  const requiredByProduct = new Map<string | null, number>();
  for (const line of remainingByLine) {
    requiredByProduct.set(
      line.productId,
      (requiredByProduct.get(line.productId) ?? 0) + line.remaining,
    );
  }

  const remainingQuantity = remainingByLine.reduce(
    (sum, line) => sum + line.remaining,
    0,
  );
  const fullyAvailableByProduct = [...requiredByProduct].every(
    ([productId, required]) =>
      Math.max(0, Number(availableByProduct.get(productId) ?? 0)) >= required,
  );
  const allRemainingItemsReady =
    remainingQuantity > 0 && fullyAvailableByProduct;
  const availableRemainingByProduct = new Map(
    [...requiredByProduct].map(([productId]) => [
      productId,
      Math.max(0, Number(availableByProduct.get(productId) ?? 0)),
    ]),
  );
  const readyByLineId = new Map<string, number>();
  for (const line of remainingByLine) {
    const available = availableRemainingByProduct.get(line.productId) ?? 0;
    const ready = Math.min(line.remaining, available);
    readyByLineId.set(line.id, ready);
    availableRemainingByProduct.set(line.productId, available - ready);
  }
  const physicallyReadyQuantity = [...readyByLineId.values()].reduce(
    (sum, quantity) => sum + quantity,
    0,
  );
  const readyQuantity =
    allowPartialShipping || allRemainingItemsReady
      ? physicallyReadyQuantity
      : 0;

  return {
    allRemainingItemsReady,
    backorderedQuantity: Math.max(0, remainingQuantity - physicallyReadyQuantity),
    canShip:
      remainingQuantity > 0 &&
      (allowPartialShipping
        ? physicallyReadyQuantity > 0
        : allRemainingItemsReady),
    readyByLineId,
    readyQuantity,
    remainingQuantity,
  };
}
