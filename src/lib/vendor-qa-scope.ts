export function scopeVendorInspectionLines<
  Line extends { vendor_product_id: string | null; product_id: string },
  Row extends { line: Line | null },
  Vendor extends { id: string },
>(
  rows: Row[],
  vendorProducts: { id: string; vendor_id: string; product_id: string }[],
  vendors: Vendor[],
  vendorId?: string,
) {
  const links = new Map(vendorProducts.map((link) => [link.id, link]));
  const roster = new Map(vendors.map((vendor) => [vendor.id, vendor]));
  const unassigned: Row[] = [];
  const assigned: (Omit<Row, "line"> & { line: Line; vendor: Vendor })[] = [];
  for (const row of rows) {
    const { line } = row;
    const link = line?.vendor_product_id ? links.get(line.vendor_product_id) : undefined;
    const vendor = link?.product_id === line?.product_id && link ? roster.get(link.vendor_id) : undefined;
    if (!line || !vendor) unassigned.push(row);
    else if (!vendorId || vendor.id === vendorId) assigned.push({ ...row, line, vendor });
  }
  return { assigned, unassigned };
}
