"use client";

import { useRef, useState, type ReactNode } from "react";
import { InventoryLocationPicker } from "./inventory-location-picker";

type Option = { id: string; name: string };
type Location = Option & {
  is_pickable: boolean;
  warehouse_id: string;
  warehouse_name: string;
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
  noBoxNeeded,
  locations,
  warehouses,
}: {
  existingRows: ReactNode;
  existingCount: number;
  boxes: Box[];
  noBoxNeeded: boolean;
  locations: Location[];
  warehouses: Option[];
}) {
  const nextId = useRef(0);
  const [draftIds, setDraftIds] = useState<number[]>([]);
  const [draftQuantities, setDraftQuantities] = useState<Record<number, string>>({});

  return (
    <>
      <fieldset>
        <legend>Inventory Balances</legend>
        <div className="inventory-balance-list">
          {existingCount === 0 && draftIds.length === 0 ? (
            <p>No inventory balances yet. Enter the physical total above; any stock without a known location will be recorded as Location Unassigned.</p>
          ) : (
            <>
              <div className="inventory-balance-column-headings" aria-hidden="true">
                <span>Box</span>
                <span>On Hand</span>
                <span>Condition</span>
                <span>Warehouse</span>
                <span>Zone</span>
                <span>Aisle</span>
                <span>Section</span>
              </div>
              {existingRows}
              {draftIds.map((id) => (
                <div className="inventory-draft-row" key={id}>
                  <div className="inventory-draft-row-heading">
                    <strong>New location</strong>
                    <button
                      className="inventory-draft-remove"
                      onClick={() => {
                        setDraftIds((current) => current.filter((item) => item !== id));
                        setDraftQuantities((current) => {
                          const next = { ...current };
                          delete next[id];
                          return next;
                        });
                        const expected = document.querySelector<HTMLInputElement>('input[name="expected_on_hand_quantity"]');
                        if (existingCount === 0 && draftIds.length === 1 && expected?.value === draftQuantities[id]) {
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
                    <label className="inventory-balance-field inventory-balance-field--box">
                      <span>Box</span>
                      <select
                        defaultValue={noBoxNeeded ? "" : boxes[0]?.id ?? "__create_default_box_1__"}
                        name={`new_product_packing_box_id_${id}`}
                      >
                        {noBoxNeeded ? <option value="">No specific box</option> : null}
                        {!noBoxNeeded && boxes.length === 0 ? (
                          <option value="__create_default_box_1__">Box 1</option>
                        ) : null}
                        {boxes.map((box) => (
                          <option key={box.id} value={box.id}>
                            Box {box.box_sequence}{box.box_label ? ` / ${box.box_label}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="inventory-balance-field inventory-balance-field--on-hand">
                      <span>On Hand</span>
                      <input
                        min={1}
                        name={`new_quantity_on_hand_${id}`}
                        onChange={(event) => {
                          const previous = draftQuantities[id] ?? "";
                          const next = event.target.value;
                          setDraftQuantities((current) => ({ ...current, [id]: next }));
                          const expected = document.querySelector<HTMLInputElement>('input[name="expected_on_hand_quantity"]');
                          if (existingCount === 0 && draftIds.length === 1 && expected && ["", "0", previous].includes(expected.value)) {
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
                    <InventoryLocationPicker draftId={String(id)} locations={locations} warehouses={warehouses} />
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend>Add Inventory Location</legend>
        <p className="fieldset-note">Enter stock whose location is known. Any positive difference between these location quantities and the physical total will be held at Location Unassigned.</p>
        <button
          className="secondary-action secondary-action--light"
          onClick={() => {
            nextId.current += 1;
            setDraftIds((current) => [...current, nextId.current]);
          }}
          type="button"
        >
          Add a location
        </button>
      </fieldset>
    </>
  );
}
