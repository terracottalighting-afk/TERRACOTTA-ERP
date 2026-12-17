import "server-only";

import { testingStaff, testTarget } from "@/lib/employee-testing";
import { redirect } from "next/navigation";
import { permits, type PermissionCode } from "@/lib/erp-permission-catalog";
import { moduleGrant, relatedModulePermission } from "@/lib/erp-module-permissions";
import { loadStaffIdentity, type StaffIdentity } from "@/lib/staff-access";
import { resolveRoleGrants } from "@/lib/staff-role-permissions";

export const staffReportsHref = "/staff/reports";

const adminModules = new Set([
  "add-contact", "add-customer", "add-location", "add-product", "add-product-box",
  "add-vendor", "admin", "admin-aisle-add", "admin-aisle-edit", "admin-section-add",
  "admin-section-edit", "admin-territory-edit", "admin-warehouse", "admin-warehouse-edit", "admin-zone-add",
  "admin-zone-edit", "ar", "commission-payment", "commission-statement", "commission-statement-confirm",
  "commission-statement-edit", "container", "container-detail", "container-loading-sheets", "container-service-invoice",
  "create-container", "create-rga", "create-vendor-purchase-order", "credit-memo-create", "credit-memo-document",
  "customers", "data-export", "discontinued-products", "edit-account-profile", "edit-billing-credit",
  "edit-contact", "edit-dropship-settings", "edit-freight", "edit-location", "edit-location-freight",
  "edit-part-parents", "edit-part-price", "edit-primary-showroom", "edit-primary-showroom-display", "edit-product-boxes",
  "edit-product-channel-data", "edit-product-description", "edit-product-documents", "edit-product-images", "edit-product-inventory",
  "edit-product-parts", "edit-product-pricing-finishes", "edit-product-profile", "edit-product-related-products", "edit-product-specs",
  "edit-product-status", "edit-product-vendors", "edit-sales-rep", "inventory", "invoice-confirm",
  "invoice-create", "invoice-created", "invoice-document", "invoices", "new-order",
  "obsolete-customers", "order-acknowledgement", "orders", "packing-list-document", "payment-detail",
  "primary-showroom", "primary-showroom-display-add", "primary-showroom-display-import", "primary-showroom-performance-report", "primary-showroom-registration",
  "primary-showroom-registration-add", "primary-showroom-registration-attachment-add", "primary-showroom-snapshot", "primary-showroom-snapshot-create", "primary-showroom-snapshot-export",
  "product-parts", "products", "purchasing", "purchasing-agency", "quote-document",
  "quotes", "rga", "rga-detail", "rga-replacement-confirm", "rga-solution",
  "sales-rep", "sales-rep-agencies", "sales-rep-agency", "sales-rep-agency-edit", "sales-rep-agency-order",
  "sales-rep-agency-territory-add", "sales-rep-edit", "sales-rep-sub-territory-add", "service-invoice", "shipment-create",
  "shipment-detail", "shipping", "shipping-preparation-packing-list", "vendor", "vendor-invoice",
  "vendor-product", "vendor-product-add", "vendor-product-edit", "vendor-purchase-order", "vendor-purchase-order-document",
  "vendor-purchase-order-production", "vendor-purchase-order-review", "view-contact", "view-location", "warehouse",
  "warehouse-receive",
]);

const downloads: readonly [RegExp, PermissionCode][] = [
  [/^\/api\/product-spec-sheet\/[^/]+$/, "products.spec_sheet"],
  [/^\/api\/credit-memos\/[^/]+\/pdf$/, "rga.credit_pdf"],
  [/^\/api\/vendor-packing-list\/pdf$/, "purchasing.packing_pdf"],
  [/^\/inspection-reports\/[^/]+\/[^/]+\/pdf$/, "purchasing.inspection_pdf"],
  [/^\/inspection-reports\/[^/]+\/vendors\/[^/]+\/[^/]+\/pdf$/, "purchasing.inspection_pdf"],
  [/^\/api\/(packing-list|shipping-preparation)\/pdf$/, "shipping.packing_pdf"],
  [/^\/api\/invoices\/[^/]+\/pdf$/, "finance.invoice_pdf"],
  [/^\/api\/commission-statements\/[^/]+\/pdf$/, "finance.commission_pdf"],
  [/^\/reports\/best-sellers\/pdf$/, "reports.best_sellers_delivery"],
  [/^\/api\/data-mappings\/[^/]+\/workbook$/, "export.workbooks"],
  [/^\/api\/product-data-export\/xo(\/mapping)?$/, "export.workbooks"],
  [/^\/api\/reports\/product-suggestions$/, "reports.dashboard"],
];

