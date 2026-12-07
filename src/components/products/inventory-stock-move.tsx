"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { numberFormatter } from "@/lib/formatters";
import { ProductSaveButton } from "./product-save-button";

type Balance = {
  id: string;
  locationId: string;
  locationLabel: string;
  warehouseId: string;
  boxId: string | null;
  boxLabel: string;
  condition: string;
  onHand: number;
  reserved: number;
};
type Location = { id: string; warehouseId: string; label: string; pickable: boolean; damaged: boolean };

export function InventoryStockMove({ action, contextFields, inventoryFormId, balances, locations, noBoxNeeded, warehouses, reservationsReadable }: {
  action: (data: FormData) => Promise<void>;
  contextFields: ReactNode;
  inventoryFormId?: string;
  balances: Balance[];
  locations: Location[];
  noBoxNeeded: boolean;
  warehouses: { id: string; name: string }[];
  reservationsReadable: boolean;
}) {
  const [sourceId, setSourceId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [quantityText, setQuantityText] = useState("");
  const [inventoryDirty, setInventoryDirty] = useState(false);
  const [inventorySaving, setInventorySaving] = useState(false);
  const hasInventoryEdits = useRef<() => boolean>(() => false);
  const statusId = useId();

  useEffect(() => {
    if (!inventoryFormId) return;
    const form = document.getElementById(inventoryFormId);
    if (!(form instanceof HTMLFormElement)) return;

    const values = (source: HTMLFormElement) => JSON.stringify([...new FormData(source)].filter(([name]) =>
      !name.startsWith("$ACTION_") && name !== "confirmed_inventory_unassigned",
    ));
    const savedForm = form.cloneNode(true) as HTMLFormElement;
    savedForm.querySelectorAll(".inventory-draft-row").forEach((row) => row.remove());
    savedForm.reset();
    const savedValues = values(savedForm);
    const isDirty = () => values(form) !== savedValues || Array.from(form.elements).some((element) =>
      element instanceof HTMLInputElement && element.validity.badInput,
    );
    const isSaving = () => form.getAttribute("aria-busy") === "true";
    hasInventoryEdits.current = () => isSaving() || isDirty();
    const update = () => {
      setInventorySaving(isSaving());
      if (!isSaving()) setInventoryDirty(isDirty());
    };
    const afterReset = () => queueMicrotask(update);
    const observer = new MutationObserver(update);
    observer.observe(form, { attributes: true, attributeFilter: ["aria-busy"] });
    const list = form.querySelector(".inventory-balance-list");
    if (list) observer.observe(list, { childList: true, subtree: true });
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("reset", afterReset);
    update();
    return () => {
      hasInventoryEdits.current = () => false;
      observer.disconnect();
      form.removeEventListener("input", update);
      form.removeEventListener("change", update);
      form.removeEventListener("reset", afterReset);
    };
  }, [inventoryFormId]);

  const warehouseName = (id: string) => warehouses.find((warehouse) => warehouse.id === id)?.name ?? "Unknown warehouse";
  const sources = balances.filter((balance) => balance.onHand > 0 && warehouses.some((warehouse) => warehouse.id === balance.warehouseId));
  const unavailableReason = inventorySaving
    ? "Inventory is saving. Wait for the saved balances before moving stock."
    : inventoryDirty
    ? "Inventory edits are unsaved. Save Inventory / Locations before moving stock."
    : sources.length === 0
      ? "No saved stock balances are available to move. Add and save a balance in an active warehouse first."
      : !reservationsReadable
        ? "Bin commitments could not be verified. Refresh before moving stock."
        : null;
  const source = sources.find((balance) => balance.id === sourceId);
  const destinations = source ? locations.filter((location) => location.id !== source.locationId &&
    (source.condition !== "regular" || location.pickable) && (source.condition !== "damaged" || location.damaged)) : [];
  const destination = destinations.find((location) => location.id === locationId);
  const transfer = Boolean(source && destination && source.warehouseId !== destination.warehouseId);
  const destinationOnHand = balances.find((balance) => balance.locationId === locationId &&
    balance.boxId === source?.boxId && balance.condition === source?.condition)?.onHand ?? 0;
  const movable = source ? Math.max(0, Math.round((source.onHand - source.reserved) * 1000) / 1000) : 0;
  const quantity = Number(quantityText);
  const validQuantity = /^\d{1,11}(?:\.\d{1,3})?$/.test(quantityText) && quantity > 0 && quantity <= movable;
  const ready = Boolean(reservationsReadable && source && destination && validQuantity);
  const format = (count: number) => numberFormatter.format(Math.round(count * 1000) / 1000);

  if (unavailableReason) {
    return (
      <div className="inventory-stock-move">
        <button aria-describedby={statusId} className="inventory-stock-move-disabled" disabled type="button">Move stock</button>
        <p className="fieldset-note" id={statusId} role="status">{unavailableReason}</p>
      </div>
    );
  }

  return <details className="inventory-stock-move" open={inventoryFormId ? undefined : true}>
    <summary>Move stock</summary>
    <form action={action} className="customer-form product-editor-form" onSubmit={(event) => {
      if (hasInventoryEdits.current() || !ready) event.preventDefault();
    }}>
      {contextFields}
      <p className="fieldset-note">{noBoxNeeded ? "Relocate saved units with their existing condition." : "Relocate saved stock with its existing box type and condition."}</p>
      <div className="form-grid">
        <label>Source balance
          <select name="move_source_balance" required value={sourceId} onChange={(event) => {
            setSourceId(event.target.value);
            setLocationId("");
            setQuantityText("");
          }}>
            <option value="">Select source balance</option>
            {sources.map((balance) => <option key={balance.id} value={balance.id}>
              {[warehouseName(balance.warehouseId), balance.locationLabel, balance.boxLabel, balance.condition.replaceAll("_", " "), `${format(balance.onHand)}${noBoxNeeded ? " units" : ""} on hand`].filter(Boolean).join(" · ")}
            </option>)}
          </select>
        </label>
        <label>Destination location
          <select disabled={!source} name="move_destination_location" required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
            <option value="">Select destination location</option>
            {warehouses.map((warehouse) => {
              const options = destinations.filter((location) => location.warehouseId === warehouse.id);
              return options.length ? <optgroup key={warehouse.id} label={warehouse.name}>
                {options.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}
              </optgroup> : null;
            })}
          </select>
        </label>
        <label>{noBoxNeeded ? "Units to move" : "Quantity to move"}
          <input disabled={!source} min="0.001" max={movable} name="move_quantity" required step="0.001" type="number"
            value={quantityText} onChange={(event) => setQuantityText(event.target.value)} />
        </label>
      </div>
      {source ? <p className="fieldset-note">{format(movable)} can move before existing bin picks are checked. Order reservations stay with their fulfillment warehouse.</p> : null}
      {source && destination ? <>
        <input type="hidden" name="move_destination_warehouse" value={destination.warehouseId} />
        <input type="hidden" name="move_expected_source" value={JSON.stringify({
          locationId: source.locationId, boxId: source.boxId, condition: source.condition, onHand: source.onHand,
        })} />
        <input type="hidden" name="move_expected_destination" value={destinationOnHand} />
        {quantityText && !validQuantity ? <p className="form-alert" role="alert">Enter a positive quantity of no more than {format(movable)}.</p> : null}
        <div className="table-wrap">
          <table aria-label="Stock move preview">
            <thead><tr><th scope="col">Location</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
            <tbody>
              <tr><th scope="row">Source · {warehouseName(source.warehouseId)} · {source.locationLabel}</th><td>{format(source.onHand)}</td><td>{validQuantity ? format(source.onHand - quantity) : "—"}</td></tr>
              <tr><th scope="row">Destination · {warehouseName(destination.warehouseId)} · {destination.label}</th><td>{format(destinationOnHand)}</td><td>{validQuantity ? format(destinationOnHand + quantity) : "—"}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="fieldset-note">{[source.boxLabel, source.condition.replaceAll("_", " ")].filter(Boolean).join(" · ")}. The physical total stays the same.</p>
        {transfer ? <label className="inventory-unassigned-confirmation" key={JSON.stringify([sourceId, locationId, quantityText])}>
          <input name="confirm_warehouse_transfer" type="checkbox" required />
          Confirm warehouse transfer from {warehouseName(source.warehouseId)} to {warehouseName(destination.warehouseId)}
        </label> : null}
      </> : null}
      <div className="form-actions"><ProductSaveButton disabled={!ready} label={transfer ? "Save warehouse transfer" : "Save stock move"} /></div>
    </form>
  </details>;
}
