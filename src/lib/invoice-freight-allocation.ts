function freightCents(amount: number) {
  const cents = Math.round(amount * 100);
  return Number.isSafeInteger(cents) && amount >= 0 && cents / 100 === amount
    ? cents
    : null;
}

export function isInvoiceMoneyAmount(amount: number) {
  return freightCents(amount) !== null;
}

export function formatInvoiceMoneyInput(value: string) {
  const amount = Number(value);
  return value !== "" && freightCents(amount) !== null ? amount.toFixed(2) : value;
}

export function requiresFreeFreightOverride(savedCharge: number, customerCharge: number) {
  return savedCharge === 0 && customerCharge > 0;
}

export function invoiceFreightAllocation(charge: number, allocations: number[]) {
  const chargeCents = freightCents(charge);
  let allocatedCents = 0;
  for (const allocation of allocations) {
    const cents = freightCents(allocation);
    if (cents === null) return null;
    allocatedCents += cents;
  }
  if (chargeCents === null || !Number.isSafeInteger(allocatedCents)) return null;
  return {
    allocated: allocatedCents / 100,
    remaining: (chargeCents - allocatedCents) / 100,
  };
}
