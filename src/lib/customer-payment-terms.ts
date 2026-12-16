// Shared by customer billing and account creation. Null days allow manual entry.
export const customerPaymentTerms = [
  { name: "Prepaid / No Credit", days: 0, credit: false },
  { name: "Net 30", days: 30, credit: true },
  { name: "Net 60 Days", days: 60, credit: true },
  { name: "Net 90", days: 90, credit: true },
  { name: "Other", days: null, credit: true },
] as const;

export const defaultCustomerTerm = customerPaymentTerms[0];

export function newAccountBilling(form: FormData): { field: string; error: string } | {
  payment_terms: string;
  payment_days: number;
  credit_limit: number | null;
  credit_limit_source: "system_default" | "customer_override";
} {
  const term = customerPaymentTerms.find(item => item.name === form.get("payment_terms"));
  if (!term) return { field: "payment_terms", error: "Select a valid payment term." } as const;

  // The existing custom term treats blank days as zero.
  const days = term.days ?? Number(form.get("payment_days") ?? 0);
  if (!Number.isInteger(days) || days < 0 || days > 2147483647) {
    return { field: "payment_days", error: "Enter a nonnegative whole number of days." } as const;
  }

  // Only credit-eligible accounts may inherit an account-type default.
  const raw = term.credit ? String(form.get("credit_limit") ?? "").trim() : "0";
  const limit = raw === "" ? null : Number(raw);
  if (limit !== null && (!Number.isFinite(limit) || limit < 0 || limit > 9999999999.99 ||
      Math.round(limit * 100) / 100 !== limit)) {
    return { field: "credit_limit", error: "Enter a limit from 0 to 9,999,999,999.99 with up to two decimal places." } as const;
  }
  return {
    payment_terms: term.name,
    payment_days: days,
    credit_limit: limit,
    credit_limit_source: limit === null ? "system_default" : "customer_override",
  } as const;
}
