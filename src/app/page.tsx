import { getErpMarketLogos } from "@/lib/erp-identity";
import { erpWorkspaceHref, isErpDashboard } from "@/lib/erp-workspace-access";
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
        {params.access === "denied" ? <p className="erp-home-access-notice" role="status">You do not have access to that page.</p> : null}
        <ModuleNav links={Object.fromEntries(moduleLinks)} />
      </main>
    );
  }

  if (!identity.isAdmin) redirect("/?access=denied");
  return <ErpRouter searchParams={searchParams} />;
}
