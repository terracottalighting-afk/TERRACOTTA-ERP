export type ShowroomDisplayIdentity = {
  product_id: string | null;
  sku_snapshot: string;
};

export type MarketingShowroomProducts = {
  ids: ReadonlySet<string>;
  skus: ReadonlySet<string>;
};

export function isMarketingShowroomDisplay(display: ShowroomDisplayIdentity, marketing: MarketingShowroomProducts) {
  return display.product_id
    ? marketing.ids.has(display.product_id)
    : marketing.skus.has(display.sku_snapshot.trim().toLowerCase());
}

export function effectiveShowroomDisplays<T extends ShowroomDisplayIdentity & { counts_toward_primary_showroom: boolean }>(
  displays: T[], marketing: MarketingShowroomProducts,
) {
  return displays.map((display) => display.counts_toward_primary_showroom && isMarketingShowroomDisplay(display, marketing)
    ? { ...display, counts_toward_primary_showroom: false }
    : display);
}
