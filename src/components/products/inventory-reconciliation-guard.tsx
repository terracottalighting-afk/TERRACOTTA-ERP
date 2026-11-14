"use client";

import { useEffect, useRef, useState } from "react";
import { isDemolishedZone, physicalSkuOnHand, sellableSkuOnHand, unassignedStockNeeded } from "@/lib/inventory-quantity";

type ExistingBalance = { id: string; boxId: string | null };
type Location = { id: string; zoneCode: string | null; isPickable: boolean };

export function InventoryReconciliationGuard({
  existingBalances,
  holdUnassigned,
  locations,
  noBoxNeeded,
  requiredBoxIds,
}: {
  existingBalances: ExistingBalance[];
  holdUnassigned: boolean;
  locations: Location[];
  noBoxNeeded: boolean;
  requiredBoxIds: string[];
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const [locationTotal, setLocationTotal] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ physical: number; sellable: number; available: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [allocationError, setAllocationError] = useState<string | null>(null);
  const [nonPickableUnits, setNonPickableUnits] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    const locationById = new Map(locations.map((location) => [location.id, location]));
    const value = (name: string) => String((form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null)?.value ?? "");
    const enteredRows = () => {
      const rows = existingBalances.map((balance) => ({
        product_packing_box_id: balance.boxId,
        quantity_on_hand: Number(value(`quantity_on_hand_${balance.id}`)) || 0,
        inventory_condition: value(`inventory_condition_${balance.id}`),
        location_id: value(`location_id_${balance.id}`),
        zone_code: locationById.get(value(`location_id_${balance.id}`))?.zoneCode ?? null,
        location_is_pickable: locationById.get(value(`location_id_${balance.id}`))?.isPickable ?? false,
      }));
      for (const id of Array.from(form.querySelectorAll<HTMLInputElement>('input[name="new_balance_ids"]')).map((input) => input.value)) {
        rows.push({
          product_packing_box_id: value(`new_product_packing_box_id_${id}`) || null,
          quantity_on_hand: Number(value(`new_quantity_on_hand_${id}`)) || 0,
          inventory_condition: value(`new_inventory_condition_${id}`),
          location_id: value(`new_location_id_${id}`),
          zone_code: locationById.get(value(`new_location_id_${id}`))?.zoneCode ?? null,
          location_is_pickable: locationById.get(value(`new_location_id_${id}`))?.isPickable ?? false,
        });
      }
      return rows;
    };
    const calculatePreview = () => {
      const rows = enteredRows();
      const total = physicalSkuOnHand(rows, requiredBoxIds, noBoxNeeded);
      const expected = Number(value("expected_on_hand_quantity"));
      const allocated = Number(value("allocated_quantity"));
      let needed: ReturnType<typeof unassignedStockNeeded> = [];
      if (Number.isSafeInteger(expected) && expected >= total) {
        try {
          needed = unassignedStockNeeded(rows, requiredBoxIds, noBoxNeeded, expected);
        } catch {
          needed = [];
        }
      }
      const sellableRows = rows.map((row) => ({ ...row }));
      const excludedUnits = rows
        .filter((row) => row.inventory_condition === "regular" && locationById.has(row.location_id) && !row.location_is_pickable && !isDemolishedZone(row.zone_code))
        .reduce((sum, row) => sum + row.quantity_on_hand, 0);
      if (!holdUnassigned) {
        for (const item of needed) {
          sellableRows.push({
            product_packing_box_id: item.boxId,
            quantity_on_hand: item.quantity,
            inventory_condition: "regular",
            location_id: "",
            zone_code: null,
            location_is_pickable: true,
          });
        }
      }
      const sellable = sellableSkuOnHand(
        sellableRows.filter((row) => !isDemolishedZone(row.zone_code)),
        requiredBoxIds,
        noBoxNeeded,
      );
      return { allocated, excludedUnits, expected, needed, sellable, total };
    };
    const update = () => {
      const { allocated, excludedUnits, expected, needed, sellable, total } = calculatePreview();
      setLocationTotal(total);
      setNonPickableUnits(excludedUnits);
      setPreview(Number.isSafeInteger(expected) && expected >= 0 && Number.isSafeInteger(allocated) && allocated >= 0
        ? { physical: expected, sellable, available: Math.max(0, sellable - allocated) }
        : null);
      setAllocationError(Number.isSafeInteger(allocated) && allocated > sellable
        ? `${allocated} complete SKU ${allocated === 1 ? "set is" : "sets are"} allocated, but only ${sellable} ${sellable === 1 ? "set is" : "sets are"} sellable. ${holdUnassigned ? "Stock at Location Unassigned is on hold and cannot be allocated." : "Only regular stock at pickable locations can be allocated."} Assign stock to a sellable location or reduce the allocation before saving.`
        : null);
      if (Number.isSafeInteger(expected) && expected > total) {
        try {
          const units = needed.reduce((sum, row) => sum + row.quantity, 0);
          setWarning(`${expected - total} additional complete SKU ${expected - total === 1 ? "set" : "sets"} will be saved with Location Unassigned (${units} ${units === 1 ? "unit" : "units"}). This stock will be ${holdUnassigned ? "on hold" : "regular inventory available for sales and allocations"} until its location is assigned.`);
        } catch {
          setWarning(null);
        }
      } else {
        setWarning(null);
      }
      setError(null);
    };
    const onSubmit = (event: SubmitEvent) => {
      const { allocated, expected, sellable, total } = calculatePreview();
      if (Number.isSafeInteger(expected) && expected < total) {
        event.preventDefault();
        setLocationTotal(total);
        setError(`Location quantities total ${total} complete SKU ${total === 1 ? "set" : "sets"}, but Expected Physical is ${expected}. Reduce the location quantities or increase the expected total, then save again. Your entries remain here.`);
        anchor.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      } else if (Number.isSafeInteger(allocated) && allocated > sellable) {
        event.preventDefault();
        setError(`Inventory was not saved. ${allocated} complete SKU ${allocated === 1 ? "set is" : "sets are"} allocated, but only ${sellable} ${sellable === 1 ? "set is" : "sets are"} sellable. Reduce the allocation or assign stock to a sellable location. Your entries remain here.`);
        anchor.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      } else if (Number.isSafeInteger(expected)) {
        try {
          unassignedStockNeeded(enteredRows(), requiredBoxIds, noBoxNeeded, expected);
        } catch (problem) {
          event.preventDefault();
          setError(problem instanceof Error ? problem.message : "Unable to reconcile physical inventory.");
          anchor.current?.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }
    };
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", onSubmit, true);
    const list = form.querySelector(".inventory-balance-list");
    const observer = new MutationObserver(update);
    if (list) observer.observe(list, { childList: true, subtree: true });
    update();
    return () => {
      observer.disconnect();
      form.removeEventListener("input", update);
      form.removeEventListener("change", update);
      form.removeEventListener("submit", onSubmit, true);
    };
  }, [existingBalances, holdUnassigned, locations, noBoxNeeded, requiredBoxIds]);

  return (
    <div className="inventory-reconciliation" ref={anchor}>
      <dl className="inventory-total-summary" aria-live="polite">
        <div><dt>{noBoxNeeded ? "Current Physical Total" : "Current Physical Complete SKU Sets"}</dt><dd>{preview?.physical ?? "—"}</dd></div>
        <div><dt>Sellable On Hand</dt><dd>{preview?.sellable ?? "—"}</dd></div>
        <div><dt>Current Available</dt><dd>{preview?.available ?? "—"}</dd></div>
      </dl>
      {locationTotal !== null ? (
        <p className="fieldset-note">Location total from entries: <strong>{locationTotal} complete SKU {locationTotal === 1 ? "set" : "sets"}</strong></p>
      ) : null}
      {nonPickableUnits > 0 ? <div className="inventory-unassigned-warning" role="status"><strong>{nonPickableUnits} {nonPickableUnits === 1 ? "unit is" : "units are"} in a section marked Not pickable.</strong> These units count toward the physical total but are excluded from Sellable On Hand and Current Available. Choose a pickable section if this stock should be available for sales and allocations.</div> : null}
      {warning ? <div className="inventory-unassigned-warning" role="status">{warning}</div> : null}
      {allocationError ? <div className="form-alert" role="alert">{allocationError}</div> : null}
      {error ? <div className="form-alert" role="alert">{error}</div> : null}
    </div>
  );
}
