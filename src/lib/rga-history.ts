import { RGA_HISTORY_FIELDS } from "@/lib/rga-navigation";

export type RgaHistorySearchParams = Partial<Record<(typeof RGA_HISTORY_FIELDS)[keyof typeof RGA_HISTORY_FIELDS], string>>;
export type RgaHistoryFilters = Partial<Record<keyof typeof RGA_HISTORY_FIELDS, string>>;

export const CREDIT_USAGE_STATUSES = ["Unused", "Partially Used", "Fully Used"] as const;
export const REPLACEMENT_SHIPMENT_STATUSES = ["Pending Shipping", "In Progress", "Partially Shipped", "Fully Shipped", "Cancelled"] as const;

const calendarDay = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit" });

export function parseRgaHistoryFilters(params: RgaHistorySearchParams, statusOptions: Partial<Record<keyof RgaHistoryFilters, readonly string[]>>) {
  const filters: RgaHistoryFilters = {};
  for (const field of Object.keys(RGA_HISTORY_FIELDS) as Array<keyof RgaHistoryFilters>) {
    const value = params[RGA_HISTORY_FIELDS[field]];
    if (typeof value !== "string" || !value.trim()) continue;
    const trimmed = value.trim();
    if (field === "from" || field === "to") {
      const date = new Date(`${trimmed}T00:00:00`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed) || !Number.isFinite(date.getTime()) || calendarDay.format(date) !== trimmed) continue;
    }
    if (field === "usage" || field === "orderStatus" || field === "shipmentStatus") {
      if (!statusOptions[field]?.includes(trimmed)) continue;
    }
    filters[field] = trimmed;
  }
  return filters;
}

export function rgaHistoryParams(filters: RgaHistoryFilters): [string, string][] {
  return (Object.keys(RGA_HISTORY_FIELDS) as Array<keyof RgaHistoryFilters>).flatMap((field) => {
    const value = filters[field];
    return value ? [[RGA_HISTORY_FIELDS[field], value]] : [];
  });
}

type HistorySearchRow = {
  number: string;
  customer: string | null;
  createdAt: string | null;
  references: { rga: string | null; po: string | null }[];
};

function contains(value: string | null, term?: string) {
  return !term || Boolean(value?.toLowerCase().includes(term.toLowerCase()));
}

export function matchesRgaHistory(row: HistorySearchRow, filters: RgaHistoryFilters) {
  if (!contains(row.number, filters.number) || !contains(row.customer, filters.customer)) return false;
  if ((filters.rga || filters.po) && !row.references.some(({ rga, po }) => contains(rga, filters.rga) && contains(po, filters.po))) return false;
  if (filters.query && ![row.number, row.customer, ...row.references.flatMap(({ rga, po }) => [rga, po])]
    .some((value) => contains(value, filters.query))) return false;
  if (!filters.from && !filters.to) return true;
  const timestamp = row.createdAt ? Date.parse(row.createdAt) : NaN;
  if (!Number.isFinite(timestamp)) return false;
  const day = calendarDay.format(timestamp);
  return (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to);
}

export function rgaHistoryDateRange(rows: readonly { created_at: string | null }[]) {
  let earliest = Infinity;
  let latest = -Infinity;
  for (const { created_at } of rows) {
    const timestamp = created_at ? Date.parse(created_at) : NaN;
    if (!Number.isFinite(timestamp)) continue;
    earliest = Math.min(earliest, timestamp);
    latest = Math.max(latest, timestamp);
  }
  return Number.isFinite(earliest)
    ? { earliest: new Date(earliest).toISOString(), latest: new Date(latest).toISOString() }
    : undefined;
}
