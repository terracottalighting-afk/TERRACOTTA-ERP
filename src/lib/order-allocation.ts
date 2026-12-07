export function calculateReservationRelease(reserved: number, awaiting: number, quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > reserved) return null;
  return { quantity, reservedAfter: reserved - quantity, awaitingAfter: awaiting + quantity };
}

export function reservationNotice(
  requestedId: string,
  latest: { id: string; action: "release" | "resume"; quantity: number; reservedAfter: number; awaitingAfter: number } | undefined,
  current: { reserved: number; awaiting: number | null } | undefined,
) {
  if (!latest || latest.id !== requestedId || !current
    || current.reserved !== latest.reservedAfter || current.awaiting !== latest.awaitingAfter) return undefined;
  const quantityLabel = `${latest.quantity} ${latest.quantity === 1 ? "set" : "sets"}`;
  if (latest.action === "release") return `${quantityLabel} released.`;
  return latest.quantity > 0 ? `Automatic allocation resumed. ${quantityLabel} reserved.` : "Automatic allocation resumed.";
}
