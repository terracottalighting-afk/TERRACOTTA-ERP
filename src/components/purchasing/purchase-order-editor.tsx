"use client";
import { submitTest } from "@/lib/test-submit";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { ErpForm, ErpFormActions, ErpFormGrid, ErpFormSection, ErpRequiredKey, type ErpEditorAction } from "@/components/ui/erp-form";
import { useUnsavedChanges } from "@/components/ui/use-unsaved-changes";
import { calculateDates, dateFields, dateLabels, scheduleErrors, type Defaults, type Overrides, type VendorOption } from "@/lib/po-schedule";
import "./po-entry.css";

function VendorSearch({vendors, selected, select, error}: {
  vendors: VendorOption[]; selected?: VendorOption; select: (vendor?: VendorOption) => void; error?: string;
}) {
  const id = useId();
  const [query,setQuery] = useState("");
  const [open,setOpen] = useState(false);
  const [index,setIndex] = useState(0);
  const matches = vendors.filter(v => [v.name,v.legal_name,v.vendor_number,v.id].some(s => s?.toLowerCase().includes(query.trim().toLowerCase())));
  function choose(v: VendorOption) {
    select(v);
    setQuery("");
    setOpen(false);
    setIndex(0);
  }
  return <div className="po-vendor">
    <input type="hidden" name="vendor_id" value={selected?.id ?? ""} />
    <label>Vendor
      <input role="combobox" autoComplete="off" name="vendor_search" required aria-expanded={open}
        aria-autocomplete="list" aria-controls={id} aria-invalid={!!error} aria-describedby={error ? id+"-error" : undefined}
        aria-activedescendant={open && matches[index] ? id+index : undefined}
        placeholder="Search by name or vendor number" value={selected ? selected.name+" · "+selected.vendor_number : query}
        onFocus={e=>{e.target.select();setOpen(true);}} onClick={()=>setOpen(true)} onBlur={()=>setOpen(false)}
        onChange={e=>{select();setQuery(e.target.value);setOpen(true);setIndex(0);}}
        onKeyDown={e=>{
          if (e.key==="Escape") setOpen(false);
          if (e.key==="Enter" && open) {
            e.preventDefault();
            if (matches[index]) choose(matches[index]);
          }
          if (e.key==="ArrowDown" || e.key==="ArrowUp") {
            e.preventDefault();
            const next = Math.max(0,Math.min(matches.length-1,open ? index+(e.key==="ArrowDown"?1:-1) : 0));
            setOpen(true);
            setIndex(next);
            requestAnimationFrame(()=>document.getElementById(id+next)?.scrollIntoView({block:"nearest"}));
          }
        }} />
    </label>
    {error && <small className="po-error" id={id+"-error"}>{error}</small>}
    <div id={id} role="listbox" aria-label="Active vendors" hidden={!open}>
      {matches.map((v,i)=><div key={v.id} role="option" id={id+i} aria-selected={index===i}
        onMouseDown={e=>e.preventDefault()} onClick={()=>choose(v)}>{v.name} · {v.vendor_number}</div>)}
      {!matches.length && <div role="option" aria-disabled="true" aria-selected="false">No matching vendor</div>}
    </div>
  </div>;
}

type Saved = { notes?:string|null;
  vendor_instructions?:string|null;
  id:string; vendor_id:string; po_date:string; expected_ready_date:string|null; expected_ship_date:string|null;
  expected_arrival_date:string|null; expected_available_date:string|null; freight_amount:number;
};

