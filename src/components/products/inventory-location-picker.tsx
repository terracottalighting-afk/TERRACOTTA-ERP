"use client";

import { useState } from "react";

type Warehouse = { id: string; name: string };
type Location = {
  id: string;
  name: string;
  is_pickable: boolean;
  warehouse_id: string;
  warehouse_name: string;
  zone_id: string | null;
  zone_code: string | null;
  aisle_id: string | null;
  aisle_code: string | null;
};

const unassigned = "__unassigned__";

export function InventoryLocationPicker({
  balanceId,
  draftId,
  initialLocationId = "",
  initialWarehouseId = "",
  initialWarehouseName,
  locations,
  unassignedOnly = false,
  warehouses,
}: {
  balanceId?: string;
  draftId?: string;
  initialLocationId?: string;
  initialWarehouseId?: string;
  initialWarehouseName?: string;
  locations: Location[];
  unassignedOnly?: boolean;
  warehouses: Warehouse[];
}) {
  const initialLocation = locations.find((location) => location.id === initialLocationId);
  const [warehouseId, setWarehouseId] = useState(initialWarehouseId);
  const [zoneId, setZoneId] = useState(initialLocation ? initialLocation.zone_id ?? unassigned : "");
  const [aisleId, setAisleId] = useState(initialLocation ? initialLocation.aisle_id ?? unassigned : "");
  const [locationId, setLocationId] = useState(initialLocationId);
  const isRequired = Boolean(balanceId || draftId);
  const warehouseFieldName = balanceId ? `warehouse_id_${balanceId}` : draftId ? `new_warehouse_id_${draftId}` : "new_warehouse_id";
  const locationFieldName = balanceId ? `location_id_${balanceId}` : draftId ? `new_location_id_${draftId}` : "new_location_id";

  if (unassignedOnly) {
    const allowed = warehouses.filter((warehouse) => locations.some((location) => location.warehouse_id === warehouse.id));
    return (
      <>
        <label className="inventory-location-field--warehouse">
          <span>Warehouse</span>
          <select aria-label="Warehouse" name={warehouseFieldName} onChange={(event) => setWarehouseId(event.target.value)} required value={warehouseId}>
            <option value="">Select warehouse</option>
            {allowed.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </select>
        </label>
        <input name={locationFieldName} type="hidden" value={locations.find((location) => location.warehouse_id === warehouseId)?.id ?? ""} />
        <span className="inventory-unassigned-badge">Location Unassigned</span>
      </>
    );
  }

  const availableZones = [...new Map(
    locations.filter((location) => location.warehouse_id === warehouseId)
      .map((location) => [location.zone_id ?? unassigned, { id: location.zone_id ?? unassigned, name: location.zone_code ?? "Not assigned" }]),
  ).values()];
  const availableAisles = [...new Map(
    locations.filter((location) => location.warehouse_id === warehouseId && (location.zone_id ?? unassigned) === zoneId)
      .map((location) => [location.aisle_id ?? unassigned, { id: location.aisle_id ?? unassigned, name: location.aisle_code ?? "Not assigned" }]),
  ).values()];
  const availableSections = locations.filter((location) =>
    location.warehouse_id === warehouseId &&
    (location.zone_id ?? unassigned) === zoneId &&
    (location.aisle_id ?? unassigned) === aisleId,
  );
  const currentWarehouse = initialWarehouseId && !warehouses.some((warehouse) => warehouse.id === initialWarehouseId)
    ? { id: initialWarehouseId, name: initialWarehouseName ?? "Current warehouse" }
    : null;

  const controls = [
    <select aria-label="Warehouse" key="warehouse" name={warehouseFieldName} onChange={(event) => { setWarehouseId(event.target.value); setZoneId(""); setAisleId(""); setLocationId(""); }} required={isRequired} title={warehouses.find((warehouse) => warehouse.id === warehouseId)?.name ?? currentWarehouse?.name ?? ""} value={warehouseId}>
      <option value="">Select warehouse</option>
      {currentWarehouse ? <option value={currentWarehouse.id}>{currentWarehouse.name} (inactive)</option> : null}
      {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
    </select>,
    <select aria-label="Zone" disabled={!warehouseId} key="zone" onChange={(event) => { setZoneId(event.target.value); setAisleId(""); setLocationId(""); }} required={isRequired} title={availableZones.find((zone) => zone.id === zoneId)?.name ?? ""} value={zoneId}>
      <option value="">Select zone</option>
      {availableZones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
    </select>,
    <select aria-label="Aisle" disabled={!zoneId} key="aisle" onChange={(event) => { setAisleId(event.target.value); setLocationId(""); }} required={isRequired} title={availableAisles.find((aisle) => aisle.id === aisleId)?.name ?? ""} value={aisleId}>
      <option value="">Select aisle</option>
      {availableAisles.map((aisle) => <option key={aisle.id} value={aisle.id}>{aisle.name}</option>)}
    </select>,
    <select aria-label="Section" disabled={!aisleId} key="section" name={locationFieldName} onChange={(event) => setLocationId(event.target.value)} required={isRequired || Boolean(aisleId)} title={availableSections.find((section) => section.id === locationId)?.name ?? ""} value={locationId}>
      <option value="">{aisleId ? "Select section" : "Unspecified Pick Location"}</option>
      {availableSections.map((section) => <option key={section.id} value={section.id}>{section.name}{section.is_pickable ? "" : " (Not pickable)"}</option>)}
    </select>,
  ];

  return <>{["Warehouse", "Zone", "Aisle", "Section"].map((label, index) => <label className={`inventory-location-field--${label.toLowerCase()}`} key={label}><span>{label}</span>{controls[index]}</label>)}</>;
}
