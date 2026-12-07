"use client";

import { useRef, useState, type ReactNode } from "react";
import { InventoryLocationPicker } from "./inventory-location-picker";
import { UNSPECIFIED_PICK_LOCATION_CODE } from "@/lib/inventory-location-reconciliation";

type Option = { id: string; name: string };
type Location = Option & {
  is_pickable: boolean;
  warehouse_id: string;
  warehouse_name: string;
  location_code: string;
  zone_id: string | null;
  zone_code: string | null;
  aisle_id: string | null;
  aisle_code: string | null;
};
type Box = { id: string; box_sequence: number; box_label: string | null };

export function InventoryLocationDrafts({
  existingRows,
  existingCount,
  boxes,
  countBoxes,
  noBoxNeeded,
  partInventory,
  locations,
  warehouses,
}: {
  existingRows: ReactNode;
  existingCount: number;
  boxes: Box[];
  countBoxes: boolean;
  noBoxNeeded: boolean;
  partInventory: boolean;
  locations: Location[];
  warehouses: Option[];
}) {
  const nextId = useRef(0);
  const [drafts, setDrafts] = useState<{ id: number; unknownLocation: boolean }[]>([]);
  const [draftQuantities, setDraftQuantities] = useState<Record<number, string>>({});
  const unassignedLocations = locations.filter((location) => location.location_code === UNSPECIFIED_PICK_LOCATION_CODE && location.is_pickable);
  const listedLocations = countBoxes ? locations.filter((location) => location.location_code !== UNSPECIFIED_PICK_LOCATION_CODE) : locations;
  const canRecordUnknown = warehouses.some((warehouse) => unassignedLocations.some((location) => location.warehouse_id === warehouse.id));
  const addDraft = (unknownLocation: boolean) => {
    const id = ++nextId.current;
    setDrafts((current) => [...current, { id, unknownLocation }]);
  };

  return (
    <>
      <fieldset>
        <legend>Inventory Balances</legend>
        <div className="inventory-balance-list">
          {existingCount === 0 && drafts.length === 0 ? (
            <p>{countBoxes ? "No inventory balances yet. Add a balance for each box type you physically counted." : "No inventory balances yet. Enter the physical total above; any stock without a known location will be recorded as Location Unassigned."}</p>
          ) : (
            <>
              <div className="inventory-balance-column-headings" aria-hidden="true">
                <span>{noBoxNeeded ? "Balance" : "Box"}</span>
                <span>{noBoxNeeded ? "Units on hand" : "On Hand"}</span>
                <span>Condition</span>
                <span>Warehouse</span>
                <span>Zone</span>
                <span>Aisle</span>
                <span>Section</span>
              </div>
              {existingRows}
              {drafts.map(({ id, unknownLocation }) => (
                <div className="inventory-draft-row" key={id}>
                  <div className="inventory-draft-row-heading">
                    <strong>{unknownLocation ? "New Location Unassigned balance" : "New location"}</strong>
                    <button
                      className="inventory-draft-remove"
                      onClick={() => {
                        setDrafts((current) => current.filter((item) => item.id !== id));
                        setDraftQuantities((current) => {
                          const next = { ...current };
                          delete next[id];
                          return next;
                        });
                        const expected = document.querySelector<HTMLInputElement>('input[name="expected_on_hand_quantity"]');
                        if (!countBoxes && existingCount === 0 && drafts.length === 1 && expected?.value === draftQuantities[id]) {
                          expected.value = "0";
                          expected.dispatchEvent(new Event("input", { bubbles: true }));
                        }
                      }}
                      type="button"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="inventory-balance-entry">
                    <input name="new_balance_ids" type="hidden" value={id} />
                    {noBoxNeeded ? <strong className="inventory-balance-box-name">{partInventory ? "Part quantity" : "Item quantity"}</strong> : <label className="inventory-balance-field inventory-balance-field--box">
                      <span>Box</span>
                      <select
                        defaultValue={countBoxes ? "" : boxes[0]?.id ?? "__create_default_box_1__"}
                        name={`new_product_packing_box_id_${id}`}
                        required={countBoxes}
                      >
                        {countBoxes ? <option value="">Select counted box type</option> : null}
                        {boxes.length === 0 ? (
                          <option value="__create_default_box_1__">Box 1</option>
                        ) : null}
                        {boxes.map((box) => (
                          <option key={box.id} value={box.id}>
                            Box {box.box_sequence}{box.box_label ? ` / ${box.box_label}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>}
                    <label className="inventory-balance-field inventory-balance-field--on-hand">
                      <span>{noBoxNeeded ? "Units on hand" : "On Hand"}</span>
                      <input
                        min={1}
                        name={`new_quantity_on_hand_${id}`}
                        onChange={(event) => {
                          const previous = draftQuantities[id] ?? "";
                          const next = event.target.value;
                          setDraftQuantities((current) => ({ ...current, [id]: next }));
                          const expected = document.querySelector<HTMLInputElement>('input[name="expected_on_hand_quantity"]');
                          if (!countBoxes && existingCount === 0 && drafts.length === 1 && expected && ["", "0", previous].includes(expected.value)) {
                            expected.value = next || "0";
                            expected.dispatchEvent(new Event("input", { bubbles: true }));
                          }
                        }}
                        required
                        step={1}
                        type="number"
                        value={draftQuantities[id] ?? ""}
                      />
                    </label>
                    <label className="inventory-balance-field inventory-balance-field--condition">
                      <span>Condition</span>
                      <select defaultValue="regular" name={`new_inventory_condition_${id}`}>
                        <option value="regular">Regular</option>
                        <option value="to_be_inspected">To Be Inspected</option>
                        <option value="hold">Hold</option>
                        <option value="damaged">Damaged</option>
                        <option value="demolished_trash">Demolished / Trash</option>
                      </select>
                    </label>
                    <InventoryLocationPicker
                      draftId={String(id)}
                      locations={unknownLocation ? unassignedLocations : listedLocations}
                      unassignedOnly={unknownLocation}
                      warehouses={warehouses}
                    />
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend>Add Inventory Location</legend>
        <p className="fieldset-note">{countBoxes ? "Record the quantity you counted for each box type. Use Move stock to relocate an existing balance." : "A new balance increases the quantity assigned to listed locations. Check it against the proposed physical total before saving. Use Move stock to relocate an existing balance."}</p>
        <div className="form-actions">
          <button className="secondary-action secondary-action--light" onClick={() => addDraft(false)} type="button">Add a location</button>
          {countBoxes && canRecordUnknown ? (
            <button className="secondary-action secondary-action--light" onClick={() => addDraft(true)} type="button">Record boxes with unknown location</button>
          ) : null}
        </div>
      </fieldset>
    </>
  );
}
