"use client";

import { useEffect, useRef, useState } from "react";
import { label, numberFormatter } from "@/lib/formatters";
import { addInventoryUnassignedStock, BOX_ASSIGNMENT_NEEDED, DEFAULT_INVENTORY_BOX_TOKEN, inventoryLocationCondition, inventoryUnassignedAdditions, inventoryUnassignedConfirmation, UNSPECIFIED_PICK_LOCATION_CODE, type InventorySaveRow } from "@/lib/inventory-location-reconciliation";
import { completeSkuOnHand, inventoryLocationSavePlan, isDemolishedBalance, isDemolishedZone, isQuarantineZone, physicalSkuOnHand } from "@/lib/inventory-quantity";
import { inventorySetsByWarehouse } from "@/lib/inventory-incomplete-sets";
import { mergeNewInventoryLocationRows } from "@/lib/inventory-location-merge";

type ExistingBalance = { id: string; boxId: string | null; locationId: string; condition: string; zoneCode: string | null; onHand: number; currentAllocated: number; warehouseName: string; binName: string };
type Location = { id: string; warehouseId: string; warehouseName: string; binName: string; code: string; zoneCode: string | null; isPickable: boolean; warehouseActive: boolean };
type Box = { id: string; box_sequence: number; box_label: string | null; is_required_for_sale: boolean };
type CountedBalance = {
  boxId: string | null;
  warehouseId: string;
  warehouseName: string;
  warehouseInactive: boolean;
  onHand: number;
  usableForSets: boolean;
  bin: string;
  condition: string;
};
type CountedWarehouse = ReturnType<typeof inventorySetsByWarehouse<CountedBalance>>[number];
type Preview = {
  balanceChanges: { before: ExistingBalance | undefined; after: InventorySaveRow }[];
  physical: number | null;
  listed: number | null;
  listedBoxes: number | null;
  physicalBoxes: number | null;
  otherBoxes: number;
  alreadyUnassigned: number | null;
  sellable: number | null;
  available: number | null;
  additions: ReturnType<typeof inventoryUnassignedAdditions> | null;
  countedWarehouses: CountedWarehouse[];
  boxAssignmentNeeded: boolean;
  error: string | null;
};

