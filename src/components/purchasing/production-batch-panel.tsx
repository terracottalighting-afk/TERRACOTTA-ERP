"use client";

import {InspectionForm,BatchReport,status,type RecordInspection,type Inspection} from "./batch-inspection";
import {useUnsavedChanges} from "@/components/ui/use-unsaved-changes";
import { useRef, useState, type FormEvent } from "react";
import { ErpForm, ErpFormGrid, ErpFormSection, ErpRequiredKey } from "@/components/ui/erp-form";
import "./production-batches.css";

type Scope = {
  id: string; first_unit: number; submitted: number; represented: number | null; arrangement: string | null;
  attempts: { number: number; sample: number; product: string | null }[];
};
type Batch = {
  id: string; number: string; version: number; status: "draft" | "committed" | "archived";
  factory_ref: string | null; quantity: number; production_date: string | null;
  expected_date: string | null; notes: string | null; scopes: Scope[]; staged: number; exited: number;
};
export type Workspace = { records?:Inspection[]|null; remaining: number; legacy: boolean; batches: Batch[] };
export type BatchProps = {
  order: { id: string; vendor_po_number: string; vendor_name: string; status: string };
  lines: { id: string; sku: string; name: string; quantity_ordered: number; production_status: string }[];
  record?:RecordInspection; report?:()=>Promise<Inspection[]|null>;
  initial: string; workspace: Workspace; canWrite: boolean; canInspect: boolean;
  read: (line: string) => Promise<Workspace | null>;
  save: (line: string, token: string, form: FormData) => Promise<{ id?: string; message?: string; error?: string }>;
};
type Mode = "create" | "edit" | "archive" | "inspect" | "retest";
const titles = { create: "Create Production Batch", edit: "Edit Production Batch", archive: "Archive Batch", inspect: "Submit for Inspection", retest: "Start Corrective Inspection" };
const submitted = (batch: Batch) => batch.scopes.reduce((n, scope) => n + scope.submitted, 0);
const secondary = "secondary-action secondary-action--light";

