"use client";
import {submitTest} from "@/lib/test-submit";

import Link from "next/link";
import {ShipmentLines,type Flow} from "../purchasing/freight-panel";
import {useUnsavedChanges} from "@/components/ui/use-unsaved-changes";
import { useRef,type FormEvent,useState } from "react";
import { useFormStatus } from "react-dom";
import { EmptyState, StatusBadge } from "@/components/ui";
import { numberFormatter } from "@/lib/formatters";
import type { ContainerReceivingWorkspace } from "@/lib/container-receiving";

type Quantities = { regular: string; hold: string; damaged: string };
type FormAction = (formData: FormData) => void | Promise<void>;

function PostReceiptButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button className="primary-action" disabled={disabled || pending} type="submit">{pending ? "Saving Receipt..." : "Save Receipt"}</button>;
}

export function ContainerReceivingPage({ flow,completeAction, error, notice, postAction, workspace }: { flow?:Flow|null;completeAction: FormAction; error?: string; notice?: string; postAction: FormAction; workspace: ContainerReceivingWorkspace | null }) {
  const initialWarehouseId = workspace?.container.destinationWarehouseId ?? "";
  const [warehouseId, setWarehouseId] = useState(initialWarehouseId);
  const [locationId, setLocationId] = useState(workspace?.locations.find((location) => location.warehouseId === initialWarehouseId)?.id ?? "");
  const [quantities, setQuantities] = useState<Record<string, Quantities>>({});

  const [dirty,setDirty]=useState(false);
  const [problem,report]=useState("");
  const [busy,pending]=useState(false);
  const form=useRef<HTMLFormElement>(null),locked=useRef(false),retry=useRef<{body:string;key:string}|null>(null);
  useUnsavedChanges(form,locked);
  if (!workspace) return <section className="dashboard-panel"><div className="form-alert">Container was not found.</div><Link className="secondary-action secondary-action--light" href="/?module=warehouse">Back to Warehouse</Link></section>;

  const { container, lines, locations, warehouses } = workspace;
  const eligible = ["arrived", "delivered", "partially_received"].includes(container.status) && !container.receivingCompletedAt;
  const receivingLocations = locations.filter((location) => location.warehouseId === warehouseId);
  const boxRows = lines.flatMap((line) => line.boxes.map((box) => ({ ...box, line })));
  const keyFor = (lineId: string, boxId: string | null) => `${lineId}_${boxId ?? "sku"}`;
  const amount = (value: string | undefined) => value ? Number(value) : 0;
  const boxTotal = (key: string) => {
    const current = quantities[key];
    return amount(current?.regular) + amount(current?.hold) + amount(current?.damaged);
  };
  const overReceived = boxRows.some((row) => !Number.isFinite(boxTotal(keyFor(row.line.id, row.id))) || boxTotal(keyFor(row.line.id, row.id)) > row.remaining + 0.000001);
  const receiptTotal = boxRows.reduce((sum, row) => sum + boxTotal(keyFor(row.line.id, row.id)), 0);
  const packedTotal = lines.reduce((sum, line) => sum + line.packed, 0);
  const receivedTotal = lines.reduce((sum, line) => sum + line.received, 0);
  const pendingBoxes = boxRows.reduce((sum, row) => sum + row.remaining, 0);
  const outstanding = Number((packedTotal-receivedTotal).toFixed(3));
  const projected = lines.reduce((sum,line)=>sum+Math.max(0,...line.boxes.map(box=>
    box.remaining-boxTotal(keyFor(line.id,box.id)))),0);
  const unsaved = dirty || receiptTotal !== 0;
  const blocked = unsaved || Boolean(problem) || busy || (flow!==undefined&&!flow?.post);
  function checkChanges(event:FormEvent<HTMLFormElement>){
    if (!busy) report("");
    setDirty(Array.from(event.currentTarget.elements).some(field=>{
      if(field instanceof HTMLSelectElement)return field.value!==(field.name==="warehouse_id"?initialWarehouseId:workspace?.locations.find(l=>l.warehouseId===initialWarehouseId)?.id??"");
      if(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement){
        if(field.type==="hidden")return false;
        return field.value!==(field.name==="received_date"?workspace?.today:"");
      }
      return false;
    }));
  }
  const updateQuantity = (key: string, condition: keyof Quantities, value: string) => setQuantities((current) => ({ ...current, [key]: { regular: current[key]?.regular ?? "", hold: current[key]?.hold ?? "", damaged: current[key]?.damaged ?? "", [condition]: value } }));
  const canSubmit = Boolean(warehouseId && locationId && receiptTotal > 0 && !overReceived);

  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(locked.current||!flow?.post)return;
    const values=new FormData(e.currentTarget);
    const posted=boxRows.flatMap(row=>{
      const key=keyFor(row.line.id,row.id);
      return boxTotal(key)>0?[{line_id:row.line.id,box_id:row.id,notes:values.get("notes_"+key),
       regular:amount(quantities[key]?.regular),damaged:amount(quantities[key]?.damaged),hold:amount(quantities[key]?.hold)}]:[];
    });
    const payload={operation:"receive",warehouse:warehouseId,location:locationId,date:values.get("received_date"),notes:values.get("notes"),lines:posted};
    const body=JSON.stringify(payload);
    if(retry.current?.body!==body)retry.current={body,key:crypto.randomUUID()};
    locked.current=true;pending(true);report("");
    try{
      const data=new FormData();
      data.set("container_id",container.id);
      data.set("token",retry.current.key);
      data.set("revision",String(flow.data.version));
      data.set("payload",body);
      const message=(await submitTest("receipt",data)).error;
      if(!message){window.location.reload();return}
      report(message);
    }catch{report("Receipt could not be confirmed. Retry unchanged or reload to check posted receipts.")}
    locked.current=false;pending(false);
  }
  return <section className={"dashboard-panel container-receiving-page"+(flow?" dock-receiving":"")}>
    <section className="form-header"><div><span className="eyebrow">Warehouse Receiving</span><h2>{container.number}</h2><p><StatusBadge tone="good" value={container.status.replaceAll("_", " ")} /> <span>{numberFormatter.format(packedTotal)} SKU sets packed · {numberFormatter.format(receivedTotal)} complete sets saved · {numberFormatter.format(packedTotal - receivedTotal)} sets outstanding in saved receipts</span></p></div><Link className="secondary-action secondary-action--light" href="/?module=warehouse">Back to Warehouse</Link></section>
    {error ? <div className="form-alert" role="alert">{error}</div> : null}
    {notice === "receipt_posted" ? <div className="form-alert form-alert--success" role="status">Receipt saved. Post any remaining counts or complete receiving below.</div> : null}
    {flow&&<ShipmentLines data={flow.data} canInspect={flow.canInspect} dock/>}
    {flow===null?<p role="alert">Cannot verify shipment and QA details. Reload before receiving.</p>:!eligible ? container.receivingCompletedAt && outstanding===0 ? null : <EmptyState text="This container is not awaiting warehouse receiving." /> : pendingBoxes <= 0 ? <EmptyState text="All packed boxes have been received. Complete receiving below to finalize the delivery." /> : <form onChange={checkChanges} ref={form} action={flow?undefined:postAction} onSubmit={flow?submit:undefined} className="customer-form">
      <input name="container_id" type="hidden" value={container.id} />
      <section className="data-section"><div className="section-title"><h3>Receipt Details</h3></div><div className="warehouse-receipt-fields">
        <label>Warehouse<select disabled={Boolean(container.destinationWarehouseId)} name={container.destinationWarehouseId ? undefined : "warehouse_id"} onChange={(event) => { const nextWarehouseId = event.target.value; setWarehouseId(nextWarehouseId); setLocationId(locations.find((location) => location.warehouseId === nextWarehouseId)?.id ?? ""); }} required value={warehouseId}><option value="">Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</option>)}</select></label>
        {container.destinationWarehouseId ? <input name="warehouse_id" type="hidden" value={warehouseId} /> : null}
        <label>Receiving Location<select name="receiving_location_id" onChange={(event) => setLocationId(event.target.value)} required value={locationId}><option value="">Select location</option>{receivingLocations.map((location) => <option key={location.id} value={location.id}>{location.code}{location.name ? ` · ${location.name}` : ""}</option>)}</select></label>
        <label>Received Date<input defaultValue={workspace.today} max={workspace.today} name="received_date" required type="date" /></label>
        {flow?<p>Received by your signed-in staff account. Use Hold for quarantine.</p>:<label>Received By<input autoComplete="name" maxLength={120} name="received_by_name" placeholder="Receiver's name" required /></label>}
      </div>{warehouseId && !receivingLocations.length ? <p className="warehouse-receipt-warning">This warehouse has no active receiving location.</p> : null}</section>

      <section className="data-section"><div className="section-title warehouse-receipt-title"><h3>Box Counts</h3><PostReceiptButton disabled={!canSubmit||busy||(flow!==undefined&&!flow?.post)} /></div>{problem&&<p className="form-alert" role="alert">{problem}</p>}<div className="table-wrap"><table className="warehouse-receipt-table"><thead><tr><th>SKU / Product</th><th>Box</th><th>Expected</th><th>Saved</th><th>Saved remaining</th><th>Good</th><th>Hold</th><th>Damaged</th><th>Projected remaining</th><th>Notes</th></tr></thead><tbody>{boxRows.map((row) => {
        const key = keyFor(row.line.id, row.id);
        const total = boxTotal(key);
        const current = quantities[key];
        const allocation=flow?.data.items.find(i=>i.id===row.line.id);
        const disabled = row.remaining === 0 || row.line.legacyUnassigned;
        return <tr key={key}><td><strong>{row.line.sku}</strong><small>{row.line.productName}</small>{flow&&<small>{allocation?.batch??"No recorded batch"}</small>}{allocation?.critical&&<strong className="freight-warning">Critical QA hold · Hold or Damaged only</strong>}</td><td><strong>{row.label}</strong>{row.line.legacyUnassigned ? <small>Earlier receipt has no box assignment; reconcile it before receiving more boxes.</small> : null}</td><td>{numberFormatter.format(row.line.packed)}</td><td>{numberFormatter.format(row.received)}</td><td><strong>{numberFormatter.format(row.remaining)}</strong></td>{(["regular", "hold", "damaged"] as const).map((condition) => <td data-field={condition==="regular"?"Good":condition==="hold"?"Hold":"Damaged"} key={condition}><input aria-label={`${row.line.sku} ${row.label} ${condition === "regular" ? "good" : condition} quantity`} disabled={disabled||(condition==="regular"&&allocation?.critical)} max={row.remaining} min="0" name={`${condition}_${key}`} onChange={(event) => updateQuantity(key, condition, event.target.value)} step={allocation?.batch||allocation?.boxes.length?"1":"0.001"} type="number" value={current?.[condition] ?? ""} /></td>)}<td className={total > row.remaining + 0.000001 ? "warehouse-receipt-over" : ""}>{numberFormatter.format(Math.max(0, row.remaining - total))}{total > row.remaining + 0.000001 ? <small>Over remaining</small> : null}</td><td><input aria-label={`${row.line.sku} ${row.label} receiving notes`} disabled={disabled} name={`notes_${key}`} placeholder="Shortage or condition note" /></td></tr>;
      })}</tbody></table></div><div className="warehouse-receipt-total"><span>Unsaved units / cartons</span><strong>{numberFormatter.format(receiptTotal)}</strong><span>Projected units / cartons outstanding</span><strong>{numberFormatter.format(Math.max(0, pendingBoxes - receiptTotal))}</strong><span>Projected sets outstanding after save</span><strong>{numberFormatter.format(projected)}</strong></div></section>

      <section className="data-section"><div className="section-title"><h3>Receipt Notes</h3></div><div className="warehouse-receipt-notes"><label className="sr-only" htmlFor="receipt-notes">Receipt notes</label><textarea id="receipt-notes" name="notes" placeholder="Delivery condition, count differences, or other receiving notes" rows={3} /></div></section>
      {problem&&<p role="alert" className="form-alert">{problem}</p>}<div className="form-actions"><PostReceiptButton disabled={!canSubmit||busy||(flow!==undefined&&!flow?.post)} /><Link className="secondary-action secondary-action--light" href="/?module=warehouse">Cancel</Link></div>
    </form>}
    {container.receivingCompletedAt && outstanding===0 && <section className="data-section">
      <div className="section-title"><h3>Complete Receiving</h3></div>
      <p className="warehouse-receipt-total" role="status">Receiving complete. {numberFormatter.format(receivedTotal)} sets saved · 0 outstanding.</p>
    </section>}
    {eligible && flow!==null && <form action={flow ? async data=>{
      const result=await submitTest("finish",data);
      if(result.redirectTo)window.location.assign(result.redirectTo);
      else report(result.error??"Check receiving.");
    } : completeAction} className="data-section warehouse-complete-receiving" onSubmit={event=>{
      if(blocked || locked.current || !window.confirm(outstanding>0
        ? "Complete with "+numberFormatter.format(outstanding)+" outstanding sets? This will record the saved shortage as an exception."
        : "Complete receiving for this container?")){event.preventDefault();return}
      const confirmation = event.currentTarget.querySelector<HTMLInputElement>("input[name=confirmed]");
      if (confirmation) confirmation.value="yes";
      locked.current=true;
      pending(true);
    }}>
      <input name="container_id" type="hidden" value={container.id}/>
      <input name="revision" type="hidden" value={flow?.data.version??""}/>
      <input name="outstanding" type="hidden" value={outstanding}/>
      <input name="confirmed" type="hidden" defaultValue="no"/>
      <div className="section-title"><h3>Complete Receiving</h3></div>
      <p role="status">{unsaved?"Save the current receipt before completing receiving.":
        outstanding>0?numberFormatter.format(outstanding)+" sets outstanding in saved receipts. Complete only if the shortage is final.":"All expected sets have been received."}</p>
      <div className="warehouse-receipt-fields">
        <label>Delivery Date<input defaultValue={workspace.today} max={workspace.today} name="delivery_date" required type="date"/></label>
        {!flow&&<label>Completed By<input autoComplete="name" maxLength={120} name="completed_by_name" required /></label>}
      </div>
      <div className="form-actions"><button className="primary-action" disabled={blocked} type="submit">{!unsaved&&outstanding>0?"Complete with Exceptions":"Complete Receiving"}</button></div>
    </form>}
  </section>;
}