const purchasingReportPages = [
  /^\/inspection-reports\/[^/]+\/[^/]+$/,
  /^\/inspection-reports\/[^/]+\/vendors\/[^/]+\/[^/]+(\/email)?$/,
];

export function isErpDashboard(module: unknown, keys: Iterable<string>) {
  return module === "home" || (module == null && [...keys].every((key) => key === "access" || key === "_rsc"));
}

function hasStaffSession(identity: StaffIdentity) {
  return testTarget() && testingStaff(identity);
}

export async function staffMayUse(identity: StaffIdentity, code: PermissionCode, level: "view" | "write" = "view") {
  if (identity.state !== "active" || !hasStaffSession(identity)) return false;
  if (level==="write" && ["purchasing.vendor_po.email","purchasing.factory_qa.report.send","reports.best_sellers_delivery"].includes(code)) return false;
  if (identity.isAdmin) return true;
  try {
    return permits(await resolveRoleGrants(identity.staff.id, identity.roles.map(({ id }) => id)), code, level);
  } catch {
    return false;
  }
}

export async function denyUnlessStaffMayUse(code: PermissionCode, level: "view" | "write" = "view") {
  if (await staffMayUse(await loadStaffIdentity(), code, level)) return undefined;
  return new Response("You do not have access to this ERP function.", {
    status: 403, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function requireErpPermission(code: PermissionCode, level: "view" | "write" = "write", ...additional: PermissionCode[]) {
  const identity = await loadStaffIdentity();
  for (const required of [code, ...additional]) {
    if (!await staffMayUse(identity, required, level)) redirect("/?access=denied");
  }
}

export async function erpWorkspaceHref(identity: StaffIdentity, workspace: string) {
  if (identity.state !== "active" || !hasStaffSession(identity)) return null;
  if (workspace === "reports") {
    if (await staffMayUse(identity, "reports.dashboard")) return "/?module=reports";
    if (await staffMayUse(identity, "reports.staff_preview.view")) return staffReportsHref;
    return null;
  }
  const grant = moduleGrant(workspace, new URLSearchParams());
  if (grant && await staffMayUse(identity, grant.code, grant.level)) return `/?module=${workspace}`;
  if (workspace === "sales-rep-agencies" && await staffMayUse(identity, "agencies.directory")) return "/?module=sales-rep-agencies";
  return identity.isAdmin && adminModules.has(workspace) ? `/?module=${workspace}` : null;
}

export async function canOpenErpRoute(identity: StaffIdentity, url: URL, readRequest: boolean) {
  if (identity.state !== "active" || !hasStaffSession(identity)) return false;
  const { pathname, searchParams } = url;
  if (pathname === "/api/data-import") return identity.isAdmin;
  if (pathname === "/staff/account") return readRequest;
  if (pathname === staffReportsHref) return readRequest && staffMayUse(identity, "reports.staff_preview.view");
  if (pathname === "/reports/best-sellers/email") return !readRequest && staffMayUse(identity, "reports.best_sellers_delivery", "write");

  const download = downloads.find(([pattern]) => pattern.test(pathname));
  if (download) return readRequest && staffMayUse(identity, download[1]);
  if (pathname === "/api/territory-counties") return readRequest && (
    await staffMayUse(identity, "customers.accounts") || await staffMayUse(identity, "agencies.accounts")
  );
  if (purchasingReportPages.some((pattern) => pattern.test(pathname))) {
    if (pathname.endsWith("/email") && !await staffMayUse(identity, "purchasing.factory_qa.report.send", "write")) return false;
    return staffMayUse(identity,"purchasing.inspection_pdf");
  }
  if (pathname !== "/") return false;

  // Reject ambiguous parameters rather than letting the page and the gate resolve different values.
  for (const key of ["admin_tab","po_tab","po_delivery","tab","overview_section","order_action","qa_add"]) {
    if (searchParams.getAll(key).length>1) return false;
  }
  const modules = searchParams.getAll("module");
  if (modules.length > 1) return false;
  const moduleName = modules[0];
  if (isErpDashboard(moduleName, searchParams.keys())) return readRequest || identity.isAdmin;
  if (moduleName === "admin" && !identity.isAdmin) return false;
  if (moduleName === "admin" && searchParams.getAll("admin_tab").length === 1 && searchParams.get("admin_tab") === "data_export") {
    return staffMayUse(identity, "export.settings", readRequest ? "view" : "write");
  }
  if (moduleName === "sales-rep-agency-order") {
    return searchParams.getAll("agency").length === 1 &&
      await staffMayUse(identity, "agencies.accounts") &&
      await staffMayUse(identity, "customers.accounts") &&
      await staffMayUse(identity, "orders.sales", "write");
  }
  const grant = moduleGrant(moduleName ?? "customers", searchParams);
  if (grant && (moduleName || searchParams.has("customer"))) {
    if(moduleName==="vendor-purchase-order" || moduleName==="vendor-purchase-order-review"){
      // Action-specific grants are rechecked inside every PO action.
      if(!await staffMayUse(identity,"purchasing.orders"))return false;
      if(moduleName==="vendor-purchase-order-review")return staffMayUse(identity,"purchasing.vendor_po.cost");
      if(searchParams.has("po_edit")&&!await staffMayUse(identity,"purchasing.vendor_po.edit_draft","write")&&!await staffMayUse(identity,"purchasing.vendor_po.schedule","write"))return false;
      if((searchParams.has("po_pick")||searchParams.has("po_line"))&&!await staffMayUse(identity,"purchasing.vendor_po.edit_draft","write"))return false;
      if(searchParams.get("qa_add")==="1"&&!await staffMayUse(identity,"purchasing.factory_qa.edit","write"))return false;
      switch(searchParams.get("po_tab")){
        case "history":return staffMayUse(identity,"purchasing.vendor_po.history");
        case "batches":return staffMayUse(identity,"purchasing.batches");
        case "ex_factory_qa":return staffMayUse(identity,"purchasing.factory_qa.edit");
        case "receiving":return staffMayUse(identity,"warehouse.stock");
      }
      return true;
    }
    if(moduleName==="create-vendor-purchase-order")return staffMayUse(identity,"purchasing.vendor_po.create","write");
    if(moduleName==="vendor-purchase-order-production")return staffMayUse(identity,"purchasing.vendor_po.production","write");
    if(moduleName==="vendor-purchase-order-document")return staffMayUse(identity,searchParams.get("po_delivery")==="email"?"purchasing.vendor_po.email":"purchasing.vendor_po.download","write");
    const level = readRequest ? grant.level : "write";
    if(["container","container-detail","container-loading-sheets","create-container"].includes(moduleName??""))
      return await staffMayUse(identity,"purchasing.container.edit",level)&&staffMayUse(identity,"purchasing.vendor_po.internal");
    if(["vendor","vendor-product","vendor-product-edit","vendor-product-add","vendor-invoice","service-invoice","container-service-invoice","purchasing-agency"].includes(moduleName??"") &&
      (!await staffMayUse(identity,"purchasing.vendor_po.internal")||!await staffMayUse(identity,"purchasing.vendor_po.landed")))return false;
    if(moduleName==="edit-product-vendors"&&!await staffMayUse(identity,"purchasing.vendor_po.cost"))return false;
    const related = relatedModulePermission(moduleName ?? "customers", searchParams);
    if (await staffMayUse(identity, grant.code, level) && (!related || await staffMayUse(identity, related, level))) return true;
    if (moduleName === "sales-rep-agencies" && readRequest) return staffMayUse(identity, "agencies.directory");
    return false;
  }
  // Older customer links omit the module. Only resolve them when a customer was supplied.
  return identity.isAdmin && (moduleName ? adminModules.has(moduleName) : searchParams.has("customer") || !readRequest);
}
