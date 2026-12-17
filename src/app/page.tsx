import { getErpMarketLogos } from "@/lib/erp-identity";
import { canOpenErpRoute, erpWorkspaceHref, isErpDashboard, staffMayUse } from "@/lib/erp-workspace-access";
import { ProductTests } from "./test-editor";
import { myCatalog } from "@/lib/test-products";
import { ErpFormPage } from "@/components/ui/erp-form";
import Link from "next/link";
import "./listings.css";
import { permittedView, pilotScope, testTarget } from "@/lib/pilot-policy";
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
  if(!testTarget() || !pilotScope(identity)) return <main role="alert">This testing workspace is restricted to designated staff.</main>;
  if (isErpDashboard(params.module, Object.keys(params))) {
    const [marketLogos, moduleLinks] = await Promise.all([
      getErpMarketLogos(),
      Promise.all(erpModuleIds.map(async (id) => [id, id!=="data-export" ? await erpWorkspaceHref(identity, id) : null] as const)),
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

  const url = new URL("http://erp.internal/");
  for (const [key, value] of Object.entries<unknown>(params)) {
    if (typeof value === "string") url.searchParams.set(key, value);
    else if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, item);
  }
  if (!permittedView(identity,url.searchParams)) redirect("/?access=denied");
  if (!await canOpenErpRoute(identity, url, true)) redirect("/?access=denied");
  const products=params.module==="products" && await staffMayUse(identity,"products.catalog","write");
  if(url.searchParams.has("test_catalog")){
    if(!products)redirect("/?access=denied");
    const data=await myCatalog().catch(()=>undefined);
    if(!data)return <main className="erp-home"><Link href="/?module=products">Back to Products</Link><p role="alert">Your test products could not be loaded.</p></main>;
    const saved=data.products.find(row=>row.id===url.searchParams.get("saved"));
    return <main className="erp-home">
      <ErpBreadcrumb><li><Link href="/">ERP Dashboard</Link></li><li><Link href="/?module=products">Products</Link></li><li aria-current="page">Test products</li></ErpBreadcrumb>
      <ErpFormPage title="Test products" backHref="/?module=products" backLabel="Back to Products"
        description="Use fictitious data only. Products stay pending, blocked from sale and excluded from showroom counts.">
        {saved&&<p role="status">Saved {saved.name} · {saved.sku}</p>}
        <ProductTests {...data}/>
      </ErpFormPage>
    </main>;
  }
  const directoryOnly=params.module==="sales-rep-agencies" && !await staffMayUse(identity,"agencies.accounts");
  return <>
    {products && !params.product && <div className="test-product-link"><Link className="primary-action" href="/?module=products&test_catalog=1">Create or edit test products</Link></div>}
    <ErpRouter searchParams={searchParams} readOnly readOnlyAgencyDirectory={directoryOnly} />
  </>;
}
