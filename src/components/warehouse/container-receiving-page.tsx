"use client";

import Link from "next/link";
import { useState } from "react";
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

export function ContainerReceivingPage({ completeAction, error, notice, postAction, workspace }: { completeAction: FormAction; error?: string; notice?: string; postAction: FormAction; workspace: ContainerReceivingWorkspace | null }) {
  const initialWarehouseId = workspace?.container.destinationWarehouseId ?? "";
  const [warehouseId, setWarehouseId] = useState(initialWarehouseId);
  const [locationId, setLocationId] = useState(workspace?.locations.find((location) => location.warehouseId === initialWarehouseId)?.id ?? "");
  const [quantities, setQuantities] = useState<Record<string, Quantities>>({});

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
  const updateQuantity = (key: string, condition: keyof Quantities, value: string) => setQuantities((current) => ({ ...current, [key]: { regular: current[key]?.regular ?? "", hold: current[key]?.hold ?? "", damaged: current[key]?.damaged ?? "", [condition]: value } }));
  const canSubmit = Boolean(warehouseId && locationId && receiptTotal > 0 && !overReceived);

  return <section className="dashboard-panel container-receiving-page">
    <section className="form-header"><div><span className="eyebrow">Warehouse Receiving</span><h2>{container.number}</h2><p><StatusBadge tone="good" value={container.status.replaceAll("_", " ")} /> <span>{numberFormatter.format(packedTotal)} SKU sets packed · {numberFormatter.format(receivedTotal)} complete sets received · {numberFormatter.format(packedTotal - receivedTotal)} sets remaining</span></p></div><Link className="secondary-action secondary-action--light" href="/?module=warehouse">Back to Warehouse</Link></section>
    {error ? <div className="form-alert" role="alert">{error}</div> : null}
    {notice === "receipt_posted" ? <div className="form-alert form-alert--success" role="status">Receipt saved. Post any remaining counts or complete receiving below.</div> : null}
    {!eligible ? <EmptyState text="This container is not awaiting warehouse receiving." /> : pendingBoxes <= 0 ? <EmptyState text="All packed boxes have been received. Complete receiving below to finalize the delivery." /> : <form action={postAction} className="customer-form">
      <input name="container_id" type="hidden" value={container.id} />
      <section className="data-section"><div className="section-title"><h3>Receipt Details</h3></div><div className="warehouse-receipt-fields">
        <label>Warehouse<select disabled={Boolean(container.destinationWarehouseId)} name={container.destinationWarehouseId ? undefined : "warehouse_id"} onChange={(event) => { const nextWarehouseId = event.target.value; setWarehouseId(nextWarehouseId); setLocationId(locations.find((location) => location.warehouseId === nextWarehouseId)?.id ?? ""); }} required value={warehouseId}><option value="">Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</option>)}</select></label>
        {container.destinationWarehouseId ? <input name="warehouse_id" type="hidden" value={warehouseId} /> : null}
        <label>Receiving Location<select name="receiving_location_id" onChange={(event) => setLocationId(event.target.value)} required value={locationId}><option value="">Select location</option>{receivingLocations.map((location) => <option key={location.id} value={location.id}>{location.code}{location.name ? ` · ${location.name}` : ""}</option>)}</select></label>
        <label>Received Date<input defaultValue={workspace.today} max={workspace.today} name="received_date" required type="date" /></label>
        <label>Received By<input autoComplete="name" maxLength={120} name="received_by_name" placeholder="Receiver's name" required /></label>
      </div>{warehouseId && !receivingLocations.length ? <p className="warehouse-receipt-warning">This warehouse has no active receiving location.</p> : null}</section>

      <section className="data-section"><div className="section-title warehouse-receipt-title"><h3>Box Counts</h3><PostReceiptButton disabled={!canSubmit} /></div><div className="table-wrap"><table className="warehouse-receipt-table"><thead><tr><th>SKU / Product</th><th>Box</th><th>Expected</th><th>Previously Received</th><th>Remaining</th><th>Good</th><th>Hold</th><th>Damaged</th><th>After This Receipt</th><th>Notes</th></tr></thead><tbody>{boxRows.map((row) => {
        const key = keyFor(row.line.id, row.id);
        const total = boxTotal(key);
        const current = quantities[key];
        const disabled = row.remaining === 0 || row.line.legacyUnassigned;
        return <tr key={key}><td><strong>{row.line.sku}</strong><small>{row.line.productName}</small></td><td><strong>{row.label}</strong>{row.line.legacyUnassigned ? <small>Earlier receipt has no box assignment; reconcile it before receiving more boxes.</small> : null}</td><td>{numberFormatter.format(row.line.packed)}</td><td>{numberFormatter.format(row.received)}</td><td><strong>{numberFormatter.format(row.remaining)}</strong></td>{(["regular", "hold", "damaged"] as const).map((condition) => <td key={condition}><input aria-label={`${row.line.sku} ${row.label} ${condition === "regular" ? "good" : condition} quantity`} disabled={disabled} max={row.remaining} min="0" name={`${condition}_${key}`} onChange={(event) => updateQuantity(key, condition, event.target.value)} step="0.001" type="number" value={current?.[condition] ?? ""} /></td>)}<td className={total > row.remaining + 0.000001 ? "warehouse-receipt-over" : ""}>{numberFormatter.format(Math.max(0, row.remaining - total))}{total > row.remaining + 0.000001 ? <small>Over remaining</small> : null}</td><td><input aria-label={`${row.line.sku} ${row.label} receiving notes`} disabled={disabled} name={`notes_${key}`} placeholder="Shortage or condition note" /></td></tr>;
      })}</tbody></table></div><div className="warehouse-receipt-total"><span>Box / SKU units in this receipt</span><strong>{numberFormatter.format(receiptTotal)}</strong><span>Units still unreceived</span><strong>{numberFormatter.format(Math.max(0, pendingBoxes - receiptTotal))}</strong></div></section>

      <section className="data-section"><div className="section-title"><h3>Receipt Notes</h3></div><div className="warehouse-receipt-notes"><label className="sr-only" htmlFor="receipt-notes">Receipt notes</label><textarea id="receipt-notes" name="notes" placeholder="Delivery condition, count differences, or other receiving notes" rows={3} /></div></section>
      <div className="form-actions"><PostReceiptButton disabled={!canSubmit} /><Link className="secondary-action secondary-action--light" href="/?module=warehouse">Cancel</Link></div>
    </form>}
    {eligible ? <form action={completeAction} className="data-section warehouse-complete-receiving" onSubmit={(event) => { if (!window.confirm(packedTotal > receivedTotal ? "Complete receiving with shortages? Remaining packed quantities will become receiving exceptions." : "Complete receiving for this container?")) event.preventDefault(); }}><input name="container_id" type="hidden" value={container.id} /><div className="section-title"><h3>Complete Receiving</h3></div><p>{packedTotal > receivedTotal ? `${numberFormatter.format(packedTotal - receivedTotal)} complete SKU sets remain unreceived and will be recorded as exceptions.` : "All packed complete SKU sets have been received."} Save any counts entered above before completing.</p><div className="warehouse-receipt-fields"><label>Delivery Date<input defaultValue={workspace.today} max={workspace.today} name="delivery_date" required type="date" /></label><label>Completed By<input autoComplete="name" maxLength={120} name="completed_by_name" required /></label></div><div className="form-actions"><button className="primary-action" disabled={receiptTotal > 0} type="submit">{packedTotal > receivedTotal ? "Complete with Exceptions" : "Complete Receiving"}</button></div></form> : null}
  </section>;
}
