type ProductTypeName = { name: string | null };

export function partProductTypeName(type: ProductTypeName | ProductTypeName[] | null | undefined) {
  return (Array.isArray(type) ? type[0] : type)?.name ?? null;
}

export type PartAvailabilityBreakdown = {
  heldAtUnassigned: number;
  nonSellable: number;
  reserved: number;
};

export function partAvailabilityReasons(onHand: number, available: number, breakdown: PartAvailabilityBreakdown | undefined) {
  let remaining = Math.max(0, onHand - available);
  const reasons: { quantity: number; description: string }[] = [];
  const candidates = [
    { quantity: breakdown?.heldAtUnassigned ?? 0, description: "on hold at Location Unassigned" },
    { quantity: (breakdown?.nonSellable ?? 0) - (breakdown?.heldAtUnassigned ?? 0), description: "in a non-sellable condition" },
    { quantity: breakdown?.reserved ?? 0, description: "reserved for unshipped orders" },
  ];
  for (const candidate of candidates) {
    const quantity = Math.min(remaining, Math.max(0, candidate.quantity));
    if (quantity > 0) reasons.push({ quantity, description: candidate.description });
    remaining -= quantity;
  }
  if (remaining > 0) reasons.push({ quantity: remaining, description: "unavailable under the current inventory rules" });
  return reasons;
}
