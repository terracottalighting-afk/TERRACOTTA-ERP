export type PricingMultipliers = {
  imap: number;
  msrp: number;
  nonStocking: number;
};

export const DEFAULT_PRICING_MULTIPLIERS: PricingMultipliers = {
  imap: 1,
  msrp: 1,
  nonStocking: 1,
};

export function parsePrice(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) && number <= 9999999999.99 ? number : null;
}

export function parseMultiplier(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) && number > 0 && number <= 99999999.9999 ? number : null;
}

export function calculateProductPrices(base: number, multipliers: PricingMultipliers) {
  const cents = Math.round((base + Number.EPSILON) * 100);
  const price = (multiplier: number) => Math.round(cents * multiplier + Number.EPSILON) / 100;
  return {
    imapPrice: price(multipliers.imap),
    msrpPrice: price(multipliers.msrp),
    nonStockingPrice: price(multipliers.nonStocking),
  };
}
