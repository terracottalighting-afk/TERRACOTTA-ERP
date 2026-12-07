export function invoiceCommissionAmount(lineTotals: number[], rate: number) {
  const rateInHundredths = BigInt(Math.round(rate * 100));
  const divisor = BigInt(10_000);
  const half = divisor / BigInt(2);
  let totalCents = BigInt(0);

  for (const lineTotal of lineTotals) {
    const product = BigInt(Math.round(lineTotal * 100)) * rateInHundredths;
    // The saved commission rounds each invoice line to cents before summing.
    totalCents += product < 0 ? (product - half) / divisor : (product + half) / divisor;
  }

  return Number(totalCents) / 100;
}
