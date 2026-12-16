export type CatalogProduct = {
  id:string; product_id:string; sku:string; name:string; vendor_item_number:string|null;
  currency:string|null; unit_cost:number|null; is_active:boolean;
};
export type Selection = CatalogProduct & {qty:string; ready:string; notes:string; internal_line_notes?:string; separate:boolean};
export type SaveProducts = (token:string, items:Selection[])=>Promise<{
  error?:string; receipt?:{count:number; units:number; subtotal:number};
}>;

export async function allPoRows<T>(fetchPage:(offset:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>) {
  const rows:T[]=[];
  for (;;) {
    const {data,error}=await fetchPage(rows.length);
    if(error) throw new Error(error.message);
    if(!data?.length) return rows;
    rows.push(...data);
  }
}

export function ineligible(p:CatalogProduct,currency:string) {
  if(!p.is_active) return "Inactive vendor product";
  if(!p.sku || !p.product_id || !p.vendor_item_number?.trim()) return "Check vendor link and item number";
  if(p.unit_cost==null || !Number.isFinite(p.unit_cost) || p.unit_cost<0) return "Missing vendor price";
  if(p.currency!==currency) return "Currency mismatch — "+(p.currency || "missing currency");
  return "";
}

export function quantityError(q:string) {
  return /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(q) && Number(q)<1e11
    ? "" : "Use 0 or a positive quantity with up to 3 decimals and 11 whole digits.";
}

// Match numeric(12,4) times numeric(14,3), rounded per line to cents.
export function lineCents(cost:number,qty:string) {
  const product=BigInt(Math.round(cost*10000))*BigInt(Math.round(Number(qty)*1000));
  return Number((product+BigInt(50000))/BigInt(100000));
}
