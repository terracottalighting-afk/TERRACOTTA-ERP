export type ContainerExportType = "packing_list" | "vendor_product_list" | "vendor_invoice";

export function containerExportFilename(type: ContainerExportType, containerNumber: string, vendorName?: string) {
  const suffix = {
    packing_list: "complete-packing-list",
    vendor_product_list: "vendor-load-packing-list",
    vendor_invoice: "vendor-invoice",
  }[type];
  const vendor = vendorName?.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return [containerNumber.replace(/[^a-zA-Z0-9_-]/g, "-"), vendor, suffix].filter(Boolean).join("-") + ".pdf";
}

export function containerExportDownload(type: ContainerExportType, container: { id: string; container_number: string }, vendor?: { id: string; name: string }) {
  const query = new URLSearchParams({ container: container.id, type });
  if (vendor) query.set("vendor", vendor.id);
  return {
    href: `/api/vendor-packing-list/pdf?${query}`,
    filename: containerExportFilename(type, container.container_number, vendor?.name),
  };
}
