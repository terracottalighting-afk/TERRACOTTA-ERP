import type { PermissionCode } from "@/lib/erp-permission-catalog";

type ModuleGrant = { code: PermissionCode; level: "view" | "write" };

const moduleGroups: readonly { code: PermissionCode; view: readonly string[]; write?: readonly string[] }[] = [
  {
    code: "customers.accounts",
    view: ["customers", "obsolete-customers", "view-contact", "view-location", "primary-showroom", "primary-showroom-snapshot", "primary-showroom-registration", "primary-showroom-performance-report"],
    write: ["add-contact", "add-customer", "add-location", "edit-account-profile", "edit-billing-credit", "edit-contact", "edit-dropship-settings", "edit-freight", "edit-location", "edit-location-freight", "edit-primary-showroom", "edit-primary-showroom-display", "edit-sales-rep", "primary-showroom-display-add", "primary-showroom-display-import", "primary-showroom-registration-add", "primary-showroom-registration-attachment-add", "primary-showroom-snapshot-create"],
  },
  {
    code: "agencies.accounts",
    view: ["sales-rep-agencies", "sales-rep-agency", "sales-rep", "sales-rep-agency-order"],
    write: ["sales-rep-agency-edit", "sales-rep-edit", "sales-rep-agency-territory-add", "sales-rep-sub-territory-add"],
  },
  {
    code: "orders.sales",
    view: ["orders", "quotes", "order-acknowledgement", "quote-document"],
    write: ["new-order"],
  },
  {
    code: "products.catalog",
    view: ["products", "discontinued-products", "product-parts"],
    write: ["add-product", "add-product-box", "edit-part-parents", "edit-part-price", "edit-product-boxes", "edit-product-channel-data", "edit-product-description", "edit-product-documents", "edit-product-images", "edit-product-parts", "edit-product-pricing-finishes", "edit-product-profile", "edit-product-related-products", "edit-product-specs", "edit-product-status", "edit-product-vendors"],
  },
  {
    code: "rga.returns",
    view: ["rga", "rga-detail", "rga-solution"],
    write: ["create-rga", "rga-replacement-confirm", "credit-memo-create"],
  },
  {
    code: "rga.credit_pdf",
    view: ["credit-memo-document"],
  },
  {
    code: "purchasing.orders",
    view: ["purchasing", "container", "container-detail", "container-loading-sheets", "purchasing-agency", "vendor", "vendor-product", "vendor-purchase-order", "vendor-purchase-order-document", "vendor-purchase-order-production"],
    write: ["add-vendor", "create-container", "create-vendor-purchase-order", "vendor-product-add", "vendor-product-edit", "vendor-purchase-order-review"],
  },
  {
    code: "warehouse.stock",
    view: ["warehouse", "inventory"],
    write: ["warehouse-receive", "edit-product-inventory"],
  },
  {
    code: "shipping.fulfillment",
    view: ["shipping", "shipment-detail"],
    write: ["shipment-create"],
  },
  {
    code: "shipping.packing_pdf",
    view: ["packing-list-document", "shipping-preparation-packing-list"],
  },
  {
    code: "finance.invoices",
    view: ["invoices", "ar", "payment-detail", "invoice-created", "invoice-document", "commission-statement", "vendor-invoice", "service-invoice", "container-service-invoice"],
    write: ["commission-payment", "commission-statement-confirm", "commission-statement-edit", "invoice-confirm", "invoice-create"],
  },
  {
    code: "reports.dashboard",
    view: ["reports"],
  },
  {
    code: "export.settings",
    view: ["data-export"],
  },
  {
    code: "export.workbooks",
    view: ["primary-showroom-snapshot-export"],
  },
];

const modules = new Map<string, ModuleGrant>(moduleGroups.flatMap(({ code, view, write = [] }) => [
  ...view.map((module) => [module, { code, level: "view" }] as const),
  ...write.map((module) => [module, { code, level: "write" }] as const),
]));

export const operationalErpModules = [...modules.keys()];

export function customerTabPermission(tab: string | null | undefined): PermissionCode | undefined {
  switch (tab) {
    case "orders":
    case "backorders": return "orders.sales";
    case "shipments": return "shipping.fulfillment";
    case "invoices":
    case "open-invoices": return "finance.invoices";
    case "credit-memo": return "rga.credit_pdf";
    case "rga": return "rga.returns";
    case "performance": return "reports.dashboard";
  }
}

export function relatedModulePermission(module: string, params: URLSearchParams): PermissionCode | undefined {
  if (module === "customers" && params.has("customer")) {
    const tab = customerTabPermission(params.get("tab"));
    return tab ?? (params.get("overview_section") === "performance" ? "reports.dashboard" : undefined);
  }
  if (module === "edit-billing-credit") return "finance.invoices";
}

export function moduleGrant(module: string, params: URLSearchParams): ModuleGrant | undefined {
  const grant = modules.get(module);
  if (!grant) return undefined;
  if (
    (module === "invoices" && params.has("invoice")) ||
    ((module === "orders" || module === "quotes") && ["create", "edit", "update"].includes(params.get("order_action") ?? "")) ||
    (module === "purchasing-agency" && params.has("agency_edit_section")) ||
    (module === "vendor" && params.has("vendor_edit")) ||
    (module === "container" && (params.has("container_edit") || params.has("container_edit_mode"))) ||
    (module === "vendor-purchase-order" && (params.has("po_edit") || params.get("qa_add") === "1")) ||
    (module === "invoices" && params.has("packing_freight_edit"))
  ) return { ...grant, level: "write" };
  return grant;
}
