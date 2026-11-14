function chicagoToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}
function validDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type PurchasingExpensePeriod = "ytd" | "6m" | "12m" | "24m" | "custom";
export type ExpenseKind = "order" | "vendor" | "freight" | "customs";
export type ExpenseEvent = { id: string; kind: ExpenseKind; date: string; amount: number; currency: string;
  entityId: string; entityName: string; entityType: "vendor" | "agency" };
export type MoneyAmount = { currency: string; amount: number };
export type ExpenseMetrics = { orders: number; orderAmount: MoneyAmount[]; vendorPaid: MoneyAmount[];
  freightPaid: MoneyAmount[]; customsPaid: MoneyAmount[]; totalPaid: MoneyAmount[] };
export type ExpenseBreakdownRow = { id: string; name: string; metrics: ExpenseMetrics };
export type ExpenseSummary = { totals: ExpenseMetrics; vendors: ExpenseBreakdownRow[]; agencies: ExpenseBreakdownRow[] };

export function purchaseOrderAmount(headerTotal: number, freightAmount: number, lineTotal: number) {
  return headerTotal === 0 && lineTotal > 0 ? Math.round((lineTotal + freightAmount) * 100) / 100 : headerTotal;
}

function shiftMonths(date: string, offset: number) {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year, month - 1 + offset, 1));
  const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result.toISOString().slice(0, 10);
}

export function purchasingExpenseRange(periodValue?: string, fromValue?: string, toValue?: string, today = chicagoToday()) {
  const period: PurchasingExpensePeriod = ["ytd", "6m", "12m", "24m", "custom"].includes(periodValue ?? "")
    ? periodValue as PurchasingExpensePeriod : "12m";
  const from = period === "custom" ? (validDate(fromValue) ? fromValue : "")
    : period === "ytd" ? `${today.slice(0, 4)}-01-01`
      : new Date(Date.parse(`${shiftMonths(today, -({ "6m": 6, "12m": 12, "24m": 24 } as const)[period])}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const to = period === "custom" ? (validDate(toValue) ? toValue : "") : today;
  const error = period === "custom" && (!from || !to) ? "Enter both valid dates for a custom period."
    : from > to ? "Start date must be on or before end date." : null;
  return { period, from, to, error };
}

function empty() {
  return { orders: new Set<string>(), orderAmount: new Map<string, number>(), vendorPaid: new Map<string, number>(),
    freightPaid: new Map<string, number>(), customsPaid: new Map<string, number>(), totalPaid: new Map<string, number>() };
}
type Accumulator = ReturnType<typeof empty>;
function add(target: Map<string, number>, currency: string, amount: number) {
  target.set(currency, (target.get(currency) ?? 0) + amount);
}
function apply(target: Accumulator, event: ExpenseEvent) {
  const currency = event.currency || "USD";
  if (event.kind === "order") {
    target.orders.add(event.id);
    add(target.orderAmount, currency, event.amount);
  } else {
    add(event.kind === "vendor" ? target.vendorPaid : event.kind === "freight" ? target.freightPaid : target.customsPaid, currency, event.amount);
    add(target.totalPaid, currency, event.amount);
  }
}
function amounts(map: Map<string, number>): MoneyAmount[] {
  return [...map].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}
function finish(target: Accumulator): ExpenseMetrics {
  return { orders: target.orders.size, orderAmount: amounts(target.orderAmount), vendorPaid: amounts(target.vendorPaid),
    freightPaid: amounts(target.freightPaid), customsPaid: amounts(target.customsPaid), totalPaid: amounts(target.totalPaid) };
}

export function summarizePurchasingExpenses(events: ExpenseEvent[], from: string, to: string): ExpenseSummary {
  const totals = empty();
  const vendors = new Map<string, { name: string; metrics: Accumulator }>();
  const agencies = new Map<string, { name: string; metrics: Accumulator }>();
  for (const event of events) {
    if (event.date < from || event.date > to) continue;
    apply(totals, event);
    const groups = event.entityType === "vendor" ? vendors : agencies;
    const row = groups.get(event.entityId) ?? { name: event.entityName, metrics: empty() };
    groups.set(event.entityId, row);
    apply(row.metrics, event);
  }
  const rows = (groups: typeof vendors): ExpenseBreakdownRow[] => [...groups]
    .map(([id, row]) => ({ id, name: row.name, metrics: finish(row.metrics) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { totals: finish(totals), vendors: rows(vendors), agencies: rows(agencies) };
}
