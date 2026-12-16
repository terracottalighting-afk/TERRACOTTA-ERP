import { redirect } from "next/navigation";
import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";
import { staffMayUse } from "@/lib/erp-workspace-access";
import { pilotScope } from "@/lib/pilot-policy";

export const dynamic = "force-dynamic";

const samples = [
  ["TEST-101", "Three-light linen pendant", "Pendant"],
  ["TEST-102", "Fluted glass wall sconce", "Wall light"],
  ["TEST-103", "Six-light brass chandelier", "Chandelier"],
] as const;

export default async function Preview() {
  const identity = await loadStaffIdentity();
  const destination = staffSignInDestination(identity);
  if (destination !== "/") redirect(destination);
  if (!pilotScope(identity, process.env.ERP_PILOT_STAFF_ID) ||
      !await staffMayUse(identity, "products.catalog", "view")) {
    return <main role="alert">This preview is unavailable for your account.</main>;
  }
  return <main style={{maxWidth:840,margin:"5vh auto",padding:16,overflowWrap:"anywhere"}}>
    <strong style={{color:"#115851"}}>Staff preview · Read only</strong>
    <h1 style={{fontSize:29}}>Product catalog</h1>
    <p>These three sample products are for testing only. Select a product to see its category.</p>
    {samples.map(([sku,name,category]) =>
      <details key={sku} style={{background:"#fffdfa",border:"1px solid #ded7cc",borderRadius:8,marginTop:12,padding:14}}>
        <summary style={{cursor:"pointer",color:"#115851"}}><strong>{sku}</strong> · {name}</summary>
        <p>Category · {category}</p>
      </details>)}
  </main>;
}
