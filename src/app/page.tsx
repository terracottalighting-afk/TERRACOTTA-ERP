import { redirect } from "next/navigation";
import { loadStaffIdentity,staffSignInDestination } from "@/lib/staff-access";
import { AccessReview } from "./access";
import { pilotScope, pilotRoute } from "@/lib/pilot-policy";
import { allowedModules,workspace,size } from "@/lib/listings";
import { ErpBreadcrumb } from "./erp-header";
import { ModuleNav } from "./module-nav";
import "./listings.css";

export const dynamic = "force-dynamic";

export default async function Home({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const identity=await loadStaffIdentity();
  const next=staffSignInDestination(identity);
  if(next!=="/") redirect(next);
  const query=new URLSearchParams();
  for(const [k,v] of Object.entries(await searchParams)) {
    for(const item of Array.isArray(v)?v:[v]) if(item!==undefined) query.append(k,item);
  }
  if(!pilotRoute("/","GET",query)) return <main role="alert">Access denied.</main>;
  if(identity.state!=="active" || !pilotScope(identity)) return <main role="alert">Access denied.</main>;
  const key=query.get("module");
  if(key==="admin") return identity.isAdmin ? <AccessReview/> : <main role="alert">Access denied.</main>;
  const page=Number(query.get("page")??1);
  const term=query.get("q")?.trim()??"";
  const heading=<p className="staff-scope">{identity.isAdmin?"System Admin":"Staff"} · Testing · Read only</p>;
  if(!key) {
    const visible:string[]=await allowedModules(identity);
    if(identity.isAdmin) visible.push('admin');
    return <main className="erp-home staff-listing">
      <header className="erp-home-header">
        <ErpBreadcrumb><li aria-current="page">ERP Dashboard</li></ErpBreadcrumb>
        <div className="erp-home-heading"><h1>ERP Dashboard</h1>{heading}</div>
      </header>
      {visible.length ? <ModuleNav links={Object.fromEntries(visible.map(m=>[m,"/?module="+m]))}/> :
        <p role="alert">No listings are available for this account.</p>}
    </main>;
  }
  const result=await workspace(identity,key,page,term).catch(()=>undefined);
  const back=<a href="/">ERP Dashboard</a>;
  if(!result) return <main className="erp-home">{back}<p role="alert">{result===null?"Access denied.":"Could not load this listing. Please retry."}</p></main>;
  const {title,rows,labels,count,searchLabel}=result;
  const url=(n:number)=>"/?"+new URLSearchParams({module:key,q:term,page:String(n)});
  return <main className="erp-home staff-listing">
    <header className="erp-home-header">
      <ErpBreadcrumb><li>{back}</li><li aria-current="page">{title}</li></ErpBreadcrumb>
      <div className="erp-home-heading"><h1>{title}</h1>{heading}</div>
    </header>
    {searchLabel ? <form method="get" action="/">
      <input type="hidden" name="module" value={key}/>
      <label>Search by {searchLabel}<input type="search" name="q" defaultValue={term} maxLength={80}/></label>
      <button className="primary-action">Search</button><a href={"/?module="+key}>Clear</a>
    </form> : <h2>Record counts by accessible listing</h2>}
    {key==="orders" && <p>Includes orders and quotes. Deleted records are excluded.</p>}
    {key==="customers" && <p>Inactive and obsolete accounts are excluded.</p>}
    {rows.length ? <table aria-label={title}>
      <thead><tr>{labels.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={labels[j]} data-label={labels[j]}>{cell}</td>)}</tr>)}</tbody>
    </table> : <p role="status">No matching records on this page.</p>}
    {searchLabel && <nav aria-label="Listing pages">
      <span>{count.toLocaleString("en-US")} records · Page {page}</span>
      {page>1 && <a href={url(page-1)}>Previous</a>}
      {page*size<count && <a href={url(page+1)}>Next</a>}
    </nav>}
  </main>;
}
