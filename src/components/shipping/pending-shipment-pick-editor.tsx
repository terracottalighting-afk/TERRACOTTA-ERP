"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { numberFormatter } from "@/lib/formatters";
import { reviewPendingShipmentPicks, type PendingPickLine } from "@/lib/pending-shipment-picks";
import type { ShipmentCreationResult } from "./shipment-create-form";

export type PendingShipmentEditorLine = PendingPickLine & {
  sku: string;
  product: string;
  ordered: number;
  previouslyShipped: number;
};

export function PendingShipmentPickEditor({ action, ids, lines, backHref }: {
  action: (data: FormData) => Promise<ShipmentCreationResult>;
  ids: { order: string; shipment: string; packingList: string };
  lines: PendingShipmentEditorLine[];
  backHref: string;
}) {
  const router = useRouter();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [collapsedLines, setCollapsedLines] = useState(() => new Set<string>());
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const hasUnsavedPicks = Object.keys(quantities).length > 0;
  const [failure, setFailure] = useState<{ error: string; itemErrors?: Record<string, string> } | null>(null);
  const field = (lineId: string, binId: string) => `packing_balance_${lineId}_${binId}`;
  const progress = reviewPendingShipmentPicks(lines.map((line) => ({
    ...line,
    boxes: line.boxes.map((box) => ({
      ...box,
      bins: box.bins.map((bin) => ({
        ...bin,
        quantity: quantities[field(line.id, bin.id)] ?? bin.quantity,
      })),
    })),
  })));
  const canSave = progress.some((line) => line.planned > 0) && progress.every((line) => line.errors.length === 0);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !canSave) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    setFailure(null);
    try {
      const result = await action(data);
      if ("redirectTo" in result) {
        router.replace(result.redirectTo);
        return;
      }
      setFailure(result);
    } catch {
      setFailure({ error: "The save response could not be received. Review the saved draft before retrying." });
    }
    submitting.current = false;
    setPending(false);
  }

  return <form className="pending-picks-editor" aria-label="Edit Picks" onSubmit={save} noValidate aria-busy={pending}>
    <input name="order_id" type="hidden" value={ids.order} />
    <input name="shipment_id" type="hidden" value={ids.shipment} />
    <input name="packing_list_id" type="hidden" value={ids.packingList} />
    <p className="fieldset-note">
      Enter the planned pick quantity at each bin. You can save an incomplete plan and finish it before confirming physical picks.
    </p>
    {failure && <p className="form-alert" role="alert">{failure.error}</p>}
    <div className="table-wrap">
      <table className="data-table pending-shipment-pick-table">
        <thead><tr>
          <th scope="col">SKU / Item</th>
          <th scope="col">Order Qty</th>
          <th scope="col">Previously Shipped</th>
          <th scope="col">Remaining</th>
          <th scope="col">Ready to Ship</th>
        </tr></thead>
        {lines.map((line, index) => {
          const summary = progress[index];
          const expanded = !collapsedLines.has(line.id);
          const panelId = `pending-pick-panel-${line.id}`;
          const errorId = `pending-pick-error-${line.id}`;
          const lineErrors = [...summary.errors, ...(failure?.itemErrors?.[line.id] ? [failure.itemErrors[line.id]] : [])];
          return <tbody key={line.id} data-pending-pick-sku={line.sku}>
            <tr>
              <th scope="row"><strong>{line.sku}</strong><br />{line.product}</th>
              <td>{numberFormatter.format(line.ordered)}</td>
              <td>{numberFormatter.format(line.previouslyShipped)}</td>
              <td>{numberFormatter.format(line.remaining)}</td>
              <td>
                <div className="pending-pick-row-actions">
                  <strong aria-live="polite" data-ready-to-ship>{summary.ready === null ? "Check picks" : numberFormatter.format(summary.ready)}</strong>
                  <button
                    aria-controls={panelId}
                    aria-expanded={expanded}
                    className="pending-pick-toggle"
                    type="button"
                    onClick={() => setCollapsedLines((previous) => {
                      const next = new Set(previous);
                      if (next.has(line.id)) next.delete(line.id);
                      else next.add(line.id);
                      return next;
                    })}
                  >
                    <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                    <span>{expanded ? "Hide Qty and Locations" : "Qty and Locations"}<span className="sr-only"> for {line.sku}</span></span>
                  </button>
                </div>
                {summary.incomplete && <div aria-live="polite" className="fieldset-note">
                  Incomplete box picks
                  <ul>{summary.boxes.map((box) => (
                    <li key={box.label}>
                      {box.label} · {box.picked} of {summary.planned} planned
                      {box.unmatched > 0 && ` · ${box.unmatched} unmatched`}
                    </li>
                  ))}</ul>
                </div>}
                <div className="shipment-pick-error" id={errorId} role="alert">
                  {lineErrors.map((message) => <div key={message}>{message}</div>)}
                </div>
              </td>
            </tr>
            <tr className="pending-pick-detail-row" hidden={!expanded} id={panelId}>
              <td colSpan={5}>
                <section className="order-pick-locations shipment-pick-panel pending-pick-detail-panel" aria-labelledby={`${panelId}-heading`}>
                  <header className="order-pick-locations-header">
                    <h4 id={`${panelId}-heading`}>Qty and Locations <span className="order-pick-locations-sku">· {line.sku}</span></h4>
                  </header>
                  <div className="order-pick-locations-body">
                    {line.boxes.map((box) => <section className="shipment-box-picks" key={box.label}>
                      <strong>{box.label}</strong>
                      {box.bins.length ? <table>
                        <thead><tr><th scope="col">Warehouse / Bin</th><th scope="col">Available at bin</th><th scope="col">Planned Pick Qty</th></tr></thead>
                        <tbody>{box.bins.map((bin) => {
                          const name = field(line.id, bin.id);
                          return <tr key={bin.id}>
                            <td>{bin.label}</td>
                            <td>{numberFormatter.format(bin.available)}</td>
                            <td><input
                              aria-label={`Planned pick quantity for ${line.sku}, ${box.label}, ${bin.label}`}
                              aria-describedby={errorId}
                              defaultValue={bin.quantity}
                              disabled={pending}
                              name={name}
                              type="number"
                              min="0"
                              max={bin.available}
                              step="1"
                              onChange={(event) => {
                                const input = event.currentTarget;
                                const quantity = input.validity.badInput ? Number.NaN : Number(input.value);
                                setQuantities((previous) => {
                                  const next = { ...previous };
                                  if (quantity === bin.quantity) delete next[name];
                                  else next[name] = quantity;
                                  return next;
                                });
                                setFailure(null);
                              }}
                            /></td>
                          </tr>;
                        })}</tbody>
                      </table> : <p className="fieldset-note">No pickable stock location for this box type.</p>}
                    </section>)}
                    {!line.boxes.length && <p className="fieldset-note">No eligible order quantity remains for this item.</p>}
                  </div>
                </section>
              </td>
            </tr>
          </tbody>;
        })}
      </table>
    </div>
    {!progress.some((line) => line.planned > 0) && <p className="fieldset-note">Enter at least one pick to save the draft.</p>}
    <div className="form-actions pending-pick-edit-actions">
      <button className="primary-action" disabled={pending || !canSave} type="submit">{pending ? "Saving Draft Picks…" : "Save Draft Picks"}</button>
      <Link className="secondary-action" href={backHref}>Cancel Edit</Link>
      <p className="fieldset-note pending-pick-save-status" role="status">
        {hasUnsavedPicks ? <><strong>Unsaved pick changes.</strong> Save Draft Picks or Cancel Edit before confirming.</> : "Saving a revised pick plan requires fresh physical confirmation. Inventory changes when the shipment is confirmed."}
      </p>
    </div>
  </form>;
}