export function ProductionBatchPanel({ record, report, order, lines, initial, workspace, canWrite, canInspect, read, save }: BatchProps) {
  const [lineId, setLine] = useState(initial);
  const [data, setData] = useState(workspace);
  const [selected, select] = useState("");
  const [queue,setQueue]=useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<Mode | null>(null);
  const [scope, setScope] = useState<Scope>();
  const [ref, setRef] = useState("");
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const token = useRef("");
  const saving = useRef(false);
  const [editor,setEditor]=useState<HTMLFormElement|null>(null);
  const {canDiscard}=useUnsavedChanges(editor,saving);
  const line = lines.find(row => row.id === lineId)!;
  const current = data.batches.find(row => row.id === selected);
  const editable = canWrite && !["pending_approval", "pending_vendor_confirmation", "cancelled"].includes(line.production_status);
  const matches = data.batches.filter(row => [row.number, row.factory_ref].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));
  const duplicate = error.startsWith("Duplicate factory reference") || ref.trim() && data.batches.some(row => row.id !== current?.id && row.factory_ref?.toLowerCase() === ref.trim().toLowerCase());
  const available = data.remaining + (mode === "edit" ? current?.quantity ?? 0 : 0);

  function start(next: Mode, row?: Batch, range?: Scope) {
    token.current = crypto.randomUUID();
    setScope(range);
    setRef(row?.factory_ref ?? "");
    select(row?.id ?? "");
    setMode(next);
    fail(""); notify("");
  }
  async function changeLine(id: string) {
    setBusy(true); fail(""); notify("");
    try {
      const next = await read(id);
      if (!next) throw Error();
      setData(next); setLine(id); select(""); setSearch("");
    } catch { fail("Unable to load this line. Please try again."); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || saving.current) return;
    const form = new FormData(event.currentTarget);
    form.set("action", mode);
    if (current) {
      form.set("batch", current.id);
      form.set("version", String(current.version));
    }
    if (scope) form.set("scope", scope.id);
    if (mode === "inspect") {
      const quantity = Number(form.get("quantity"));
      const represented = Number(form.get("represented"));
      if (quantity + Number(form.get("first_unit")) - 1 > current!.quantity) return fail("Submitted units must fit inside the batch.");
      if (represented > quantity || Number(form.get("sample")) > (represented || quantity)) return fail("Check sample, represented and submitted quantities.");
      if (Boolean(represented) !== Boolean(String(form.get("arrangement")).trim())) return fail("Enter both the represented quantity and sampling arrangement, or leave both blank.");
    }
    saving.current = true;
    setBusy(true); fail("");
    try {
      const result = await save(lineId, token.current, form);
      if (result.error) return fail(result.error);
      const next = await read(lineId);
      if (!next) return fail("Saved. Reload this page to see the latest data.");
      setData(next); setMode(null); select(result.id ?? ""); setSearch(""); notify(result.message ?? "Saved.");
    } catch { fail("Could not confirm the save. Retry with the same details."); }
    finally { saving.current = false; setBusy(false); }
  }
  const attempts=(scope:string)=>data.records?.filter(r=>r.scope===scope)??[];
  async function refresh(message:string){
    const next=await read(lineId);
    if(next){setData(next);notify(message)}
    else fail("Saved. Reload to see current results.");
  }
  const orderInfo = <ErpFormSection title="Purchase Order Information"><ErpFormGrid columns={3}>
    <label>Purchase Order No.<input readOnly value={order.vendor_po_number} /></label>
    <label>Vendor<input readOnly value={order.vendor_name} /></label>
    <label>SKU<input readOnly value={line.sku} /></label>
    <label>Product Name<input readOnly value={line.name} /></label>
    <label>Ordered Quantity<input readOnly value={line.quantity_ordered} /></label>
    <label>Remaining Quantity Available for Batch Assignment<input readOnly value={Math.max(0, data.remaining)} /></label>
  </ErpFormGrid></ErpFormSection>;
  const alert = error && <p className="form-alert" role="alert">{error}</p>;
  return <section className="erp-form-page production-batches" aria-label="Production batches">
    <header className="pb-tools"><h3>{mode ? titles[mode] : "Production Batches"}</h3>
      {!mode && editable && <button className="primary-action" disabled={busy || data.remaining < 1} onClick={() => start("create")} type="button">Create Production Batch</button>}
    </header>
    {!mode&&report&&<BatchReport key={data.records?.map(r=>r.attempt+r.version).join()} order={order} lines={lines} report={report}/>}
    {data.records===null&&canInspect&&<p role="alert">Inspection data unavailable. Reload before continuing.</p>}
    {message && <p role="status">{message}</p>}
    {data.remaining < 0 && <p role="alert">Unlinked or excess quantities need reconciliation before more units can be assigned.</p>}
    {mode ? <ErpForm ref={setEditor} key={mode} onSubmit={submit}>
      <ErpRequiredKey />
      {orderInfo}
      {mode === "edit" || mode === "create" ? <ErpFormSection title="Production Batch Details">
        <ErpFormGrid columns={3}>
          <label>ERP Batch No.<input value={current?.number ?? "Automatically generated"} readOnly /></label>
          <label>Factory Batch Ref.<input name="factory_ref" value={ref} maxLength={120} onChange={e => { setRef(e.target.value); fail(""); }} /></label>
          <label>Batch Quantity<input name="quantity" type="number" required min={1} step={1} max={available} defaultValue={current?.quantity} /></label>
          <label>Production Date<input type="date" name="production_date" defaultValue={current?.production_date ?? ""} /></label>
          <label>Expected Inspection Date<input type="date" name="expected_date" defaultValue={current?.expected_date ?? ""} /></label>
          <label>Notes<textarea name="notes" rows={2} maxLength={2000} defaultValue={current?.notes ?? ""} /></label>
        </ErpFormGrid>
        {duplicate && <label className="checkbox-label" key={ref}><input name="repeat" type="checkbox" required value="yes" />This reference already exists on this PO line. Use it for a separate batch.</label>}
      </ErpFormSection> : mode === "archive" ? <p>Archive {current?.number}? The batch number will remain reserved.</p> :
        <ErpFormSection title={current!.number + " · " + current!.quantity + " units"}>
          {scope ? <p>Reinspect the same {scope.submitted} units starting at unit {scope.first_unit}. Coverage is unchanged.</p> :
            <p className="fieldset-note">Use traceable unit positions within this batch. Enter coverage only with an authorized sampling arrangement. This does not approve shipment.</p>}
          <ErpFormGrid columns={3}>
            {!scope && <>
              <label>First Unit<input type="number" name="first_unit" min={1} max={current!.quantity} required /></label>
              <label>Submitted Quantity<input type="number" name="quantity" min={1} max={current!.quantity} required /></label>
            </>}
            <label>Physical Sample Quantity<input type="number" name="sample" min={1} max={scope?.represented ?? scope?.submitted ?? current!.quantity} required /></label>
            {!scope && <>
              <label>Represented Quantity<input type="number" name="represented" min={1} max={current!.quantity} /></label>
              <label>Sampling Arrangement Ref.<input name="arrangement" maxLength={200} /></label>
            </>}
          </ErpFormGrid>
        </ErpFormSection>}
      {alert}
      <div className="form-actions erp-form-actions">
        <button type="submit" className="primary-action" disabled={busy}>{busy ? "Saving…" : mode === "create" ? "Create Batch" : mode === "edit" ? "Save Changes" : titles[mode]}</button>
        <button type="button" className={secondary} disabled={busy} onClick={() => { if(!canDiscard())return; setMode(null); fail(""); }}>Cancel</button>
      </div>
    </ErpForm> : <>
      {canInspect&&lines.length>1&&<details className="bqa-queue"><summary>Select products for inspection ({queue.length||"all"})</summary>
        <p>Select the products to work through on this PO. Save each batch separately.</p>
        {lines.map(l=><label key={l.id}><input type="checkbox" checked={queue.includes(l.id)} onChange={e=>{
          const ids=e.target.checked?[...queue,l.id]:queue.filter(id=>id!==l.id);
          setQueue(ids);
          if(ids.length&&!ids.includes(lineId))void changeLine(ids[0]);
        }} disabled={busy}/>{l.sku} · {l.name}</label>)}
      </details>}
      <ErpFormGrid>
        <label>Purchase Order Line<select value={lineId} disabled={busy} onChange={e => changeLine(e.target.value)}>
          {lines.filter(l=>!queue.length||queue.includes(l.id)||l.id===lineId).map((row, i) => <option value={row.id} key={row.id}>{i + 1} · {row.sku} · {row.name}</option>)}
        </select></label>
        <label>Search batches<input type="search" placeholder="ERP Batch No. or Factory Batch Ref." value={search} onChange={e => { setSearch(e.target.value); select(""); }} /></label>
      </ErpFormGrid>
      <p className="fieldset-note">{order.vendor_po_number} · {order.vendor_name} · {Math.max(0, data.remaining)} available for batch assignment
        {data.legacy && " · Legacy inspection without a verified batch"}</p>
      {alert}
      <div className="pb-list">
        <div className="pb-row pb-head">{["ERP Batch No.", "Factory Batch Ref.", "SKU", "Batch Qty", "Submitted Qty", "Inspection Status", "Production Date", "Actions"].map(h => <span key={h}>{h}</span>)}</div>
        {matches.map(row => <div key={row.id} className="pb-row" data-selected={selected === row.id}>
          <strong>{row.number}</strong><span data-label="Factory Batch Ref.">{row.factory_ref || "—"}</span><span data-label="SKU">{line.sku}</span>
          <span data-label="Batch Qty">{row.quantity}</span><span data-label="Submitted Qty">{submitted(row) || "—"}</span>
          <span data-label="Inspection Status">{row.status === "archived" ? "Archived" : row.scopes.length ? row.scopes.map(s=>{const last=attempts(s.id).at(-1);return last?status(last):"Submitted"}).join(", ") : "—"}</span>
          <span data-label="Production Date">{row.production_date ?? "—"}</span>
          <button type="button" className="text-action" disabled={busy} onClick={() => select(row.id)}>{row.status === "archived" ? "View history" : "Select Existing Batch"}</button>
        </div>)}
        {!matches.length && <p>{search ? "No matching batches." : "No production batches on this PO line."}</p>}
      </div>
      {current && <article className="pb-details">
        <div className="pb-tools"><strong>{current.number} · {current.status}</strong>
          {editable && current.status === "draft" && <>
            <button type="button" className={secondary} disabled={busy} onClick={() => start("edit", current)}>Edit Batch</button>
            <button type="button" className="text-action" disabled={busy} onClick={() => start("archive", current)}>Archive</button>
          </>}
          {canInspect && !["pending_approval","pending_vendor_confirmation","cancelled"].includes(line.production_status) && current.status !== "archived" && submitted(current) < current.quantity &&
            <button type="button" className="primary-action" disabled={busy} onClick={() => start("inspect", current)}>Submit for Inspection</button>}
        </div>
        {current.status !== "archived" && <p>Linked quantities · Staged {current.staged} · Factory exited {current.exited} · Unallocated {current.quantity - current.staged - current.exited}</p>}
        {current.expected_date && <p>Expected inspection {current.expected_date}</p>}{current.notes && <p>{current.notes}</p>}
        {current.scopes.map(s => <div key={s.id}>
          <span>Units {s.first_unit}–{s.first_unit+s.submitted-1} · Represented {s.represented ?? "unknown"} · Samples {s.attempts.map(t => t.sample).join(" → ")}
            {!attempts(s.id).length&&!s.attempts[0]?.product && " · Separate submission, no linked PO inspection"}</span>
          {attempts(s.id).map(r=><InspectionForm key={r.attempt+r.version} r={r} save={canInspect?record:undefined} done={refresh}/>)}
          {canInspect && attempts(s.id).at(-1)?.outcome==="Failed" && <div className="pb-tools"><strong>Corrective Inspection Required</strong>
            <button type="button" className={secondary} disabled={busy} onClick={()=>start("retest",current,s)}>Start Corrective Inspection</button></div>}
        </div>)}
      </article>}
    </>}
  </section>;
}
