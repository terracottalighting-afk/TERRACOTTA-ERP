"use client";

import { Fragment, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { EmptyState, StatusBadge } from "@/components/ui";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import { isDemolishedZone } from "@/lib/inventory-quantity";
import type { WarehouseDashboardData } from "@/lib/warehouse-dashboard";

type Tab = "receiving" | "receiving_exceptions" | "putaway" | "inventory" | "quarantine" | "demolished";
type FormAction = (formData: FormData) => void | Promise<void>;

function PutawaySubmit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button className="primary-action" disabled={disabled || pending} type="submit">{pending ? "Posting..." : "Post Putaway"}</button>;
}

function PutawayForm({ balanceId, destinations, onSubmit, quantity }: { balanceId: string; destinations: WarehouseDashboardData["putawayLocations"]; onSubmit: FormAction; quantity: number }) {
  const [zoneId, setZoneId] = useState("");
  const [aisleId, setAisleId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const eligible = destinations.filter((location) => location.zoneId && location.aisleId);
  const zones = [...new Map(eligible.map((location) => [location.zoneId, { id: location.zoneId, label: location.zoneLabel }])).values()];
  const aisles = [...new Map(eligible.filter((location) => location.zoneId === zoneId).map((location) => [location.aisleId, { id: location.aisleId, label: location.aisleLabel }])).values()];
  const sections = eligible.filter((location) => location.aisleId === aisleId);

  return <form action={onSubmit} className="warehouse-putaway-form">
    <input name="balance_id" type="hidden" value={balanceId} />
    <div className="warehouse-putaway-location-fields">
      <label>Zone<select onChange={(event) => { setZoneId(event.target.value); setAisleId(""); setSectionId(""); }} required value={zoneId}><option value="">Select zone</option>{zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.label}</option>)}</select></label>
      <label>Aisle<select disabled={!zoneId} onChange={(event) => { setAisleId(event.target.value); setSectionId(""); }} required value={aisleId}><option value="">{zoneId ? "Select aisle" : "Select zone first"}</option>{aisles.map((aisle) => <option key={aisle.id} value={aisle.id}>{aisle.label}</option>)}</select></label>
      <label>Section<select disabled={!aisleId} name="to_location_id" onChange={(event) => setSectionId(event.target.value)} required value={sectionId}><option value="">{aisleId ? "Select section" : "Select aisle first"}</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.sectionLabel}</option>)}</select></label>
    </div>
    <label>Quantity<input defaultValue={quantity} max={quantity} min="0.001" name="quantity" required step="0.001" type="number" /></label>
    <label>Put Away By<input autoComplete="name" maxLength={120} name="performed_by_name" required /></label>
    <label>Notes<input name="notes" placeholder="Optional" /></label>
    <PutawaySubmit disabled={!sectionId} />
    {!eligible.length ? <p className="warehouse-receipt-warning">No suitable destination section is configured for this condition.</p> : null}
  </form>;
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SpecialStockTab({ kind, rows }: { kind: "quarantine" | "demolished"; rows: WarehouseDashboardData["quarantine"] }) {
  const [query, setQuery] = useState("");
  const keywords = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = rows.filter((row) => {
    const searchable = `${row.sku} ${row.productName} ${row.boxLabel} ${row.brandName ?? ""} ${row.warehouseName} ${row.locationLabel} ${row.condition}`.toLowerCase();
    return keywords.every((keyword) => searchable.includes(keyword));
  }).sort((a, b) => a.sku.localeCompare(b.sku) || a.locationLabel.localeCompare(b.locationLabel));
  const demolished = kind === "demolished";
  return <article className="data-section" role="tabpanel">
    <div className="section-title warehouse-inventory-heading"><h3>{demolished ? "Demolished Items" : "Items in Quarantine"}</h3><div className="warehouse-inventory-tools"><label className="sr-only" htmlFor={`warehouse-${kind}-search`}>Search {kind} items</label><input id={`warehouse-${kind}-search`} onChange={(event) => setQuery(event.target.value)} placeholder="Search SKU or product" type="search" value={query} /><span>{visible.length} balances</span></div></div>
    {visible.length ? <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Product</th><th>Box</th><th>Warehouse</th><th>Location</th><th>Condition</th><th>{demolished ? "Demolished Qty" : "Quantity"}</th></tr></thead><tbody>{visible.map((row) => <tr className={demolished ? "product-inventory-row--demolished" : "product-inventory-row--quarantine"} key={row.id}><td><a className="text-action" href={`/?module=products&product=${row.productId}&product_tab=${demolished ? "demolished" : "inventory"}`}>{row.sku}</a></td><td>{row.productName}</td><td>{row.boxLabel}</td><td>{row.warehouseName}</td><td>{demolished && !isDemolishedZone(row.zoneCode) ? row.locationLabel : row.shortLocationLabel}</td><td>{statusLabel(row.condition)}</td><td><strong>{numberFormatter.format(row.onHand)}</strong></td></tr>)}</tbody></table></div> : <EmptyState text={query.trim() ? "No items match this search." : demolished ? "No demolished items found." : "No items are in quarantine."} />}
  </article>;
}