export function InventoryReconciliationGuard({
  boxes, existingBalances, holdUnassigned, locations, noBoxNeeded, reviewPartChanges, warehouseReservations,
}: {
  boxes: Box[];
  existingBalances: ExistingBalance[];
  holdUnassigned: boolean;
  locations: Location[];
  noBoxNeeded: boolean;
  reviewPartChanges: boolean;
  warehouseReservations: { warehouseId: string; reserved: number }[] | null;
}) {
  const anchor = useRef<HTMLFieldSetElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const requiredBoxes = boxes.filter((box) => box.is_required_for_sale);
  const showBoxCounts = !noBoxNeeded && requiredBoxes.length > 0;
  const countBoxes = showBoxCounts && requiredBoxes.length > 1;

  useEffect(() => {
    const element = anchor.current?.form;
    if (!element) return;
    const form = element;
    const locationById = new Map(locations.map((location) => [location.id, location]));
    const balanceById = new Map(existingBalances.map((balance) => [balance.id, balance]));
    const fallback = locations.filter((location) => location.code === UNSPECIFIED_PICK_LOCATION_CODE && location.isPickable)
      .sort((a, b) => a.warehouseId.localeCompare(b.warehouseId) || a.id.localeCompare(b.id))[0];
    const requiredBoxIds = boxes.filter((box) => box.is_required_for_sale).map((box) => box.id);
    const planningBoxIds = !noBoxNeeded && !boxes.length ? [DEFAULT_INVENTORY_BOX_TOKEN] : requiredBoxIds;
    const isUnassigned = (id: string) => locationById.get(id)?.code === UNSPECIFIED_PICK_LOCATION_CODE;
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
    const value = (name: string) => field(name)?.value ?? "";
    const quantity = (name: string) => {
      const raw = value(name);
      const parsed = Number(raw);
      return raw && Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
    };
    const isPickable = (id: string) => {
      const location = locationById.get(id);
      return Boolean(location?.isPickable && location.warehouseActive
        && !isDemolishedZone(location.zoneCode) && !isQuarantineZone(location.zoneCode));
    };
    const quantityRows = (rows: InventorySaveRow[]) => rows.filter((row) => !row.is_deleted).map((row) => ({
      product_packing_box_id: row.box_id, quantity_on_hand: row.on_hand, inventory_condition: row.condition,
      zone_code: locationById.get(row.location_id)?.zoneCode, location_is_pickable: isPickable(row.location_id),
    }));
    const partBalanceChanges = (rows: InventorySaveRow[]) => reviewPartChanges
      ? mergeNewInventoryLocationRows(rows).flatMap<Preview["balanceChanges"][number]>((after) => {
          const before = after.id ? balanceById.get(after.id) : undefined;
          if (!before) return after.on_hand > 0 ? [{ before, after }] : [];
          if (before.onHand <= 0 || isDemolishedBalance({ inventory_condition: before.condition, zone_code: before.zoneCode })) return [];
          return before.locationId !== after.location_id || before.onHand !== after.on_hand || before.condition !== after.condition
            ? [{ before, after }] : [];
        })
      : [];

    function calculate(): Preview {
      const physical = quantity("expected_on_hand_quantity");
      const result: Preview = { physical, balanceChanges: [], listed: null, listedBoxes: null, physicalBoxes: null, otherBoxes: 0, alreadyUnassigned: null, sellable: null, available: null, additions: null, countedWarehouses: [], boxAssignmentNeeded: false, error: null };
      const rows: InventorySaveRow[] = [];
      let incompleteDraft = false;
      try {
        for (const balance of existingBalances) {
          const historical = isDemolishedBalance({ inventory_condition: balance.condition, zone_code: balance.zoneCode });
          const editable = !historical && balance.onHand > 0;
          const onHand = editable ? quantity(`quantity_on_hand_${balance.id}`) : balance.onHand;
          if (onHand === null) throw new Error("Enter a whole on-hand quantity of zero or higher for each existing balance.");
          const locationId = editable ? value(`location_id_${balance.id}`) : balance.locationId;
          const location = locationById.get(locationId);
          if (editable && !location) throw new Error("Choose an active section for each existing balance.");
          const condition = editable ? inventoryLocationCondition(value(`inventory_condition_${balance.id}`), location?.code, location?.zoneCode, holdUnassigned) : historical ? "demolished_trash" : balance.condition;
          if (balance.currentAllocated > 0 && (onHand < balance.currentAllocated || locationId !== balance.locationId || condition !== balance.condition)) {
            throw new Error("This balance contains legacy holds that must stay at their recorded location and condition until reconciled.");
          }
          const proposed: InventorySaveRow = {
            id: balance.id, box_id: balance.boxId, location_id: locationId,
            condition,
            on_hand: onHand, allocated: 0, current_allocated: balance.currentAllocated, is_deleted: !historical && onHand === 0,
          };
          rows.push(proposed);
        }
        for (const input of form.querySelectorAll<HTMLInputElement>('input[name="new_balance_ids"]')) {
          const id = input.value;
          const location = locationById.get(value(`new_location_id_${id}`));
          const onHand = quantity(`new_quantity_on_hand_${id}`);
          const boxId = value(`new_product_packing_box_id_${id}`) || null;
          if (!location || !onHand || (countBoxes && !boxId)) {
            incompleteDraft = true;
            continue;
          }
          rows.push({
            id: null, box_id: boxId, location_id: location.id,
            condition: inventoryLocationCondition(value(`new_inventory_condition_${id}`), location.code, location.zoneCode, holdUnassigned),
            on_hand: onHand, allocated: 0, current_allocated: 0, is_deleted: false,
          });
        }
        result.balanceChanges = partBalanceChanges(rows);
        const entered = quantityRows(rows);
        const listed = quantityRows(rows.filter((row) => locationById.get(row.location_id)?.code !== UNSPECIFIED_PICK_LOCATION_CODE));
        result.listed = physicalSkuOnHand(listed, planningBoxIds, noBoxNeeded);
        result.listedBoxes = listed.filter((row) => row.product_packing_box_id && !isDemolishedBalance(row))
          .reduce((sum, row) => sum + row.quantity_on_hand, 0);
        if (showBoxCounts) {
          const countedRows = rows.flatMap((row): CountedBalance[] => {
            const location = locationById.get(row.location_id);
            if (!location || row.is_deleted || isDemolishedBalance({ inventory_condition: row.condition, zone_code: location.zoneCode })) return [];
            return [{ boxId: row.box_id, warehouseId: location.warehouseId, warehouseName: location.warehouseName,
              warehouseInactive: !location.warehouseActive, onHand: row.on_hand, usableForSets: true,
              bin: isUnassigned(location.id) ? "Location Unassigned" : location.binName, condition: row.condition }];
          });
          const requirements = requiredBoxIds.map((id) => ({ id, label: id, quantityPerSet: 1 }));
          result.countedWarehouses = inventorySetsByWarehouse(countedRows, requirements);
          result.physical = result.countedWarehouses.reduce((sum, warehouse) => sum + warehouse.completeSets, 0);
          result.physicalBoxes = countedRows.reduce((sum, row) => sum + row.onHand, 0);
          result.otherBoxes = result.countedWarehouses.reduce((sum, warehouse) =>
            sum + warehouse.otherBalances.reduce((subtotal, row) => subtotal + row.onHand, 0), 0);
        }
        result.alreadyUnassigned = rows.filter((row) => !row.is_deleted && row.condition !== "demolished_trash" && locationById.get(row.location_id)?.code === UNSPECIFIED_PICK_LOCATION_CODE)
          .reduce((sum, row) => sum + row.on_hand, 0);
        if (incompleteDraft) throw new Error("Complete or remove each new location row before saving. An empty row adds no stock.");
        if (!noBoxNeeded && !planningBoxIds.length && (physical ?? 0) > 0) {
          result.boxAssignmentNeeded = true;
          throw new Error(`${BOX_ASSIGNMENT_NEEDED}. Define a required packing box before entering physical inventory for this SKU.`);
        }
        const { unassignedNeeds: needs } = inventoryLocationSavePlan(entered, planningBoxIds, noBoxNeeded, physical);
        const enteredRowCount = rows.length;
        if (needs.length) {
          result.boxAssignmentNeeded = needs.some((need) => need.boxId === DEFAULT_INVENTORY_BOX_TOKEN);
          if (!fallback) throw new Error("No active, pickable Location Unassigned is configured. Assign the remaining stock to a listed location.");
          addInventoryUnassignedStock(rows, needs, fallback.id, holdUnassigned);
          result.balanceChanges = partBalanceChanges(rows);
        }
        const toAddition = (row: InventorySaveRow) => ({ locationId: row.location_id, boxId: row.box_id, condition: row.condition, quantity: row.on_hand });
        result.additions = inventoryUnassignedAdditions(
          existingBalances.map((row) => ({
            locationId: row.locationId, boxId: row.boxId, quantity: row.onHand,
            condition: inventoryLocationCondition(row.condition, locationById.get(row.locationId)?.code, row.zoneCode, holdUnassigned),
          })),
          rows.filter((row) => !row.is_deleted).map(toAddition),
          isUnassigned,
          rows.slice(enteredRowCount).map(toAddition),
        );
        if (!noBoxNeeded && result.additions.some((addition) => !boxes.some((box) => box.id === addition.boxId))) {
          result.boxAssignmentNeeded = true;
          throw new Error(`${BOX_ASSIGNMENT_NEEDED}. Assign a saved packing box before adding this stock to Location Unassigned.`);
        }
        if (warehouseReservations === null) throw new Error("Warehouse reservations could not be verified. Refresh before saving.");
        const reservedByWarehouse = new Map(warehouseReservations.map((row) => [row.warehouseId, row.reserved]));
        const eligible = rows.filter((row) => !row.is_deleted && row.condition === "regular" && isPickable(row.location_id));
        const warehouses = new Set([...reservedByWarehouse.keys(), ...eligible.map((row) => locationById.get(row.location_id)!.warehouseId)]);
        let sellable = 0;
        let available = 0;
        for (const warehouseId of warehouses) {
          const stock = eligible.filter((row) => locationById.get(row.location_id)?.warehouseId === warehouseId);
          const capacity = Math.floor(completeSkuOnHand(stock.map((row) => ({
            product_packing_box_id: row.box_id, quantity_on_hand: Math.max(0, row.on_hand - row.current_allocated),
          })), planningBoxIds, noBoxNeeded));
          const reserved = reservedByWarehouse.get(warehouseId) ?? 0;
          if (capacity < reserved) throw new Error(`This change would leave existing orders without enough reserved ${noBoxNeeded ? "units" : "complete sets"} in their fulfillment warehouse.`);
          sellable += capacity;
          available += capacity - reserved;
        }
        result.sellable = sellable;
        result.available = available;
      } catch (problem) {
        result.error = problem instanceof Error ? problem.message : "Unable to reconcile inventory.";
      }
      return result;
    }

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setPreview(calculate()));
    };
    const onSubmit = (event: SubmitEvent) => {
      const result = calculate();
      if (!result.error && result.additions?.length &&
        new FormData(form).get("confirmed_inventory_unassigned") !== inventoryUnassignedConfirmation(result.additions, holdUnassigned)) {
        result.error = "Confirm the listed additions to Location Unassigned before saving.";
      }
      if (!result.error) return;
      event.preventDefault();
      setPreview(result);
      anchor.current?.focus();
    };
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", onSubmit, true);
    const list = form.querySelector(".inventory-balance-list");
    const observer = new MutationObserver(update);
    if (list) observer.observe(list, { childList: true, subtree: true });
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      form.removeEventListener("input", update);
      form.removeEventListener("change", update);
      form.removeEventListener("submit", onSubmit, true);
    };
  }, [boxes, countBoxes, existingBalances, holdUnassigned, locations, noBoxNeeded, reviewPartChanges, showBoxCounts, warehouseReservations]);

  const format = (value: number | null | undefined) => value == null ? "—" : numberFormatter.format(value);
  const stockCount = (value: number) => `${format(value)} ${noBoxNeeded ? (value === 1 ? "unit" : "units") : (value === 1 ? "box" : "boxes")}`;
  const added = preview?.additions?.reduce((sum, addition) => sum + addition.quantity, 0);
  const existingUnassigned = preview?.alreadyUnassigned ?? 0;
  const boxName = (id: string | null) => {
    const box = boxes.find((item) => item.id === id);
    return box ? `Box ${box.box_sequence}${box.box_label ? ` · ${box.box_label}` : ""}` : BOX_ASSIGNMENT_NEEDED;
  };
  const confirmation = preview?.additions?.length && !preview.boxAssignmentNeeded
    ? inventoryUnassignedConfirmation(preview.additions, holdUnassigned) : null;
  const reservations = format(warehouseReservations?.reduce((sum, row) => sum + row.reserved, 0));
  const countedTables = preview?.countedWarehouses.length ? preview.countedWarehouses.map((warehouse) => ({
    key: warehouse.warehouseId, title: warehouse.warehouseName, boxes: warehouse.requiredBoxes,
  })) : [{
    key: "empty", title: "Required box counts",
    boxes: requiredBoxes.map((box) => ({ id: box.id, total: 0, locations: [] as CountedBalance[] })),
  }];

  return (
    <fieldset className="inventory-reconciliation" ref={anchor} tabIndex={-1}>
      <legend>Reconciliation before saving</legend>
      <p className="fieldset-note">{showBoxCounts ? "A complete set needs every required box type in the same warehouse." : noBoxNeeded ? "Quantities are in units." : "Totals are in complete SKU sets. Additional unassigned stock is shown in individual boxes."}</p>
      {reviewPartChanges ? <input type="hidden" name="part_inventory_snapshot" value={JSON.stringify(existingBalances.filter((row) => row.onHand > 0).map((row) => ({
        id: row.id, boxId: row.boxId, locationId: row.locationId, condition: row.condition, onHand: row.onHand, allocated: row.currentAllocated,
      })))} /> : null}
      <div aria-live="polite">
        {reviewPartChanges && preview?.balanceChanges.length ? (
          <section className="inventory-unassigned-plan" aria-label="Part inventory changes">
            <h3>Part inventory changes</h3>
            {preview.balanceChanges.map(({ before, after }) => {
              const location = locations.find((item) => item.id === after.location_id);
              const locationChanged = Boolean(before && after.location_id !== before.locationId);
              const moved = before && (locationChanged || after.condition !== before.condition) ? Math.min(before.onHand, after.on_hand) : 0;
              const adjustment = after.on_hand - (before?.onHand ?? 0);
              return <div key={before?.id ?? JSON.stringify([after.location_id, after.box_id, after.condition])}>
                <dl className="form-grid">
                  <div><dt><strong>Saved balance</strong></dt><dd>{before ? `${before.warehouseName} · ${before.binName} · ${stockCount(before.onHand)} · ${label(before.condition)}` : "No saved balance"}</dd></div>
                  <div><dt><strong>Proposed balance</strong></dt><dd>{after.is_deleted ? `Remove balance · ${stockCount(0)}` : `${location?.warehouseName} · ${location?.code === UNSPECIFIED_PICK_LOCATION_CODE ? "Location Unassigned" : location?.binName} · ${stockCount(after.on_hand)} · ${label(after.condition)}`}</dd></div>
                </dl>
                {moved > 0 ? <p className="fieldset-note">{locationChanged ? "Relocation" : "Condition change"} · {stockCount(moved)}</p> : null}
                {adjustment !== 0 ? <p className="fieldset-note">Quantity adjustment · {adjustment > 0 ? "+" : "−"}{stockCount(Math.abs(adjustment))}</p> : null}
              </div>;
            })}
          </section>
        ) : null}
        {showBoxCounts ? (
          <>
            {countedTables.map((table) => {
              const highestCount = Math.max(...table.boxes.map((box) => box.total));
              return (
                <table className="inventory-counted-boxes" key={table.key}>
                  <caption>{table.title}</caption>
                  <thead><tr><th scope="col">Required box</th><th scope="col">Counted</th><th scope="col">Condition</th><th scope="col">Bin</th></tr></thead>
                  {table.boxes.map((box) => {
                    const balances = box.locations.length ? box.locations : [null];
                    return (
                      <tbody key={box.id}>
                        {balances.map((balance, index) => (
                          <tr key={index}>
                            {index === 0 ? (
                              <th rowSpan={balances.length} scope="rowgroup">
                                {boxName(box.id)}
                                {balances.length > 1 ? <small>{stockCount(box.total)} total</small> : null}
                                {box.total < highestCount ? <small><strong>{stockCount(highestCount - box.total)} short</strong></small> : null}
                              </th>
                            ) : null}
                            <td className="inventory-counted-quantity">{format(balance?.onHand ?? 0)}</td>
                            <td>{balance ? label(balance.condition) : "—"}</td>
                            <td>{balance?.bin ?? "No boxes counted"}</td>
                          </tr>
                        ))}
                      </tbody>
                    );
                  })}
                </table>
              );
            })}
            <dl className="inventory-total-summary inventory-total-summary--counted">
              <div><dt>Physical boxes counted</dt><dd>{format(preview?.physicalBoxes)}</dd></div>
              <div><dt>Complete SKU sets counted</dt><dd>{format(preview?.physical)}</dd></div>
              <div><dt>Reserved complete sets</dt><dd>{reservations}</dd></div>
              <div><dt>Available complete sets after save</dt><dd>{format(preview?.available)}</dd></div>
            </dl>
            {preview && preview.otherBoxes > 0 ? <p className="fieldset-note">{stockCount(preview.otherBoxes)} outside the required box types are included in the physical count.</p> : null}
          </>
        ) : (
        <dl className="inventory-total-summary">
          <div><dt>{noBoxNeeded ? "Proposed physical units" : "Proposed physical total"}</dt><dd>{format(preview?.physical)}</dd></div>
          <div>
            <dt>{noBoxNeeded ? "Units at listed locations" : "Assigned to listed locations"}</dt>
            <dd>{format(preview?.listed)}
              {!noBoxNeeded && preview?.listedBoxes != null ? <small>{format(preview.listedBoxes)} {preview.listedBoxes === 1 ? "box" : "boxes"}</small> : null}
            </dd>
          </div>
          <div><dt>Additional Location Unassigned</dt><dd>{preview?.boxAssignmentNeeded ? BOX_ASSIGNMENT_NEEDED : added == null ? "—" : stockCount(added)}</dd></div>
          <div><dt>{noBoxNeeded ? "Eligible units before reservations" : "Eligible before reservations"}</dt><dd>{format(preview?.sellable)}</dd></div>
          <div><dt>{noBoxNeeded ? "Units reserved for unshipped orders" : "Reserved for unshipped orders"}</dt><dd>{reservations}</dd></div>
          <div><dt>{noBoxNeeded ? "Units available to sell after save" : "Available to sell after save"}</dt><dd>{format(preview?.available)}</dd></div>
        </dl>
        )}
        {!showBoxCounts && existingUnassigned > 0 ? <p className="fieldset-note">Already in Location Unassigned among the entered balances: {stockCount(existingUnassigned)}.</p> : null}
        {preview?.additions?.length ? (
          <div className="table-wrap inventory-unassigned-plan">
            <table>
              <caption>Stock to add to Location Unassigned</caption>
              <thead><tr><th scope="col">Warehouse</th><th scope="col">{noBoxNeeded ? "Units" : "Quantity"}</th>{!noBoxNeeded ? <th scope="col">Box type</th> : null}<th scope="col">Condition</th></tr></thead>
              <tbody>{preview.additions.map((addition) => {
                const label = noBoxNeeded ? null : boxName(addition.boxId);
                return <tr key={JSON.stringify([addition.locationId, addition.boxId, addition.condition])}>
                  <td>{locations.find((location) => location.id === addition.locationId)?.warehouseName}</td>
                  <td>{label === BOX_ASSIGNMENT_NEEDED ? "Undetermined" : stockCount(addition.quantity)}</td>
                  {!noBoxNeeded ? <td>{label}</td> : null}
                  <td>{addition.condition === "hold" ? "On hold" : addition.condition.replaceAll("_", " ")}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        ) : null}
        {(!showBoxCounts || existingUnassigned > 0 || Boolean(added)) ? (
          <p className="fieldset-note">{countBoxes ? "Only explicitly counted boxes can be added to Location Unassigned. " : "Any additions shown for Location Unassigned need confirmation before saving. "}This temporary location does not complete putaway. Under current Admin Product Settings, the stock is <strong>{holdUnassigned ? "on hold and unavailable for allocation" : "regular stock at a pickable location"}</strong>.</p>
        ) : null}
        {confirmation ? <label className="inventory-unassigned-confirmation" key={confirmation}>
          <input type="checkbox" name="confirmed_inventory_unassigned" value={confirmation} required />
          Confirm the listed additions to Location Unassigned
        </label> : null}
        {preview?.error ? <p className="form-alert">{preview.error}</p> : null}
      </div>
    </fieldset>
  );
}
