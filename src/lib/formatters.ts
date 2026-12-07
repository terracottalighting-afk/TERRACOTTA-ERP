const currencyFormatter = new Intl.NumberFormat("en-US", {
  currency: "USD",
  style: "currency",
});

export const numberFormatter = new Intl.NumberFormat("en-US");

export function productCategoryLabel(value: string) {
  return value.replace(/\bpendent(s?)\b/gi, (_, plural: string) => plural ? "Pendants" : "Pendant");
}

const productTaxonomyDisplayNames: ReadonlyMap<string, string> = new Map([
  ["all furniture", "Furniture"],
  ["all indoor fixtures", "Indoor Fixtures"],
  ["all lighting products on a table", "Table Lighting"],
  ["all marketing related products", "Marketing Materials"],
  ["all outdoor fixtures", "Outdoor Fixtures"],
  ["flush mount", "Flush Mount"],
  ["outdoor chandelier", "Outdoor Chandeliers"],
  ["outdoor penants", "Outdoor Pendants"],
  ["indoor furniture", "Indoor Furniture"],
  ["finish swath sample", "Finish Samples"],
  ["wall arts", "Wall Art"],
  ["bulb", "Bulb"],
  ["candle sleeve", "Candle Sleeve"],
  ["led driver", "LED Driver"],
]);

export function productTaxonomyDisplayLabel(value: string) {
  const name = value.trim();
  const heading = name.split(/\s+[-–—]\s*/, 1)[0].toLowerCase();
  return productTaxonomyDisplayNames.get(heading) ?? productCategoryLabel(name);
}

export function productCustomerEligibilityLabel(value: string) {
  switch (value) {
    case "all": return "Unrestricted";
    case "ecommerce_only": return "Ecommerce Only";
    case "non_ecommerce_only": return "Non-ecommerce Only";
    default: return label(value);
  }
}

export function addressSnapshotLines(
  snapshot: Record<string, unknown> | null,
  fallbackName?: string,
) {
  const value = snapshot ?? {};
  const name = String(
    value.ship_to_display_name ??
      value.bill_to_display_name ??
      value.location_name ??
      fallbackName ??
      "",
  ).trim();
  const cityStatePostal = [value.city, value.state_province, value.postal_code]
    .filter(Boolean)
    .map(String)
    .join(", ");
  const shippingContact = [
    value.shipping_contact_name,
    value.shipping_contact_phone,
    value.shipping_contact_email,
  ]
    .filter(Boolean)
    .map(String)
    .join(" | ");

  return [
    name,
    value.address_line_1,
    value.address_line_2,
    cityStatePostal,
    value.country,
    shippingContact,
  ]
    .filter(Boolean)
    .map(String);
}

export function money(value: number | null | undefined) {
  return currencyFormatter.format(Number(value ?? 0));
}

export function label(value: string | null | undefined) {
  if (!value) {
    return "Not set";
  }

  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function commissionStatementStatusLabel(status: string) {
  if (status === "draft") return "Ready for Payment";
  if (status === "posted") return "Paid";
  return label(status);
}

export function paymentMethodLabel(value: string | null | undefined) {
  return label(value).replace(/\bach\b/gi, "ACH");
}

export function commissionStatementDate(createdAt: string) {
  return new Date(createdAt).toISOString().slice(0, 10);
}

export function dateLabel(value: string | null | undefined) {
  if (!value) {
    return "Not set";
  }

  const date = new Date(value.includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Not set";

  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

const readableTimestampFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export function readableTimestampLabel(value: string | null | undefined, timeZone?: string) {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return "Not set";
  if (!timeZone) return readableTimestampFormatter.format(date);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short",
  }).format(date);
}

export function timestampLabel(value: string | null | undefined) {
  if (!value) return "Not set";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not set";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function shippingQuantityLabel(
  value: { shipped: number; total: number } | null | undefined,
) {
  const shipped = Number(value?.shipped ?? 0);
  const total = Number(value?.total ?? 0);
  const formatQuantity = (quantity: number) =>
    Number.isInteger(quantity)
      ? String(quantity)
      : quantity.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${formatQuantity(shipped)}/${formatQuantity(total)}`;
}

export function fileSizeLabel(value: number | null | undefined) {
  const size = Number(value ?? 0);

  if (!size) {
    return "Size not set";
  }

  if (size < 1024 * 1024) {
    return `${Math.ceil(size / 1024)} KB`;
  }

  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}
