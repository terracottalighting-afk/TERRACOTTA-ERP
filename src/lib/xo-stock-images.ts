export function primaryFirstStockImages<T extends { is_default_thumbnail?: unknown }>(images: T[]): T[] {
  const primary = images.find((image) => image.is_default_thumbnail === true) ?? images[0];
  return primary ? [primary, ...images.filter((image) => image !== primary)] : [];
}