export function PurchaseOrderEditor({ internal=true,returnHref, error, saveAction, selectedVendorId, vendors=[], today, saved, loadDefaults }: {
  returnHref: string; error?: string; saveAction: ErpEditorAction; selectedVendorId?: string;
  internal?:boolean; vendors?: VendorOption[]; today: string; saved?: Saved;
  loadDefaults: (id: string) => Promise<Defaults | null>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const locked = useRef(false);
  const request = useRef("");
  const revision = useRef(0);
  const [pending,start] = useTransition();
  const [selected,setSelected] = useState(()=>vendors.find(v=>v.id===selectedVendorId));
  const [settings,setSettings] = useState<Defaults>(selected ?? {});
  const [poDate,setPoDate] = useState(saved?.po_date ?? today);
  const [manual,setManual] = useState<Overrides>(()=>saved ? {
    expected_ready_date:saved.expected_ready_date ?? "",expected_ship_date:saved.expected_ship_date ?? "",
    expected_arrival_date:saved.expected_arrival_date ?? "",
  } : {});
  const [custom,setCustom] = useState(false);
  const [failure,setFailure] = useState(error);
  const [attempted,setAttempted] = useState(false);
  const [loading,setLoading] = useState(false);
  useUnsavedChanges(form,locked);
  const dates = calculateDates(poDate,settings,manual);
  const errors = scheduleErrors(dates);
  const vendorError = !saved && attempted && !selected ? "Select an active vendor from the list." : undefined;

  function touch() {
    revision.current++;
    setLoading(false);
    setFailure(undefined);
  }
  async function recalculate() {
    const id = saved?.vendor_id ?? selected?.id;
    if (!id) return;
    const current = ++revision.current;
    setLoading(true);
    try {
      const fresh = saved ? await loadDefaults(id) : vendors.find(v=>v.id===id);
      if (current !== revision.current) return;
      if (!fresh) return setFailure("Vendor settings unavailable. Your dates have been kept.");
      const keep = {...manual};
      for (const key of dateFields.slice(1)) {
        if (calculateDates(poDate,fresh,{...keep,[key]:undefined})[key]) delete keep[key];
      }
      const next = calculateDates(poDate,fresh,keep);
      if (dateFields.some(k=>manual[k] && next[k]!==manual[k]) && !window.confirm("Replace manually entered dates where vendor defaults are available?")) return;
      setSettings(fresh);
      setManual(keep);
      setFailure(undefined);
    } catch {
      if (current===revision.current) setFailure("Could not refresh vendor settings. Try again.");
    } finally {
      if (current===revision.current) setLoading(false);
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (locked.current || loading) return;
    setAttempted(true);
    const el = e.currentTarget;
    const first = !saved && !selected ? "vendor_search" : Object.keys(errors)[0];
    if (first) return (el.elements.namedItem(first) as HTMLInputElement).focus();
    if (!el.reportValidity()) return;
    setFailure(undefined);
    const data=new FormData(el);
    if (!saved) {
      request.current ||= crypto.randomUUID();
      data.set("request_id",request.current);
    }
    locked.current=true;
    start(async()=>{
      try {
        if(!saved){
          const response=await submitTest("purchase",data);
          if(response.redirectTo)window.location.assign(response.redirectTo);
          else setFailure(response.error);
          return;
        }
        const result=await saveAction(data);
        if (result?.error) setFailure(result.error);
      } catch (err) {
        unstable_rethrow(err);
        setFailure("Could not confirm the save. Retry without changing the form.");
      } finally { locked.current=false; }
    });
  }
  return <section className="erp-form-page po-entry">
    {!saved && <div className="erp-form-header"><h1>Create Purchase Order</h1></div>}
    <ErpForm ref={form} onSubmit={submit} noValidate aria-busy={pending}>
      <ErpRequiredKey />
      {saved ? <input type="hidden" name="purchase_order_id" value={saved.id} /> :
        <ErpFormSection title="Purchase Order Information" disabled={pending}>
          <ErpFormGrid className="po-main" columns={4}>
            <VendorSearch vendors={vendors} selected={selected} error={vendorError} select={vendor=>{
              touch();setSelected(vendor);setSettings(vendor ?? {});
            }}/>
            <div className="po-number">
              <label>PO Number{custom ? <input key="manual" name="vendor_po_number" required pattern=".*\S.*" /> :
                <input key="automatic" readOnly value="Generated on save" />}</label>
              <button type="button" hidden disabled className="text-action" onClick={()=>setCustom(!custom)}>{custom?"Use automatic number":"Enter manually"}</button>
            </div>
            <label>PO Currency<input readOnly name="currency" value={selected?.currency ?? ""} /></label>
          </ErpFormGrid>
        </ErpFormSection>}
      <ErpFormSection title="Order Schedule" disabled={pending}>
        <ErpFormGrid columns={4}>
          {dateFields.map((key,i)=><label key={key}>{dateLabels[i]}
            <input name={key} type="date" required={!i} value={dates[key]} aria-invalid={!!errors[key]}
              aria-describedby={errors[key]?key+"-error":undefined} onChange={e=>{
                touch();
                if (!i) setPoDate(e.target.value);
                else setManual({...manual,[key]:e.target.value});
              }}/>
            {errors[key] && <small className="po-error" id={key+"-error"}>{errors[key]}</small>}
          </label>)}
        </ErpFormGrid>
        <button type="button" className="text-action po-recalculate" disabled={loading || (!saved && !selected)}
          onClick={recalculate}>{loading?"Checking defaults…":"Recalculate Dates"}</button>
        {saved && <ErpFormGrid columns={4}>
          <label>Expected Available<input defaultValue={saved.expected_available_date ?? ""} name="expected_available_date" type="date" /></label>
          <label>Expected Freight Cost<input defaultValue={saved.freight_amount} min="0" name="freight_amount" step="0.01" type="number" /></label>
        </ErpFormGrid>}
      </ErpFormSection>
      <ErpFormSection title="Notes" disabled={pending}>
        <ErpFormGrid columns={2}>
          <label>Vendor Instructions <small>Included on Vendor PO</small><textarea name="vendor_instructions" defaultValue={saved?.vendor_instructions??""} rows={3}/></label>
          {internal&&<label>Internal Notes <small>Internal Only</small><textarea name="notes" defaultValue={saved?.notes??""} rows={3}/></label>}
        </ErpFormGrid>
      </ErpFormSection>
      {failure && <div className="form-alert" role="alert">{failure}</div>}
      {!saved && !vendors.length && <div role="alert">Add an active vendor before creating a purchase order.</div>}
      <ErpFormActions cancelHref={returnHref} disabled={pending || loading || (!saved && !vendors.length)}
        submitLabel={pending?"Saving…":saved?"Save Schedule":"Create Draft PO"}/>
    </ErpForm>
  </section>;
}
