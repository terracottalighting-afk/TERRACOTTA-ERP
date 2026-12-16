export const dayFields = ["default_lead_time_days", "shipping_preparation_days", "estimated_transit_days"] as const;
export type Defaults = Partial<Record<typeof dayFields[number], number | null>>;
export type VendorOption = Defaults & { id: string; name: string; vendor_number: string; legal_name?: string | null; currency: string };
export const dateFields = ["po_date", "expected_ready_date", "expected_ship_date", "expected_arrival_date"] as const;
export const dateLabels = ["PO Date", "Expected Ready Date", "Expected Ship Date", "Expected Arrival Date"];
export type Schedule = Record<typeof dateFields[number], string>;
export type Overrides = Partial<Schedule>;

export function purchasingToday(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}

function valid(value: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value) || value.startsWith("0000")) return false;
  const instant = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(instant) && new Date(instant).toISOString().slice(0,10) === value;
}

export function calculateDates(po_date: string, defaults: Defaults, overrides: Overrides): Schedule {
  const result: Schedule = {po_date, expected_ready_date:"", expected_ship_date:"", expected_arrival_date:""};
  dayFields.forEach((key,i) => {
    const prior = result[dateFields[i]];
    const field = dateFields[i+1];
    const days = defaults[key];
    if (overrides[field] !== undefined) result[field] = overrides[field];
    else if (days != null && valid(prior)) {
      const date = new Date(prior+"T00:00:00Z");
      date.setUTCDate(date.getUTCDate()+days);
      if (date.getUTCFullYear() <= 9999) result[field] = date.toISOString().slice(0,10);
    }
  });
  return result;
}

export function scheduleErrors(dates: Schedule) {
  const errors: Overrides = {};
  let previous = -1;
  dateFields.forEach((field,i) => {
    const value = dates[field];
    if (!value && i) return;
    if (!valid(value)) errors[field] = "Enter a valid date.";
    else if (previous >= 0 && value < dates[dateFields[previous]]) errors[field] = "Use a date on or after " + dateLabels[previous] + ".";
    else previous = i;
  });
  return errors;
}

export function submittedDates(data: FormData) {
  return Object.fromEntries(dateFields.map(key => [key,String(data.get(key) ?? "").trim()])) as Schedule;
}

export function submittedDefaults(data: FormData) {
  const values: Defaults = {};
  for (const key of dayFields) {
    if (!data.has(key)) continue;
    const raw = String(data.get(key)).trim();
    if (raw && (!/^\d+$/.test(raw) || Number(raw)>2147483647)) return null;
    values[key] = raw ? Number(raw) : null;
  }
  return values;
}
