import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { staffMayUse } from "@/lib/erp-workspace-access";
import { pilotScope, modules, type Workspace } from "@/lib/pilot-policy";
import type { StaffIdentity } from "@/lib/staff-access";

const definitions = {
  customers: { table:"customer_account", title:"Customers", fields:["account_number","name","status"], labels:["Account","Customer name","Status"], search:"name" },
  "sales-rep-agencies": { table:"sales_rep_agency", title:"Sales Agencies", fields:["agency_code","name","status"], labels:["Agency code","Agency name","Status"], search:"name" },
  orders: { table:"sales_order", title:"Orders", fields:["sales_order_number","order_date","order_type","status"], labels:["Order number","Order date","Type","Status"], search:"sales_order_number" },
  products: { table:"product", title:"Products", fields:["sku","name","status"], labels:["SKU","Product name","Status"], search:"sku" },
} as const;
const permissions = {customers:"customers.accounts","sales-rep-agencies":"agencies.accounts",orders:"orders.sales",products:"products.catalog",reports:"reports.dashboard"} as const;
export const size = 10;

export async function allowedModules(identity: StaffIdentity) {
  if (!pilotScope(identity,process.env.ERP_PILOT_STAFF_ID)) return [];
  const checks = await Promise.all(modules.map(m => staffMayUse(identity,permissions[m],"view")));
  return modules.filter((_,i) => checks[i]);
}

async function read(key: Exclude<Workspace,"reports">, countOnly: boolean, page=1, term="") {
  const spec = definitions[key];
  const db = createSupabaseAdminClient();
  let query = db.from(spec.table).select(spec.fields.join(","),{count:"exact",head:countOnly});
  if (key === "customers") query = query.not("status","in","(inactive,obsolete)");
  if (key === "products") query = query.neq("status","deleted");
  if (key === "orders") query = query.is("deleted_at",null).neq("status","deleted");
  if (term) query = query.ilike(spec.search,"%"+term.replace(/[\\%_]/g,"\\$&")+"%");
  if (!countOnly) query = query.order(key==="orders"?"order_date":spec.search,{ascending:key!=="orders"})
    .order("id").range((page-1)*size,page*size-1);
  const {data,count,error} = await query;
  if (error || count === null || (!countOnly && !data)) throw new Error("Listing unavailable");
  const rows = ((data ?? []) as unknown as Record<string,unknown>[]).map(row => spec.fields.map(field => {
    const value = String(row[field] ?? "—");
    return field==="status" || field==="order_type" ? value.replaceAll("_"," ") : value;
  }));
  return {key,title:spec.title, labels:spec.labels, searchLabel:spec.labels[spec.fields.findIndex(f=>f===spec.search)],rows,count};
}

export async function workspace(identity: StaffIdentity, key: string, page=1, term="") {
  const visible = await allowedModules(identity);
  const selected = visible.find(m => m === key);
  if (!selected) return null;
  if (selected !== "reports") return read(selected,false,page,term);
  const summaries = await Promise.all(visible.filter(m=>m!=="reports").map(m=>read(m,true)));
  return {key:selected,title:"Reports",labels:["Listing","Records"],searchLabel:null,
    rows:summaries.map(s=>[s.title,String(s.count)]),count:summaries.length};
}
