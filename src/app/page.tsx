import { testingStaff, testTarget } from "@/lib/employee-testing";
import { getErpMarketLogos } from "@/lib/erp-identity";
import { canOpenErpRoute, erpWorkspaceHref, isErpDashboard, staffMayUse } from "@/lib/erp-workspace-access";
import { moduleGrant } from "@/lib/erp-module-permissions";
import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";
import { redirect } from "next/navigation";
import { ErpRouter, type SearchParams } from "./erp-router";
import { ModuleNav, erpModuleIds } from "./module-nav";
import { ErpBreadcrumb } from "./erp-header";

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  if (params.module === "credit-memo-document") return { title: "Credit Memo" };
  return params.module === "order-acknowledgement" ? { title: "Order Status" } : {};
}

export default async function Home({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const identity = await loadStaffIdentity();
  const destination = staffSignInDestination(identity);
  if (destination !== "/" || identity.state !== "active") redirect(destination);
  if(!testTarget() || !testingStaff(identity))return <main role="alert">Active staff membership, MFA and an assigned role are required.</main>;
  if (isErpDashboard(params.module, Object.keys(params))) {
    const [marketLogos, moduleLinks] = await Promise.all([
      getErpMarketLogos(),
      Promise.all(erpModuleIds.map(async (id) => [id, await erpWorkspaceHref(identity, id)] as const)),
    ]);
    return (
      <main className="erp-home">
        <header className="erp-home-header">
          <ErpBreadcrumb><li><span aria-current="page">ERP Dashboard</span></li></ErpBreadcrumb>
          <div className="erp-home-heading">
            <h1>ERP Dashboard</h1>
            <div className="erp-home-brands">
              {marketLogos.map(({ code, label, url }) => (
                <div className="erp-home-brand" key={code}>
                  {url ? <img alt={label} src={url} /> : <span>{label}</span>}
                </div>
              ))}
            </div>
          </div>
        </header>
        {params.access === "testing" && <p className="erp-home-access-notice" role="status">This action is disabled on the shared testing site.</p>}
        {params.access === "denied" ? <p className="erp-home-access-notice" role="status">You do not have access to that page.</p> : null}
        <ModuleNav links={Object.fromEntries(moduleLinks)} />
      </main>
    );
  }

  const url = new URL("http://erp.internal/");
  for (const [key, value] of Object.entries<unknown>(params)) {
    if (typeof value === "string") url.searchParams.set(key, value);
    else if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, item);
  }
  if (!await canOpenErpRoute(identity, url, true)) redirect("/?access=denied");
  const grant = moduleGrant(url.searchParams.get("module") ?? "customers", url.searchParams);
  const [canWrite, canManageAgencies] = await Promise.all([
    params.module === "sales-rep-agency-order" ? staffMayUse(identity, "orders.sales", "write") : grant ? staffMayUse(identity, grant.code, "write")
      : url.searchParams.get("admin_tab") === "data_export" ? staffMayUse(identity, "export.settings", "write") : identity.isAdmin,
    grant?.code === "agencies.accounts" ? staffMayUse(identity, "agencies.accounts") : identity.isAdmin,
  ]);
  return <>
    {params.module==="reports" && await staffMayUse(identity,"reports.staff_preview.view") &&
      <a className="secondary-action" href="/staff/reports">Staff Reports Preview</a>}
    {params.module==="purchasing" && !await staffMayUse(identity,"purchasing.vendor_po.create","write") &&
      <p role="status">Creating a purchase order requires Create Purchase Orders and Vendor Purchase Costs access.</p>}
    <ErpRouter searchParams={searchParams} readOnly={!canWrite} readOnlyAgencyDirectory={!canManageAgencies} />
  </>;
}
