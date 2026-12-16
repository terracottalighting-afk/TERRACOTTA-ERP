"use client";

import {useRef, useState, type ReactNode} from "react";
import {useUnsavedChanges} from "@/components/ui/use-unsaved-changes";
import {listPageRange, ROWS_PER_PAGE_OPTIONS} from "@/lib/list-pagination";
import {formatVendorPrice} from "@/lib/vendor-price-currency";
import {quantityError, ineligible, lineCents, type CatalogProduct, type Selection, type SaveProducts} from "@/lib/po-products";
import "./po-products.css";

type Props = { internal?:boolean;
  pick?:boolean;products:CatalogProduct[];
  lines:{id:string; product_id:string; quantity_ordered:number}[];
  order:{currency:string; expected_ready_date:string|null; po_date:string; subtotal_amount:number; financialMismatch?:boolean};
  save?:SaveProducts; children:ReactNode;
};

export function ProductPicker({internal,pick,products,lines,order,save,children}:Props) {
  const [zero,setZero]=useState({id:"",value:""});
  const [open,setOpen]=useState(!!pick||!lines.length);
  const [search,setSearch]=useState("");
  const [query,setQuery]=useState("");
  const [only,setOnly]=useState(false);
  const [page,setPage]=useState(1);
  const [size,setSize]=useState(10);
  const [pending,setPending]=useState<Record<string,Selection>>({});
  const [separate,setSeparate]=useState<Set<string>>(new Set());
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const retry=useRef({body:"",token:""});
  const form=useRef<HTMLFormElement>(null);
  const {canDiscard}=useUnsavedChanges(form,lock,"Discard pending purchase order products?");
  const money=(n:number)=>formatVendorPrice(n,order.currency);
  const catalog=new Map(products.map(p=>[p.id,p]));
  const chosen=Object.values(pending);
  const existing=new Map<string,{id:string;qty:number}>();
  for(const l of lines) {
    const prior=existing.get(l.product_id);
    existing.set(l.product_id,{id:prior?.id ?? l.id,qty:(prior?.qty ?? 0)+l.quantity_ordered});
  }
  function problem(row:Selection) {
    const current=catalog.get(row.id);
    if(!current) return "Product removed from vendor catalog";
    return ineligible(current,order.currency) || quantityError(row.qty)
      || (current.unit_cost!==row.unit_cost || current.product_id!==row.product_id || current.vendor_item_number!==row.vendor_item_number ? "Vendor terms changed. Review before saving." : "")
      || (existing.has(row.product_id) && !row.separate ? "Confirm a separate line." : "")
      || (row.ready && (row.ready<order.po_date || !/^\d{4}-\d\d-\d\d$/.test(row.ready)) ? "Check the ready date against the PO date." : "");
  }
  const invalid=chosen.filter(problem);
  const valid=chosen.filter(row=>!problem(row));
  const units=valid.reduce((sum,row)=>sum+Math.round(Number(row.qty)*1000),0)/1000;
  const cents=valid.reduce((sum,row)=>sum+lineCents(row.unit_cost!,row.qty),0);
  const matching=[...products,...chosen.filter(p=>!catalog.has(p.id))].filter(p=>
    (!only || pending[p.id]) && [p.name,p.sku,p.vendor_item_number].some(v=>v?.toLowerCase().includes(query)));
  const range=listPageRange(matching.length,page,size);
  function update(p:CatalogProduct,fields:Partial<Selection>) {
    setError("");setSuccess("");
    const item={...(pending[p.id] ?? {...p,qty:"",ready:order.expected_ready_date??"",notes:"",separate:separate.has(p.id)}),...fields};
    const next={...pending};
    if(!item.qty || (!quantityError(item.qty) && Number(item.qty)===0)) delete next[p.id];
    else next[p.id]=item;
    setPending(next);
  }
  function clear(){
    setZero({id:"",value:""});setPending({});setSeparate(new Set());setOnly(false);setError("");retry.current={token:"",body:""};
  }
  async function submit(){
    if(!save || !valid.length || invalid.length || lock.current || order.financialMismatch) return;
    lock.current=true;setBusy(true);setError("");setSuccess("");
    try {
      const body=JSON.stringify(valid);
      if(retry.current.body!==body) retry.current={body,token:crypto.randomUUID()};
      const {receipt,error}=await save(retry.current.token,valid);
      if(!receipt){setError(error || "Review the order and try again.");return;}
      clear();
      setSuccess(receipt.count+" product"+(receipt.count===1?"":"s")+" added successfully. "+receipt.units+" units, "+money(receipt.subtotal)+".");
    } catch {
      setError("Save result unknown. Retry the unchanged selection to check the original request.");
    } finally {lock.current=false;setBusy(false);}
  }
  return <div className="po-work">
    <form ref={form} hidden><input type="hidden" name="selection" value={JSON.stringify(chosen)}/></form>
    {success && <p role="status" className="po-success">{success}</p>}
    {save && <section className="po-pick">
      <h3><button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"−":"+"} Add Products{chosen.length?" ("+chosen.length+")":""}</button></h3>
      {open && <fieldset disabled={busy}>
        <form className="po-tools" onSubmit={e=>{e.preventDefault();setQuery(search.trim().toLowerCase());setPage(1)}}>
          <input type="search" aria-label="Search vendor products" placeholder="Search SKU, vendor SKU or product name" value={search} onChange={e=>setSearch(e.target.value)}/>
          <button className="secondary-action secondary-action--light">Search</button>
          <button type="button" className="text-action" onClick={()=>{setQuery("");setSearch("");setPage(1)}}>Clear search</button>
          <label><input type="checkbox" checked={only} onChange={e=>{setOnly(e.target.checked);setPage(1)}}/> Show Selected Only</label>
          <span>{matching.length} matching products</span>
        </form>
        <table aria-label="Vendor products"><thead><tr>{["ERP SKU","Vendor SKU","Product Name","Unit Cost","Order Quantity","Line Total"].map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody>{matching.slice(range.start,range.end).map(p=>{
          const row=pending[p.id], prior=existing.get(p.product_id);
          const reason=!catalog.has(p.id)?"Product removed":ineligible(p,order.currency);
          const needsChoice=prior && !(row?.separate || separate.has(p.id));
          const issue=row && problem(row);
          return <tr key={p.id} className={row?"picked":""}>
            <td data-label="ERP SKU">{p.sku||"—"}</td><td data-label="Vendor SKU">{p.vendor_item_number||"—"}</td>
            <td data-label="Product">{p.name}
              {prior && <div><a href={"#line-"+prior.id}>Already on PO — {prior.qty} units</a>
                {!reason && needsChoice && <button className="text-action" onClick={()=>{
                  setSeparate(new Set(separate).add(p.id));if(row) update(p,{separate:true});
                }}>Add separate line</button>}</div>}
              {(reason||issue) && <small id={"issue-"+p.id}>{reason||issue}</small>}
              {row && !reason && issue?.startsWith("Vendor terms") && <button className="text-action" onClick={()=>update(p,{...p,separate:p.product_id===row.product_id && row.separate})}>Accept updated terms</button>}
              {row && <details><summary aria-label={"Line details "+p.sku}>Line details</summary>
                <label>Expected Ready Date<input type="date" value={row.ready} min={order.po_date} onChange={e=>update(p,{ready:e.target.value})}/></label>
                <label>Vendor Line Instructions <small>Included on Vendor PO</small><textarea value={row.notes} onChange={e=>update(p,{notes:e.target.value})}/></label>
                {internal&&<label>Internal Line Notes <small>Internal Only</small><textarea value={row.internal_line_notes??""} onChange={e=>update(p,{internal_line_notes:e.target.value})}/></label>}
              </details>}
            </td>
            <td data-label="Unit Cost">{formatVendorPrice(p.unit_cost,p.currency)}</td>
            <td data-label="Order Quantity"><input aria-label={"Quantity "+p.sku} inputMode="decimal" disabled={!!reason||!!needsChoice}
              aria-invalid={!!issue} aria-describedby={reason||issue?"issue-"+p.id:undefined} value={row?.qty??(zero.id===p.id?zero.value:"")}
              onBlur={()=>setZero({id:"",value:""})}
              onChange={e=>{
                const qty=e.target.value;
                setZero({id:p.id,value:qty});
                update(p,{qty});
              }} onKeyDown={e=>{
                if(e.key!=="Enter")return;
                e.preventDefault();
                const inputs=Array.from(e.currentTarget.closest("table")!.querySelectorAll<HTMLInputElement>("input[inputmode]:enabled"));
                inputs[inputs.indexOf(e.currentTarget)+1]?.focus();
              }}/>
              {row && (reason||needsChoice) && <button className="text-action" onClick={()=>update(p,{qty:""})}>Remove</button>}
            </td>
            <td data-label="Line Total">{row && !issue?money(lineCents(p.unit_cost!,row.qty)/100):"—"}</td>
          </tr>;
        })}</tbody></table>
        {!matching.length && <p>No matching products.</p>}
        <div className="po-tools po-paging">
          <label>Rows per page <select value={size} onChange={e=>{setSize(Number(e.target.value));setPage(1)}}>{ROWS_PER_PAGE_OPTIONS.map(n=><option key={n}>{n}</option>)}</select></label>
          <button disabled={range.page===1} onClick={()=>setPage(range.page-1)}>Previous</button>
          {Array.from({length:Math.min(5,range.totalPages)},(_,i)=>Math.max(1,Math.min(range.page-2,range.totalPages-4))+i).map(n=>
            <button key={n} aria-current={n===range.page?"page":undefined} onClick={()=>setPage(n)}>{n}</button>)}
          <button disabled={range.page===range.totalPages} onClick={()=>setPage(range.page+1)}>Next</button>
        </div>
        <div className="po-pending" aria-live="polite">Pending · {valid.length} products selected | {units} units | {money(cents/100)}
          {!order.financialMismatch && <span>Projected merchandise subtotal · {money((Math.round(order.subtotal_amount*100)+cents)/100)}</span>}
        </div>
        {invalid.length>0 && <p role="alert">Review {invalid.map(r=>r.sku).join(", ")}. Invalid entries are excluded from totals.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="po-tools">
          <button className="primary-action" disabled={!valid.length || !!invalid.length || order.financialMismatch || busy} onClick={submit}>{busy?"Saving…":"Add Selected Products"}</button>
          <button className="secondary-action secondary-action--light" disabled={!chosen.length} onClick={()=>{if(chosen.length<2 || confirm("Clear all pending products, quantities, dates and notes?"))clear()}}>Clear Selection</button>
        </div>
      </fieldset>}
    </section>}
    <div onClickCapture={e=>{
      if((e.target as Element).closest("[data-po-approval] button") && (chosen.length || busy)){
        e.preventDefault();e.stopPropagation();setOpen(true);
        setError("You have unsaved product selections. Add or clear them before submitting this purchase order for approval.");
      }
    }} onSubmitCapture={e=>{if(!canDiscard()){e.preventDefault();e.stopPropagation();}}}>{children}</div>
  </div>;
}
