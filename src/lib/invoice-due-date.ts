export function invoiceDueDate(
  shipDate: string | null | undefined,
  paymentDays: number,
  invoiceDate: string,
) {
  const sourceDate = shipDate?.slice(0, 10) || invoiceDate;
  if (!sourceDate || !Number.isInteger(paymentDays) || paymentDays < 0) return "";

  const date = new Date(`${sourceDate}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + paymentDays);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "";
}
