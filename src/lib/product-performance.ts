export type ProductPerformancePeriod = "3y" | "2y" | "1y" | "6m" | "3m" | "custom";

export type ProductPerformanceEvent = {
  amount: number;
  pieces: number;
  territory: string;
  accountType: string;
  primaryShowroom: boolean;
  kind: "sale" | "credit";
};

export type ProductPerformanceTotal = {
  amount: number;
  pieces: number;
};

export type ProductPerformanceBreakdown = ProductPerformanceTotal & {
  label: string;
  amountPercent: number | null;
  piecesPercent: number | null;
};

export type ProductPerformanceSummary = {
  net: ProductPerformanceTotal;
  sales: ProductPerformanceTotal;
  credits: ProductPerformanceTotal;
  daysPerPiece: number | null;
  territories: ProductPerformanceBreakdown[];
  accountTypes: ProductPerformanceBreakdown[];
  showrooms: ProductPerformanceBreakdown[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

function dateParts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function addMonths(date: string, months: number) {
  const { year, month, day } = dateParts(date);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function chicagoToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function validProductPerformanceDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value);
}

export function productPerformanceRange(periodValue?: string, fromValue?: string, toValue?: string, today = chicagoToday()) {
  const period: ProductPerformancePeriod = ["3y", "2y", "1y", "6m", "3m", "custom"].includes(periodValue ?? "")
    ? periodValue as ProductPerformancePeriod : "1y";
  const months = { "3y": 36, "2y": 24, "1y": 12, "6m": 6, "3m": 3 } as const;
  const from = period === "custom" ? (validProductPerformanceDate(fromValue) ? fromValue : "") : addDays(addMonths(today, -months[period]), 1);
  const to = period === "custom" ? (validProductPerformanceDate(toValue) ? toValue : "") : today;
  const error = period === "custom" && (!from || !to) ? "Enter both dates for a custom period."
    : from > to ? "Start date must be on or before end date." : null;
  return { period, from, to, error };
}

export function inclusiveDays(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

export function creditedPieces(reasonCode: string, rgaLineId: string | null, quantity: number) {
  return reasonCode === "return" || Boolean(rgaLineId) ? quantity : 0;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function breakdown(events: ProductPerformanceEvent[], key: (event: ProductPerformanceEvent) => string, total: ProductPerformanceTotal, labels: string[] = []) {
  const groups = new Map<string, ProductPerformanceTotal>(labels.map((label) => [label, { amount: 0, pieces: 0 }]));
  for (const event of events) {
    const label = key(event);
    const group = groups.get(label) ?? { amount: 0, pieces: 0 };
    group.amount += event.amount;
    group.pieces += event.pieces;
    groups.set(label, group);
  }
  return [...groups.entries()].map(([label, group]) => ({
    label,
    amount: roundMoney(group.amount),
    pieces: group.pieces,
    amountPercent: total.amount ? group.amount / total.amount * 100 : null,
    piecesPercent: total.pieces ? group.pieces / total.pieces * 100 : null,
  })).sort((left, right) => right.amount - left.amount || left.label.localeCompare(right.label));
}

export function buildProductPerformanceSummary(events: ProductPerformanceEvent[], from: string, to: string): ProductPerformanceSummary {
  const sales = { amount: 0, pieces: 0 };
  const credits = { amount: 0, pieces: 0 };
  for (const event of events) {
    const bucket = event.kind === "sale" ? sales : credits;
    bucket.amount += Math.abs(event.amount);
    bucket.pieces += Math.abs(event.pieces);
  }
  sales.amount = roundMoney(sales.amount);
  credits.amount = roundMoney(credits.amount);
  const net = { amount: roundMoney(sales.amount - credits.amount), pieces: sales.pieces - credits.pieces };
  return {
    net, sales, credits,
    daysPerPiece: net.pieces > 0 ? inclusiveDays(from, to) / net.pieces : null,
    territories: breakdown(events, (event) => event.territory, net),
    accountTypes: breakdown(events, (event) => event.accountType, net),
    showrooms: breakdown(events, (event) => event.primaryShowroom ? "Primary showroom" : "Non-primary showroom", net, ["Primary showroom", "Non-primary showroom"]),
  };
}