export function WarehouseDashboard({ closeExceptionAction, dashboard, error, notice, putawayAction, selectedTab }: { closeExceptionAction: FormAction; dashboard: WarehouseDashboardData; error?: string; notice?: string; putawayAction: FormAction; selectedTab?: string }) {
  const [tab, setTab] = useState<Tab>(selectedTab === "putaway" || selectedTab === "inventory" || selectedTab === "receiving_exceptions" || selectedTab === "quarantine" || selectedTab === "demolished" ? selectedTab : "receiving");
  const [warehouseId, setWarehouseId] = useState("");
  const [search, setSearch] = useState("");
  const [inventoryWarehouseId, setInventoryWarehouseId] = useState("");
  const [inventoryAisleId, setInventoryAisleId] = useState("");
  const [inventorySectionId, setInventorySectionId] = useState("");
  const [inventoryBrandId, setInventoryBrandId] = useState("");
  const [inventoryCategoryId, setInventoryCategoryId] = useState("");
  const [activePutawayId, setActivePutawayId] = useState<string | null>(null);
  const activeWarehouses = dashboard.warehouses.filter((warehouse) => warehouse.isActive);
  const scopedWarehouseId = tab === "inventory" ? inventoryWarehouseId : warehouseId;
  const receiving = useMemo(() => dashboard.receiving.filter((row) => !scopedWarehouseId || row.warehouseId === scopedWarehouseId), [dashboard.receiving, scopedWarehouseId]);
  const inventory = useMemo(() => dashboard.inventory.filter((row) => !scopedWarehouseId || row.warehouseId === scopedWarehouseId), [dashboard.inventory, scopedWarehouseId]);
  const quarantine = dashboard.quarantine.filter((row) => !warehouseId || row.warehouseId === warehouseId);
  const demolished = dashboard.demolished.filter((row) => !warehouseId || row.warehouseId === warehouseId);
  const putaway = inventory.filter((row) => row.isReceivingLocation);
  const receipts = dashboard.receipts.filter((row) => !warehouseId || row.warehouseId === warehouseId);
  const exceptions = dashboard.exceptions.filter((row) => !warehouseId || row.warehouseId === warehouseId);
  const inventoryAisles = [...new Map(inventory.filter((row) => row.aisleId).map((row) => [row.aisleId, { id: row.aisleId!, label: `${row.warehouseCode} / ${row.aisleLabel}` }])).values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const inventorySections = [...new Map(inventory.filter((row) => row.aisleId === inventoryAisleId && row.sectionId).map((row) => [row.sectionId, { id: row.sectionId!, label: `${row.locationCode}${row.locationName ? ` · ${row.locationName}` : ""}` }])).values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const inventoryBrands = [...new Map(dashboard.inventory.filter((row) => row.brandId).map((row) => [row.brandId, { id: row.brandId!, name: row.brandName! }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const inventoryCategories = [...new Map(dashboard.inventory.filter((row) => row.categoryId).map((row) => [row.categoryId, { id: row.categoryId!, name: row.categoryName! }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const keywords = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visibleInventory = inventory.filter((row) => {
    if (inventoryAisleId && row.aisleId !== inventoryAisleId) return false;
    if (inventorySectionId && row.sectionId !== inventorySectionId) return false;
    if (inventoryBrandId && row.brandId !== inventoryBrandId) return false;
    if (inventoryCategoryId && row.categoryId !== inventoryCategoryId) return false;
    const searchable = `${row.sku} ${row.productName} ${row.warehouseCode} ${row.warehouseName} ${row.locationLabel} ${row.locationName ?? ""} ${row.brandName ?? ""} ${row.categoryName ?? ""}`.toLowerCase();
    return keywords.every((keyword) => searchable.includes(keyword));
  }).sort((a, b) => a.sku.localeCompare(b.sku) || a.locationLabel.localeCompare(b.locationLabel));
  const selectedInventoryFilters = [
    inventoryWarehouseId ? { label: "Warehouse", value: dashboard.warehouses.find((warehouse) => warehouse.id === inventoryWarehouseId)?.name ?? "Unknown warehouse" } : null,
    inventoryAisleId ? { label: "Aisle", value: inventoryAisles.find((aisle) => aisle.id === inventoryAisleId)?.label ?? "Unknown aisle" } : null,
    inventorySectionId ? { label: "Section", value: inventorySections.find((section) => section.id === inventorySectionId)?.label ?? "Unknown section" } : null,
    inventoryBrandId ? { label: "Brand", value: inventoryBrands.find((brand) => brand.id === inventoryBrandId)?.name ?? "Unknown brand" } : null,
    inventoryCategoryId ? { label: "Product Type", value: inventoryCategories.find((category) => category.id === inventoryCategoryId)?.name ?? "Unknown product type" } : null,
    search.trim() ? { label: "Keywords", value: search.trim() } : null,
  ].filter((filter): filter is { label: string; value: string } => filter !== null);
  const onHand = inventory.reduce((sum, row) => sum + row.onHand, 0);
  const available = inventory.reduce((sum, row) => sum + row.available, 0);

  return <section className="dashboard-panel warehouse-dashboard">
    <section className="account-header"><div><span className="eyebrow">Operations</span><h2>Warehouse Dashboard</h2><p>Receiving, putaway, and stock by warehouse location.</p></div></section>
    {notice === "receipt_posted" ? <div className="form-alert form-alert--success" role="status">Receipt posted. Inventory is now at the receiving location.</div> : null}
    {notice === "receiving_completed" ? <div className="form-alert form-alert--success" role="status">Receiving completed. The container delivery report and any exceptions are ready.</div> : null}
    {notice === "exception_closed" ? <div className="form-alert form-alert--success" role="status">Receiving exception closed.</div> : null}
    {notice === "putaway_posted" ? <div className="form-alert form-alert--success" role="status">Putaway posted. Stock is now at its destination location.</div> : null}
    {error ? <div className="form-alert" role="alert">{error}</div> : null}
    {tab !== "inventory" ? <div className="warehouse-filter"><label htmlFor="warehouse-filter">Warehouse</label><select id="warehouse-filter" onChange={(event) => setWarehouseId(event.target.value)} value={warehouseId}><option value="">All warehouses</option>{activeWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</option>)}</select></div> : null}
    <section className="metric-grid" aria-label="Warehouse overview">
      <article className="metric"><span>Awaiting Receipt</span><strong>{numberFormatter.format(receiving.length)}</strong></article>
      <article className="metric"><span>At Receiving Locations</span><strong>{numberFormatter.format(putaway.reduce((sum, row) => sum + row.onHand, 0))}</strong></article>
      <article className="metric"><span>On Hand</span><strong>{numberFormatter.format(onHand)}</strong></article>
      <article className="metric"><span>Available</span><strong>{numberFormatter.format(available)}</strong></article>
    </section>
    <div className="tab-strip warehouse-tabs" role="tablist" aria-label="Warehouse views">{(["receiving", "receiving_exceptions", "putaway", "inventory", "quarantine", "demolished"] as const).map((item) => <button aria-selected={tab === item} className={tab === item ? "active" : undefined} key={item} onClick={() => setTab(item)} role="tab" type="button">{item === "receiving_exceptions" ? "Receiving Exceptions" : item === "quarantine" ? "In Quarantine" : statusLabel(item)}</button>)}</div>
    {tab === "receiving" ? <div className="stacked-sections" role="tabpanel">
      <article className="data-section"><div className="section-title"><h3>Incoming Containers</h3><span>{receiving.length}</span></div>{receiving.length ? <div className="table-wrap"><table><thead><tr><th>Container</th><th>Destination</th><th>Arrival</th><th>Packed</th><th>Received</th><th>Remaining</th><th>Status</th><th>Action</th></tr></thead><tbody>{receiving.map((row) => <tr key={row.id}><td><a className="text-action" href={`/?module=container-detail&container=${row.id}`}>{row.number}</a></td><td>{row.warehouseName}</td><td>{dateLabel(row.arrivalDate ?? row.eta)}</td><td>{numberFormatter.format(row.packed)}</td><td>{numberFormatter.format(row.received)}</td><td><strong>{numberFormatter.format(row.remaining)}</strong></td><td><StatusBadge tone="good" value={statusLabel(row.status)} /></td><td><a className="small-action" href={`/?module=warehouse-receive&container=${row.id}`}>Receive</a></td></tr>)}</tbody></table></div> : <EmptyState text="No containers are awaiting receipt." />}</article>
      <article className="data-section"><div className="section-title"><h3>Receiving Records</h3>{dashboard.receivingRecordsReadable ? <span>{receipts.length}</span> : null}</div>{!dashboard.receivingRecordsReadable ? <EmptyState text="Receiving records are unavailable until database access is enabled." /> : receipts.length ? <div className="table-wrap"><table><thead><tr><th>Receipt</th><th>Source</th><th>Warehouse</th><th>Received Date</th><th>Status</th></tr></thead><tbody>{receipts.map((row) => <tr key={row.id}><td>{row.number}</td><td>{row.sourceType === "container" ? <a className="text-action" href={`/?module=container-detail&container=${row.sourceId}`}>{row.sourceNumber}</a> : row.sourceNumber}</td><td>{row.warehouseName}</td><td>{dateLabel(row.date)}</td><td><StatusBadge tone={row.status === "posted" ? "good" : "neutral"} value={statusLabel(row.status)} /></td></tr>)}</tbody></table></div> : <EmptyState text="No receiving records have been entered." />}</article>
    </div> : null}
    {tab === "receiving_exceptions" ? <article className="data-section" role="tabpanel"><div className="section-title"><h3>Receiving Exceptions</h3><span>{exceptions.length}</span></div>{exceptions.length ? <div className="table-wrap"><table><thead><tr><th>Container</th><th>Vendor</th><th>SKU</th><th>Expected</th><th>Delivered</th><th>Difference</th><th>Delivery Date</th><th>Status</th><th>Resolution</th></tr></thead><tbody>{exceptions.map((row) => <tr key={row.id}><td><a className="text-action" href={`/?module=container-detail&container=${row.containerId}&container_tab=delivery_report`}>{row.containerNumber}</a></td><td>{row.vendorName}</td><td>{row.sku}</td><td>{numberFormatter.format(row.expected)}</td><td>{numberFormatter.format(row.delivered)}</td><td>{numberFormatter.format(row.delivered - row.expected)}</td><td>{dateLabel(row.deliveryDate)}</td><td><StatusBadge tone={row.status === "open" ? "warn" : "good"} value={statusLabel(row.status)} /></td><td>{row.status === "open" ? <form action={closeExceptionAction} className="warehouse-exception-close"><input name="exception_id" type="hidden" value={row.id} /><input aria-label={`Resolution note for ${row.sku}`} maxLength={1000} name="resolution_note" placeholder="Resolution note" required /><input aria-label={`Closed by for ${row.sku}`} maxLength={120} name="closed_by_name" placeholder="Closed by" required /><button className="small-action" type="submit">Close</button></form> : <span>{row.resolutionNote ?? "Closed"}{row.closedBy ? ` · ${row.closedBy}` : ""}</span>}</td></tr>)}</tbody></table></div> : <EmptyState text="No receiving exceptions have been recorded." />}</article> : null}
    {tab === "putaway" ? <article className="data-section" role="tabpanel"><div className="section-title"><h3>Stock at Receiving Locations</h3><span>{putaway.length}</span></div>{putaway.length ? <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Product</th><th>Box</th><th>Warehouse</th><th>Receiving Location</th><th>Condition</th><th>Quantity</th><th>Action</th></tr></thead><tbody>{putaway.sort((a, b) => a.sku.localeCompare(b.sku) || a.boxLabel.localeCompare(b.boxLabel)).map((row) => {
      const destinations = dashboard.putawayLocations.filter((location) => location.warehouseId === row.warehouseId && (row.condition === "regular" ? location.pickable : row.condition === "hold" ? location.hold : row.condition === "damaged" ? location.damaged : false));
      return <Fragment key={row.id}><tr><td><a className="text-action" href={`/?module=products&product=${row.productId}`}>{row.sku}</a></td><td>{row.productName}</td><td>{row.boxLabel}</td><td>{row.warehouseName}</td><td>{row.locationCode}</td><td>{statusLabel(row.condition)}</td><td><strong>{numberFormatter.format(row.onHand)}</strong></td><td><button className="small-action" onClick={() => setActivePutawayId(activePutawayId === row.id ? null : row.id)} type="button">{activePutawayId === row.id ? "Close" : "Put Away"}</button></td></tr>{activePutawayId === row.id ? <tr className="warehouse-putaway-row"><td colSpan={8}><PutawayForm balanceId={row.id} destinations={destinations} onSubmit={putawayAction} quantity={row.onHand} /></td></tr> : null}</Fragment>;
    })}</tbody></table></div> : <EmptyState text="No stock is waiting at receiving locations." />}</article> : null}
    {tab === "inventory" ? <article className="data-section" role="tabpanel">
      <div className="section-title warehouse-inventory-heading"><h3>Inventory by Location</h3><div className="warehouse-inventory-tools"><label className="sr-only" htmlFor="warehouse-search">Search inventory</label><input id="warehouse-search" onChange={(event) => setSearch(event.target.value)} placeholder="Search inventory" type="search" value={search} /><span>{visibleInventory.length} balances</span></div></div>
      <details className="warehouse-advanced-search"><summary>Advanced Search</summary><div className="warehouse-advanced-fields">
        <label>Warehouse<select onChange={(event) => { setInventoryWarehouseId(event.target.value); setInventoryAisleId(""); setInventorySectionId(""); }} value={inventoryWarehouseId}><option value="">All warehouses</option>{activeWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</option>)}</select></label>
        <label>Aisle<select onChange={(event) => { setInventoryAisleId(event.target.value); setInventorySectionId(""); }} value={inventoryAisleId}><option value="">All aisles</option>{inventoryAisles.map((aisle) => <option key={aisle.id} value={aisle.id}>{aisle.label}</option>)}</select></label>
        <label>Section<select disabled={!inventoryAisleId} onChange={(event) => setInventorySectionId(event.target.value)} value={inventorySectionId}><option value="">{inventoryAisleId ? "All sections" : "Select an aisle first"}</option>{inventorySections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}</select></label>
        <label>Brand<select onChange={(event) => setInventoryBrandId(event.target.value)} value={inventoryBrandId}><option value="">All brands</option>{inventoryBrands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
        <label>Product Type<select onChange={(event) => setInventoryCategoryId(event.target.value)} value={inventoryCategoryId}><option value="">All product types</option>{inventoryCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <button className="small-action" onClick={() => { setInventoryWarehouseId(""); setInventoryAisleId(""); setInventorySectionId(""); setInventoryBrandId(""); setInventoryCategoryId(""); setSearch(""); }} type="button">Clear Filters</button>
      </div></details>
      {selectedInventoryFilters.length ? <div className="warehouse-inventory-selection" aria-label="Selected inventory filters">{selectedInventoryFilters.map((filter) => <div key={filter.label}><span>{filter.label}:</span> <strong>{filter.value}</strong></div>)}</div> : null}
      {visibleInventory.length ? <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Product</th>{!inventoryBrandId ? <th>Brand</th> : null}{!inventoryWarehouseId ? <th>Warehouse</th> : null}{!inventorySectionId ? <th>{inventoryAisleId ? "Section" : "Location"}</th> : null}<th>Condition</th><th>On Hand</th><th>Allocated</th><th>Available</th></tr></thead><tbody>{visibleInventory.map((row) => <tr key={row.id}><td><a className="text-action" href={`/?module=products&product=${row.productId}`}>{row.sku}</a></td><td>{row.productName}</td>{!inventoryBrandId ? <td>{row.brandName ?? "Not assigned"}</td> : null}{!inventoryWarehouseId ? <td>{row.warehouseName}</td> : null}{!inventorySectionId ? <td>{inventoryAisleId ? `${row.locationCode}${row.locationName ? ` · ${row.locationName}` : ""}` : row.locationLabel}</td> : null}<td>{statusLabel(row.condition)}</td><td>{numberFormatter.format(row.onHand)}</td><td>{numberFormatter.format(row.allocated)}</td><td><strong>{numberFormatter.format(row.available)}</strong></td></tr>)}</tbody></table></div> : <EmptyState text={selectedInventoryFilters.length ? "No inventory matches these filters." : "No on-hand inventory was found."} />}
    </article> : null}
    {tab === "quarantine" ? <SpecialStockTab kind="quarantine" rows={quarantine} /> : null}
    {tab === "demolished" ? <SpecialStockTab kind="demolished" rows={demolished} /> : null}
  </section>;
}
