"use client";

import { useState } from "react";
import type { HangingRod } from "@/lib/product-hanging-rods";
import { normalizeInchLength } from "@/lib/product-hanging-length";

type RodRow = { id: number; length: string; quantity: string; diameter: string };

export function ProductHangingFields({ initialMountingType, initialDownrodIncluded, chainLength, legacyRodLength, rods, minHeight, maxHeight }: {
  initialMountingType: string | null;
  initialDownrodIncluded: boolean | null;
  chainLength: string | null;
  legacyRodLength: string | null;
  rods: HangingRod[];
  minHeight: number | null;
  maxHeight: number | null;
}) {
  const [mountingType, setMountingType] = useState(
    ["Semi-Flush Mounted", "Flush Mounted"].includes(initialMountingType ?? "")
      ? "Ceiling Mounted / Hardwired" : initialMountingType ?? "",
  );
  const [downrodIncluded, setDownrodIncluded] = useState(
    initialDownrodIncluded === true ? "yes" : initialDownrodIncluded === false ? "no" : "",
  );
  const [rodRows, setRodRows] = useState<RodRow[]>(
    rods.length ? rods.map((rod, index) => ({ id: index + 1, length: String(rod.length_in), quantity: String(rod.quantity), diameter: rod.diameter_in == null ? "" : String(rod.diameter_in) }))
      : [{ id: 1, length: "", quantity: "", diameter: "" }],
  );
  const [nextId, setNextId] = useState(Math.max(rods.length, 1) + 1);

  return <>
    <label>Suspension Type
      <select name="hanging_mounting_type" value={mountingType} onChange={(event) => {
        setMountingType(event.target.value);
      }}>
        <option value="">Not set</option>
        <option value="Ceiling Mounted / Hardwired">Ceiling Mounted / Hardwired</option>
        <option value="Wall Mounted / Hardwired">Wall Mounted / Hardwired</option>
        <option value="Chain Hung">Chain Hung</option>
        <option value="Rod Hung">Rod Hung</option>
        <option value="Cable Hung">Cable Hung</option>
        <option value="Others">Others</option>
      </select>
    </label>
    <label>Downrod Included
      <select name="hanging_downrod_included" value={downrodIncluded} onChange={(event) => setDownrodIncluded(event.target.value)}>
        <option value="">Not set</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    </label>
    {mountingType === "Chain Hung" ? <label>Chain Length
      <span className="spec-fixed-unit-field">
        <input defaultValue={normalizeInchLength(chainLength) ?? chainLength ?? ""} inputMode="decimal" name="hanging_chain_length" />
        <span className="spec-unit-suffix">in</span>
      </span>
    </label> : null}
    {["Chain Hung", "Rod Hung", "Cable Hung"].includes(mountingType) ? <>
      <label>Min Height
        <span className="spec-fixed-unit-field">
          <input defaultValue={minHeight ?? ""} min="0" name="hanging_min_height_in" step="0.01" type="number" />
          <span className="spec-unit-suffix">in</span>
        </span>
      </label>
      <label>Max Height
        <span className="spec-fixed-unit-field">
          <input defaultValue={maxHeight ?? ""} min="0" name="hanging_max_height_in" step="0.01" type="number" />
          <span className="spec-unit-suffix">in</span>
        </span>
      </label>
    </> : null}
    {mountingType === "Rod Hung" ? <div className="full-width-field">
      {legacyRodLength && rods.length === 0 ? <p className="fieldset-note">Previously recorded: {legacyRodLength}</p> : null}
      {rodRows.map((rod, index) => <div className="hanging-rod-row" key={rod.id}>
        <input name="hanging_rod_row_id" type="hidden" value={rod.id} />
        <strong className="hanging-rod-label">Rod {index + 1}</strong>
        <label>Rod Length
          <span className="spec-fixed-unit-field">
            <input min="0.01" name={`hanging_rod_length_${rod.id}`} onChange={(event) => setRodRows((rows) => rows.map((row) => row.id === rod.id ? { ...row, length: event.target.value } : row))} step="0.01" type="number" value={rod.length} />
            <span className="spec-unit-suffix">in</span>
          </span>
        </label>
        <label>Rod Diameter
          <span className="spec-fixed-unit-field">
            <input min="0.01" name={`hanging_rod_diameter_${rod.id}`} onChange={(event) => setRodRows((rows) => rows.map((row) => row.id === rod.id ? { ...row, diameter: event.target.value } : row))} step="0.01" type="number" value={rod.diameter} />
            <span className="spec-unit-suffix">in</span>
          </span>
        </label>
        <label>Number of Rods
          <input min="1" name={`hanging_rod_quantity_${rod.id}`} onChange={(event) => setRodRows((rows) => rows.map((row) => row.id === rod.id ? { ...row, quantity: event.target.value } : row))} step="1" type="number" value={rod.quantity} />
        </label>
        {rodRows.length > 1 ? <button className="text-action hanging-rod-remove" onClick={() => setRodRows((rows) => rows.filter((row) => row.id !== rod.id))} type="button">Remove</button> : null}
      </div>)}
      <button className="text-action" onClick={() => { setRodRows((rows) => [...rows, { id: nextId, length: "", quantity: "", diameter: "" }]); setNextId((id) => id + 1); }} type="button">Add another rod</button>
    </div> : null}
  </>;
}
