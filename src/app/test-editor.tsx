"use client";
import { useRef,useState } from "react";
import Link from "next/link";
import { ErpForm,ErpFormGrid,ErpFormSection,ErpRequiredKey } from "@/components/ui/erp-form";
import type { myCatalog } from "@/lib/test-products";

type Catalog=NonNullable<Awaited<ReturnType<typeof myCatalog>>>;
type Product=Catalog["products"][number];

export function ProductTests({brands,products}:Catalog){
  const [editing,setEditing]=useState<Product|null>(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const form=useRef<HTMLFormElement>(null);
  const id=useRef("");
  const dirty=useRef(false);
  function select(row:Product|null){
    if(pending.current || (dirty.current&&!confirm("Discard your unsaved test product changes?")))return;
    dirty.current=false;id.current="";setMessage("");form.current?.reset();setEditing(row);
    requestAnimationFrame(()=>form.current?.querySelector<HTMLInputElement>('input[name=name]')?.focus());
  }
  async function save(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(pending.current)return;
    const values=new FormData(e.currentTarget);
    if(!String(values.get("name")).trim()){setMessage("Enter a product name.");form.current?.querySelector<HTMLInputElement>('input[name=name]')?.focus();return;}
    pending.current=true;setBusy(true);setMessage("");
    try{
      id.current ||= crypto.randomUUID();
      const response=await fetch("/staff/test-products",{method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",
        body:JSON.stringify({...Object.fromEntries(values),brand_id:editing?.brand_id??values.get("brand_id"),id:editing?.id??id.current,version:editing?.updated_at??""})});
      if(response.ok && (await response.json()).ok){
        location.replace("/?module=products&test_catalog=1&saved="+(editing?.id??id.current));return;
      }
      setMessage(response.status===409?"This record changed or was already saved. Reload before retrying.":response.status===403?"Check your sign-in and product permissions.":response.status===400?"Check the product name and active brand.":"Could not save. Your entries are still here.");
    }catch{setMessage("Save could not be confirmed. Check your test products before retrying.");}
    pending.current=false;setBusy(false);
  }
  return <>
    <ErpForm key={editing?.id??"new"} ref={form} onChange={()=>{dirty.current=true;}} onSubmit={save}>
      <ErpRequiredKey/>
      <ErpFormSection title={editing?"Edit test product":"Create test product"}>
        <ErpFormGrid>
          <label>Product name<input name="name" required maxLength={100} defaultValue={editing?.name}/></label>
          <label>Brand<select required name="brand_id" disabled={!!editing} defaultValue={editing?.brand_id??""}>
            <option value="">Select brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
          </select></label>
          <label>Collection<input name="collection" maxLength={80} defaultValue={editing?.collection??""}/></label>
          <label>SKU<input readOnly value={editing?.sku??"Assigned automatically · UAT4L-"}/></label>
        </ErpFormGrid>
        <label>Description<textarea name="description" rows={2} maxLength={1200} defaultValue={editing?.description??""}/></label>
      </ErpFormSection>
      {message&&<p role="alert">{message}</p>}
      <div className="form-actions erp-form-actions">
        <button disabled={busy} className="primary-action" type="submit">{busy?"Saving…":editing?"Save Changes":"Create Test Product"}</button>
        {editing?<button type="button" disabled={busy} onClick={()=>select(null)} className="secondary-action secondary-action--light">Cancel</button>:
          <Link className="secondary-action secondary-action--light" href="/?module=products">Cancel</Link>}
      </div>
    </ErpForm>
    <section className="staff-listing"><h2>My test products ({products.length})</h2>
      {!products.length?<p>Your saved test products will appear here.</p>:<table><thead><tr><th>Name</th><th>SKU</th><th>Brand</th><th>Actions</th></tr></thead>
      <tbody>{products.map(row=><tr key={row.id}><td data-label="Name">{row.name}</td><td data-label="SKU">{row.sku}</td>
        <td data-label="Brand">{brands.find(b=>b.id===row.brand_id)?.name??"Inactive"}</td>
        <td data-label="Actions"><button className="secondary-action secondary-action--light" type="button" disabled={busy} onClick={()=>select(row)}>Edit</button></td></tr>)}</tbody></table>}
    </section>
  </>;
}
