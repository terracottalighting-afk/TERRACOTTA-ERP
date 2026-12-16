"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { useFormStatus } from "react-dom";
import { useSearchParams } from "next/navigation";
import { FinancialListPagination } from "@/components/financial/financial-list-pagination";
import { EmptyState, StatusBadge } from "@/components/ui";
import { RowsPerPage } from "@/components/ui/rows-per-page";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import { isDemolishedZone, isQuarantineZone } from "@/lib/inventory-quantity";
import { inventorySetsByWarehouse, type RequiredInventoryBox } from "@/lib/inventory-incomplete-sets";
import { listPageRange } from "@/lib/list-pagination";
import { partDetailHref, productDetailHref, productEditHref } from "@/lib/product-navigation";
import type { WarehouseDashboardData } from "@/lib/warehouse-dashboard";
import { readWarehouseInventoryState, warehouseInventoryReturnState, warehouseListFilters, warehouseListStateKeys, warehouseProductsReturnState, WAREHOUSE_BOX_COUNT_OPTIONS, WAREHOUSE_LIST_STATE_KEYS } from "@/lib/warehouse-inventory-navigation";
import { WarehouseIncompleteSetDetails, type WarehouseSetDetails } from "./warehouse-incomplete-set-details";

type Tab = "receiving" | "receiving_exceptions" | "putaway" | "inventory" | "parts_inventory" | "incomplete_sets" | "quarantine" | "demolished" | "parts_quarantine" | "parts_demolished";
type FormAction = (formData: FormData) => void | Promise<void>;

const warehouseViewChanged = "warehouse-view-changed";
const warehouseProductScrollKey = "erp-warehouse-products-scroll";
const mainTabs = [
  { id: "receiving", label: "Receiving" },
  { id: "putaway", label: "Putaway" },
  { id: "inventory", label: "Products" },
  { id: "parts_inventory", label: "Parts" },
] as const;
const receivingViews = [
  { id: "receiving", label: "Incoming Containers" },
  { id: "receiving_exceptions", label: "Receiving Exceptions" },
] as const;
const productViews = [
  { id: "inventory", label: "Products On Hand" },
  { id: "incomplete_sets", label: "Incomplete Sets" },
  { id: "quarantine", label: "In Quarantine" },
  { id: "demolished", label: "Demolished" },
] as const;
const partViews = [
  { id: "parts_inventory", label: "Part On Hand" },
  { id: "parts_quarantine", label: "In Quarantine" },
  { id: "parts_demolished", label: "Demolished" },
] as const;

function mainTabFor(tab: Tab) {
  if (tab === "receiving" || tab === "receiving_exceptions") return "receiving";
  if (tab === "parts_inventory" || tab === "parts_quarantine" || tab === "parts_demolished") return "parts_inventory";
  return tab === "putaway" ? "putaway" : "inventory";
}

function WarehouseTabs({ active, onSelect }: {
  active: ReturnType<typeof mainTabFor>;
  onSelect: (tab: ReturnType<typeof mainTabFor>) => void;
}) {
  return <div aria-label="Warehouse views" className="tab-strip warehouse-tabs" role="tablist">
    {mainTabs.map((item, index) => (
      <button
        aria-controls="warehouse-panel-main"
        aria-selected={active === item.id}
        id={`warehouse-tab-main-${item.id}`}
        key={item.id}
        onClick={() => onSelect(item.id)}
        onKeyDown={(event) => {
          let nextIndex: number;
          switch (event.key) {
            case "ArrowLeft": nextIndex = (index + mainTabs.length - 1) % mainTabs.length; break;
            case "ArrowRight": nextIndex = (index + 1) % mainTabs.length; break;
            case "Home": nextIndex = 0; break;
            case "End": nextIndex = mainTabs.length - 1; break;
            default: return;
          }
          event.preventDefault();
          const nextTab = mainTabs[nextIndex].id;
          onSelect(nextTab);
          document.getElementById(`warehouse-tab-main-${nextTab}`)?.focus();
        }}
        role="tab"
        tabIndex={active === item.id ? 0 : -1}
        type="button"
      >
        {item.label}
      </button>
    ))}
  </div>;
}

function WarehouseViewButtons({ label, views, active, counts, onSelect }: {
  label: string;
  views: readonly { id: Tab; label: string }[];
  active: Tab;
  counts?: Partial<Record<Tab, number>>;
  onSelect: (view: Tab) => void;
}) {
  return <div aria-label={label} className="warehouse-stock-views" role="group">
    {views.map((view) => {
      const count = counts?.[view.id];
      return <button aria-pressed={view.id === active} className="warehouse-stock-view" key={view.id} onClick={() => onSelect(view.id)} type="button">
        {view.label}
        {count !== undefined ? <span>{numberFormatter.format(count)}<span className="sr-only"> {count === 1 ? "stock balance" : "stock balances"}</span></span> : null}
      </button>;
    })}
  </div>;
}

function subscribeToWarehouseView(onChange: () => void) {
  window.addEventListener(warehouseViewChanged, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(warehouseViewChanged, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function currentWarehouseQuery() {
  return window.location.search.slice(1);
}

function PutawaySubmit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button className="primary-action" disabled={disabled || pending} type="submit">{pending ? "Posting..." : "Post Putaway"}</button>;
}

function PutawayForm({ balanceId, destinations, onSubmit, quantity }: { balanceId: string; destinations: WarehouseDashboardData["putawayLocations"]; onSubmit: FormAction; quantity: number }) {
  const [requestId]=useState(()=>crypto.randomUUID());
  const [zoneId, setZoneId] = useState("");
  const [aisleId, setAisleId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const eligible = destinations.filter((location) => location.zoneId && location.aisleId);
  const zones = [...new Map(eligible.map((location) => [location.zoneId, { id: location.zoneId, label: location.zoneLabel }])).values()];
  const aisles = [...new Map(eligible.filter((location) => location.zoneId === zoneId).map((location) => [location.aisleId, { id: location.aisleId, label: location.aisleLabel }])).values()];
  const sections = eligible.filter((location) => location.aisleId === aisleId);

  return <form action={onSubmit} className="warehouse-putaway-form">
    <input name="balance_id" type="hidden" value={balanceId} />
    <input name="request_id" type="hidden" value={requestId} suppressHydrationWarning/>
    <input name="expected_quantity" type="hidden" value={quantity}/>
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

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${numberFormatter.format(count)} ${count === 1 ? singular : plural}`;
}

function warehouseNameLabel(name: string, inactive: boolean) {
  return inactive ? `${name} (inactive)` : name;
}

type StockBalance = WarehouseDashboardData["inventory"][number];

function requiredBoxesPerUnit(packing?: { noBoxNeeded: boolean; requiredBoxes: RequiredInventoryBox[] }) {
  if (packing?.noBoxNeeded) return 0;
  if (!packing?.requiredBoxes.length) return null;
  return packing.requiredBoxes.reduce((total, box) => total + box.quantityPerSet, 0);
}

function countStockLocations(rows: StockBalance[]) {
  return new Set(rows.flatMap((row) => row.sectionId ? [row.sectionId] : [])).size;
}

function completeSetsForStock(balances: StockBalance[], requiredBoxes: RequiredInventoryBox[]) {
  return inventorySetsByWarehouse(balances.map((row) => ({
    ...row, usableForSets: row.isRegularPickableStock && !isQuarantineZone(row.zoneCode),
  })), requiredBoxes);
}

function stockGroupsByProduct(rows: StockBalance[]) {
  const groups = new Map<string, StockBalance[]>();
  for (const row of rows) {
    const group = groups.get(row.productId);
    if (group) group.push(row);
    else groups.set(row.productId, [row]);
  }
  return groups;
}

type BoxAssignment = { href: string; quantity: number };

function BoxAssignmentLink({ href, quantity }: BoxAssignment) {
  return <a className="table-link warehouse-box-assignment-link" href={href}>
    {numberFormatter.format(quantity)} {quantity === 1 ? "unit needs" : "units need"} box assignment
  </a>;
}

function StockLocationBalances({ balances, boxTypeLabel, showWarehouse, warehouses, boxAssignment, usesWarehouseReservations }: {
  balances: StockBalance[];
  boxTypeLabel: (row: StockBalance) => string;
  showWarehouse: boolean;
  warehouses: WarehouseSetDetails[];
  boxAssignment?: BoxAssignment;
  usesWarehouseReservations: boolean;
}) {
  const sku = balances[0].sku;
  return (
    <div aria-label={`Location balances for ${sku}`} className="table-wrap warehouse-location-balances" role="region" tabIndex={0}>
      {warehouses.length ? (
        <p className="warehouse-location-set-totals"><strong>Complete-set capacity</strong> · {warehouses.map((warehouse) => `${warehouseNameLabel(warehouse.warehouseName, warehouse.warehouseInactive)}: ${countLabel(warehouse.completeSets, "set")}`).join(" · ")}</p>
      ) : null}
      {boxAssignment ? <p className="warehouse-location-set-totals"><BoxAssignmentLink {...boxAssignment} /></p> : null}
      <table className="warehouse-inventory-table">
        <caption className="sr-only">Stock balances for {sku}</caption>
        <thead><tr>
          <th scope="col">Box Type</th>
          <th scope="col">Location</th>
          <th className="warehouse-inventory-quantity" scope="col">On Hand</th>
          <th className="warehouse-inventory-quantity" scope="col">{usesWarehouseReservations ? "Legacy hold" : "Allocated"}</th>
          <th className="warehouse-inventory-quantity" scope="col">{usesWarehouseReservations ? "Pickable after legacy hold" : "Recorded Available"}</th>
          {showWarehouse ? <th scope="col">Warehouse</th> : null}
          <th scope="col">Condition</th>
        </tr></thead>
        <tbody>{balances.map((row) => (
          <tr key={row.id}>
            <td>{boxTypeLabel(row)}</td>
            <td>
              <details className="warehouse-inventory-location-details">
                <summary>{row.locationLabel}</summary>
                <div>{[warehouseNameLabel(row.warehouseName, row.warehouseInactive), row.locationName].filter(Boolean).join(" · ")}</div>
              </details>
            </td>
            <td className="warehouse-inventory-quantity">{numberFormatter.format(row.onHand)}</td>
            <td className="warehouse-inventory-quantity">{numberFormatter.format(row.allocated)}</td>
            <td className="warehouse-inventory-quantity"><strong>{numberFormatter.format(row.available)}</strong></td>
            {showWarehouse ? <td>{warehouseNameLabel(row.warehouseName, row.warehouseInactive)}</td> : null}
            <td>{statusLabel(row.condition)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function searchSpecialStock(rows: StockBalance[], query: string) {
  const keywords = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    const searchable = `${row.sku} ${row.productName} ${row.boxLabel} ${row.brandName ?? ""} ${row.warehouseName} ${row.locationLabel} ${row.condition}`.toLowerCase();
    return keywords.every((keyword) => searchable.includes(keyword));
  }).sort((a, b) => a.sku.localeCompare(b.sku) || a.locationLabel.localeCompare(b.locationLabel));
}

function StockSkuHeading({ descending, onSort, part = false }: { descending: boolean; onSort: () => void; part?: boolean }) {
  return <th aria-sort={descending ? "descending" : "ascending"} className="warehouse-inventory-sku" scope="col">
    <button aria-label={descending ? "Sort SKU ascending" : "Sort SKU descending"} className="small-action" onClick={onSort} type="button">
      {part ? "Part SKU" : "SKU"} <span aria-hidden="true">{descending ? "↓" : "↑"}</span>
    </button>
  </th>;
}

function StockSkuCell({ sku, href, balanceCount, detailLabel, expanded, detailsId, onToggle }: {
  sku: string; href: string; balanceCount?: number; detailLabel: string; expanded: boolean; detailsId: string; onToggle: () => void;
}) {
  return <td>
    <div className="warehouse-location-group-sku">
      <button aria-controls={expanded ? detailsId : undefined} aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} ${detailLabel} for ${sku}`} className="row-expand-button" onClick={onToggle} type="button">
        <span aria-hidden="true">{expanded ? "−" : "+"}</span>
      </button>
      <div>
        <a className="table-link" href={href}>{sku}</a>
        {balanceCount !== undefined ? <small className="warehouse-sku-quantity-detail">{countLabel(balanceCount, "balance")}</small> : null}
      </div>
    </div>
  </td>;
}

function StockLocationsCell({ balances, showWarehouse }: { balances: StockBalance[]; showWarehouse: boolean }) {
  const locations = [...new Map(balances.filter((row) => row.sectionId).map((row) => [row.sectionId, row])).values()];
  return <td>{locations.length === 1 ? <>
    {locations[0].locationLabel}
    {showWarehouse ? <small className="warehouse-sku-quantity-detail">{warehouseNameLabel(locations[0].warehouseName, locations[0].warehouseInactive)}</small> : null}
  </> : locations.length ? countLabel(locations.length, "location") : "Location unknown"}</td>;
}

function PartOnHandTable({ groups, dashboard, descending, onSort, expandedLocations, onToggle, showWarehouse, warehouseReturn }: {
  groups: StockBalance[][];
  dashboard: Pick<WarehouseDashboardData, "partParents" | "inventoryPackaging">;
  descending: boolean;
  onSort: () => void;
  expandedLocations: ReadonlySet<string>;
  onToggle: (partId: string) => void;
  showWarehouse: boolean;
  warehouseReturn?: string;
}) {
  return <div aria-label="Part stock grouped by SKU" className="table-wrap warehouse-stock-table-wrap" role="region" tabIndex={0}>
    <table className="warehouse-inventory-table warehouse-stock-overview-table">
      <thead><tr>
        <StockSkuHeading descending={descending} onSort={onSort} part />
        <th scope="col">Part Name</th>
        <th scope="col">Part Type</th>
        <th className="warehouse-inventory-quantity" scope="col">Linked Parents</th>
        <th scope="col">Packaging</th>
        <th className="warehouse-stock-count" scope="col">Physical On Hand</th>
        <th scope="col">Locations</th>
      </tr></thead>
      <tbody>{groups.map((balances) => {
        const { productId, sku, productName, partTypeName } = balances[0];
        const parents = dashboard.partParents[productId] ?? [];
        const packing = dashboard.inventoryPackaging[productId];
        const expanded = expandedLocations.has(productId);
        const detailsId = `warehouse-parts_inventory-details-${productId}`;
        return <Fragment key={productId}>
          <tr className="warehouse-location-group">
            <StockSkuCell sku={sku} href={partDetailHref(productId, "inventory", warehouseReturn)} detailLabel="linked parent products" expanded={expanded} detailsId={detailsId} onToggle={() => onToggle(productId)} />
            <td>{productName}</td>
            <td>{partTypeName ?? "Not set"}</td>
            <td className="warehouse-inventory-quantity">{numberFormatter.format(parents.length)}</td>
            <td>{packing?.noBoxNeeded ? "Unboxed" : packing?.requiredBoxes.length || balances.some((row) => row.boxId) ? "Boxed" : packing ? "Box required" : "Not set"}</td>
            <td className="warehouse-stock-count"><strong>{countLabel(balances.reduce((sum, row) => sum + row.onHand, 0), "stock unit")}</strong></td>
            <StockLocationsCell balances={balances} showWarehouse={showWarehouse} />
          </tr>
          {expanded ? <tr className="warehouse-location-group-details" id={detailsId}>
            <td colSpan={7}>
              {parents.length ? <div className="table-wrap">
                <table>
                  <caption className="sr-only">Linked parent products for {sku}</caption>
                  <thead><tr><th scope="col">Parent SKU</th><th scope="col">Parent Product</th></tr></thead>
                  <tbody>{parents.map((parent) => <tr key={parent.id}>
                    <td><a className="table-link" href={productDetailHref(parent.id, undefined, "parts", warehouseReturn)}>{parent.sku}</a></td>
                    <td>{parent.name}</td>
                  </tr>)}</tbody>
                </table>
              </div> : <EmptyState text="No parent products are linked to this part." />}
            </td>
          </tr> : null}
        </Fragment>;
      })}</tbody>
    </table>
  </div>;
}

function SpecialStockList({ demolished, rows, searching, warehouseReturn }: { demolished: boolean; rows: StockBalance[]; searching: boolean; warehouseReturn?: string }) {
  if (!rows.length) {
    return <EmptyState text={searching ? "No items match this search." : demolished ? "No demolished stock in this warehouse scope." : "No items are in quarantine."} />;
  }

  return <div className="table-wrap">
    <table>
      <thead><tr>
        <th scope="col">SKU</th>
        <th scope="col">Product</th>
        <th scope="col">Box</th>
        <th scope="col">Warehouse</th>
        <th scope="col">Location</th>
        <th scope="col">Condition</th>
        <th scope="col">{demolished ? "Demolished Qty" : "Quantity"}</th>
      </tr></thead>
      <tbody>{rows.map((row) => {
        const href = row.isPart && !demolished
          ? partDetailHref(row.productId, "inventory", warehouseReturn)
          : productDetailHref(row.productId, undefined, demolished ? "demolished" : "inventory", warehouseReturn);
        return <tr className={demolished ? "product-inventory-row--demolished" : "product-inventory-row--quarantine"} key={row.id}>
          <td><a className="table-link" href={href}>{row.sku}</a></td>
          <td>{row.productName}</td>
          <td>{row.boxLabel}</td>
          <td>{warehouseNameLabel(row.warehouseName, row.warehouseInactive)}</td>
          <td>{demolished && !isDemolishedZone(row.zoneCode) ? row.locationLabel : row.shortLocationLabel}</td>
          <td>{statusLabel(row.condition)}</td>
          <td><strong>{numberFormatter.format(row.onHand)}</strong></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function useWarehouseRows<T extends { warehouseId: string }>(rows: T[], warehouseId: string) {
  return useMemo(() => rows.filter((row) => !warehouseId || row.warehouseId === warehouseId), [rows, warehouseId]);
}

export function WarehouseDashboard({ closeExceptionAction, dashboard, error, notice, putawayAction }: { closeExceptionAction: FormAction; dashboard: WarehouseDashboardData; error?: string; notice?: string; putawayAction: FormAction }) {
  const routerQuery = useSearchParams().toString();
  // Update controlled filters synchronously while Next.js reconciles the history entry.
  const query = useSyncExternalStore(subscribeToWarehouseView, currentWarehouseQuery, () => routerQuery);
  const params = new URLSearchParams(query);
  const selectedTab = params.get("warehouse_tab");
  const tab = selectedTab === "sku_inventory" ? "inventory"
    : [...mainTabs, ...receivingViews, ...productViews, ...partViews].find((view) => view.id === selectedTab)?.id ?? "receiving";
  const partsView = tab === "parts_inventory";
  const incompleteView = tab === "incomplete_sets";
  const mainTab = mainTabFor(tab);
  const partsSection = mainTab === "parts_inventory";
  const stockViews = partsSection ? partViews : productViews;
  const demolishedView = tab === "demolished" || tab === "parts_demolished";
  const specialStock = demolishedView || tab === "quarantine" || tab === "parts_quarantine";
  const {
    warehouseId, search, aisleId: inventoryAisleId, sectionId: inventorySectionId,
    brandId: inventoryBrandId, categoryId: inventoryCategoryId, subcategoryId: inventorySubcategoryId,
    boxCount, page, pageSize, descending,
  } = readWarehouseInventoryState(params);
  const selectedBoxCount = incompleteView && boxCount === "1" ? "all" : boxCount ?? (incompleteView ? "all" : "1");
  const rememberedViews = useRef(new Map<string, URLSearchParams>());
  const advancedSearch = useRef<HTMLDetailsElement>(null);
  const activePanel = useRef<HTMLDivElement>(null);
  const [activePutawayId, setActivePutawayId] = useState<string | null>(null);
  const [expandedLocations, setExpandedLocations] = useState<Set<string>>(() => new Set());

  function toggleLocations(productId: string) {
    setExpandedLocations((current) => {
      const expanded = new Set(current);
      if (expanded.has(productId)) expanded.delete(productId);
      else expanded.add(productId);
      return expanded;
    });
  }

  function updateView(updates: Record<string, string>, resetPage = true) {
    const url = new URL(window.location.href);
    url.searchParams.delete("warehouse_restore_scroll");
    if (resetPage) url.searchParams.delete("inventory_page");
    for (const [key, value] of Object.entries(updates)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event(warehouseViewChanged));
  }
  function setTab(nextTab: Tab, fromSummary = false) {
    if (nextTab === tab && !fromSummary) return;
    const currentKey = `${warehouseId}/${tab}`;
    const targetKey = `${warehouseId}/${nextTab}`;
    const current = new URLSearchParams(window.location.search);
    rememberedViews.current.set(currentKey, current);
    const previous = rememberedViews.current.get(targetKey);
    const updates: Record<string, string> = Object.fromEntries(WAREHOUSE_LIST_STATE_KEYS.map((key) => [key, ""]));
    for (const key of warehouseListStateKeys(nextTab)) {
      updates[key] = previous?.get(key) ?? (key === "inventory_page_size" ? current.get(key) ?? "" : "");
    }
    if (fromSummary) {
      for (const key of warehouseListFilters(nextTab)) updates[key] = "";
      if (nextTab === "inventory") updates.inventory_boxes = "all";
      updates.inventory_page = "";
    }
    updateView({ ...updates, warehouse_tab: nextTab }, false);
  }

  function clearFilters() {
    const updates = Object.fromEntries(warehouseListFilters(tab).map((key) => [key, key === "inventory_boxes" ? "all" : ""]));
    updateView(updates);
    document.getElementById(specialStock ? "warehouse-special-search" : "warehouse-search")?.focus();
  }
  const activeWarehouses = dashboard.warehouses.filter((warehouse) => warehouse.isActive);
  const inactiveWarehouses = dashboard.warehouses.filter((warehouse) => !warehouse.isActive);
  const inactiveWarehouseIds = new Set(inactiveWarehouses.map((warehouse) => warehouse.id));
  const selectedWarehouse = dashboard.warehouses.find((warehouse) => warehouse.id === warehouseId);
  const summaryScope = selectedWarehouse
    ? warehouseNameLabel(selectedWarehouse.name, !selectedWarehouse.isActive)
    : warehouseId ? "Warehouse not found" : "Across active and inactive warehouses";
  const receiving = useWarehouseRows(dashboard.receiving, warehouseId);
  const inventory = useWarehouseRows(dashboard.inventory, warehouseId);
  const skuSets = useMemo(() => {
    const groups = stockGroupsByProduct(inventory.filter((row) => !row.isPart));
    return new Map([...groups].flatMap(([id, balances]) => {
      const packing = dashboard.inventoryPackaging[id];
      if (!packing || packing.noBoxNeeded || !packing.requiredBoxes.length) return [];
      return [[id, completeSetsForStock(balances, packing.requiredBoxes)] as const];
    }));
  }, [inventory, dashboard.inventoryPackaging]);
  const incompleteProductIds = new Set([...skuSets].filter(([id, warehouses]) =>
    dashboard.inventoryPackaging[id].requiredBoxes.length > 1 && warehouses.some((warehouse) => warehouse.unmatched > 0)
  ).map(([id]) => id));
  const matchesStockScope = (row: StockBalance) => row.isPart === partsSection && (!warehouseId || row.warehouseId === warehouseId);
  const scopedQuarantine = dashboard.quarantine.filter(matchesStockScope);
  const scopedDemolished = dashboard.demolished.filter(matchesStockScope);
  const stockViewCounts: Partial<Record<Tab, number>> = partsSection
    ? { parts_quarantine: scopedQuarantine.length, parts_demolished: scopedDemolished.length }
    : { quarantine: scopedQuarantine.length, demolished: scopedDemolished.length };
  const visibleSpecialStock = specialStock ? searchSpecialStock(demolishedView ? scopedDemolished : scopedQuarantine, search) : [];
  const putaway = inventory.filter((row) => row.isReceivingLocation);
  const receipts = dashboard.receipts.filter((row) => !warehouseId || row.warehouseId === warehouseId);
  const exceptions = dashboard.exceptions.filter((row) => !warehouseId || row.warehouseId === warehouseId);
  const listStock = incompleteView ? inventory.filter((row) => incompleteProductIds.has(row.productId))
    : inventory.filter((row) => row.isPart === partsView);
  const inventoryAisles = [...new Map(listStock.filter((row) => row.aisleId).map((row) => [row.aisleId, { id: row.aisleId!, label: `${row.warehouseCode} / ${row.aisleLabel}` }])).values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const inventorySections = [...new Map(listStock.filter((row) => row.aisleId === inventoryAisleId && row.sectionId).map((row) => [row.sectionId, { id: row.sectionId!, label: `${row.locationCode}${row.locationName ? ` · ${row.locationName}` : ""}` }])).values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const inventoryBrands = [...new Map(listStock.filter((row) => row.brandId).map((row) => [row.brandId, { id: row.brandId!, name: row.brandName! }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const inventoryCategories = [...new Map(listStock.filter((row) => row.categoryId).map((row) => [row.categoryId, { id: row.categoryId!, name: row.categoryName! }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const stockedSubcategoryIds = new Set(listStock.map((row) => row.subcategoryId));
  const inventorySubcategories = dashboard.productSubcategories
    .filter((row) => (!inventoryCategoryId || row.categoryId === inventoryCategoryId) &&
      (row.isActive || stockedSubcategoryIds.has(row.id) || row.id === inventorySubcategoryId))
    .sort((a, b) => a.name.localeCompare(b.name));
  const skuSearch = search.trim().toLowerCase();
  const boxTypeLabel = (row: WarehouseDashboardData["inventory"][number]) => {
    if (row.boxId) return row.boxLabel === "Unassigned" ? "Box details unavailable" : row.boxLabel;
    const packaging = dashboard.inventoryPackaging[row.productId];
    if (packaging?.noBoxNeeded) return "No box required";
    return packaging?.requiredBoxes.length ? "Packing box assignment missing" : "No box assigned";
  };
  const visibleInventory = listStock.filter((row) => {
    if (inventoryAisleId && row.aisleId !== inventoryAisleId) return false;
    if (inventorySectionId && row.sectionId !== inventorySectionId) return false;
    if (inventoryBrandId && row.brandId !== inventoryBrandId) return false;
    if (!partsView) {
      if (inventoryCategoryId && row.categoryId !== inventoryCategoryId) return false;
      if (inventorySubcategoryId && row.subcategoryId !== inventorySubcategoryId) return false;
      if (selectedBoxCount !== "all" && requiredBoxesPerUnit(dashboard.inventoryPackaging[row.productId]) !== Number(selectedBoxCount)) return false;
    }
    return row.sku.toLowerCase().includes(skuSearch);
  }).sort((a, b) => (descending ? b.sku.localeCompare(a.sku) : a.sku.localeCompare(b.sku))
    || a.locationLabel.localeCompare(b.locationLabel));
  const visibleLocationGroups = [...stockGroupsByProduct(visibleInventory).values()];
  const paging = listPageRange(specialStock ? visibleSpecialStock.length : visibleLocationGroups.length, page, pageSize);
  const pageParams = new URLSearchParams(params.toString());
  pageParams.set("module", "warehouse");
  pageParams.set("warehouse_tab", tab);
  pageParams.set("inventory_page", String(paging.page));
  const inventoryReturn = warehouseInventoryReturnState(pageParams.toString());
  const productsReturn = warehouseProductsReturnState(inventoryReturn);
  const restoreScroll = params.get("warehouse_restore_scroll") === "1";

  function rememberProductScroll(event: MouseEvent<HTMLElement>) {
    if (!productsReturn || !(event.target instanceof Element)) return;
    const link = event.target.closest("a[href]");
    if (!(link instanceof HTMLAnchorElement) || link.origin !== window.location.origin) return;
    const origin = new URL(link.href).searchParams.get("warehouse_return");
    if (origin !== productsReturn) return;
    try {
      const panelTop = activePanel.current?.getBoundingClientRect().top ?? 0;
      window.sessionStorage.setItem(warehouseProductScrollKey, JSON.stringify({
        query: productsReturn, top: window.scrollY, panelTop: panelTop + window.scrollY,
        expanded: [...expandedLocations], advanced: advancedSearch.current?.open ?? false,
      }));
    } catch {
      // The list URL still preserves the view when session storage is unavailable.
    }
  }

  useEffect(() => {
    if (!restoreScroll || !productsReturn) return;
    let snapshot: { query: string; top: number; panelTop: number; expanded: string[]; advanced: boolean };
    try {
      const saved = window.sessionStorage.getItem(warehouseProductScrollKey);
      if (!saved) return;
      snapshot = JSON.parse(saved);
    } catch {
      return;
    }
    if (snapshot?.query !== productsReturn || !Number.isFinite(snapshot.top) || !Array.isArray(snapshot.expanded)) return;

    let scrollFrame = 0;
    const layoutFrame = requestAnimationFrame(() => {
      setExpandedLocations(new Set(snapshot.expanded));
      if (advancedSearch.current) advancedSearch.current.open = snapshot.advanced;
      scrollFrame = requestAnimationFrame(() => {
        const position = activePanel.current?.getBoundingClientRect().top;
        const offset = position !== undefined && Number.isFinite(snapshot.panelTop) ? position + window.scrollY - snapshot.panelTop : 0;
        window.scrollTo({ top: snapshot.top + offset, behavior: "instant" });
      });
    });
    return () => {
      cancelAnimationFrame(layoutFrame);
      cancelAnimationFrame(scrollFrame);
    };
  }, [productsReturn, restoreScroll]);

  const selectedInventoryFilters = [
    inventoryAisleId ? { label: "Aisle", value: inventoryAisles.find((aisle) => aisle.id === inventoryAisleId)?.label ?? "Unknown aisle" } : null,
    inventorySectionId ? { label: "Section", value: inventorySections.find((section) => section.id === inventorySectionId)?.label ?? "Unknown section" } : null,
    inventoryBrandId ? { label: "Brand", value: inventoryBrands.find((brand) => brand.id === inventoryBrandId)?.name ?? "Unknown brand" } : null,
    !partsView && inventoryCategoryId ? { label: "Product Category", value: inventoryCategories.find((category) => category.id === inventoryCategoryId)?.name ?? "Unavailable in this warehouse scope" } : null,
    !partsView && inventorySubcategoryId ? { label: "Subcategory", value: inventorySubcategories.find((subcategory) => subcategory.id === inventorySubcategoryId)?.name ?? "Unavailable in this category" } : null,
    !partsView && selectedBoxCount !== "all" ? { label: "Boxes per Unit", value: selectedBoxCount } : null,
    search.trim() ? { label: "SKU", value: search.trim() } : null,
  ].filter((filter): filter is { label: string; value: string } => filter !== null);
  const onHand = inventory.reduce((sum, row) => sum + row.onHand, 0);
  const available = inventory.reduce((sum, row) => sum + row.available, 0);
  const atReceiving = putaway.reduce((sum, row) => sum + row.onHand, 0);
  const unavailable = onHand - available;
  const warehouseReservedSets = dashboard.reservationSummary
    ?.filter((row) => !warehouseId || row.warehouseId === warehouseId)
    .reduce((sum, row) => sum + row.reserved, 0);
  const reservationReview = dashboard.reservationReview?.filter((row) => !warehouseId || row.warehouse_id === warehouseId);
  const reservationReviewCount = reservationReview?.filter((row) => row.review_reasons.length > 0).length ?? 0;
  const reconciles = inventory.every((row) => {
    const expected = row.isRegularPickableStock ? Math.max(row.onHand - row.allocated, 0) : 0;
    // Inventory balances are stored to three decimal places.
    return Math.abs(expected - row.available) < 0.0005;
  });
  const allocatedPickable = inventory.reduce((sum, row) =>
    sum + (row.isRegularPickableStock ? row.onHand - row.available : 0), 0);
  const outsidePickable = inventory.reduce((sum, row) =>
    sum + (row.isRegularPickableStock ? 0 : row.onHand), 0);

  const summaries = [
    { label: "Awaiting Receipt", value: receiving.length, unit: "container", tab: "receiving" },
    { label: "Awaiting Putaway", value: atReceiving, unit: "stock unit", tab: "putaway" },
    { label: "Physical On Hand", value: onHand, unit: "stock unit", tab: "inventory" },
    { label: "Incomplete Sets", value: incompleteProductIds.size, unit: "SKU", tab: "incomplete_sets" },
  ] as const;
  return <section className="dashboard-panel warehouse-dashboard" onClickCapture={rememberProductScroll}>
    {notice === "Inventory locations saved." || notice === "Stock moved." || notice === "Warehouse transfer saved." ? (
      <div className="form-alert form-alert--success" role="status">{notice}</div>
    ) : null}
    {notice === "receipt_posted" ? <div className="form-alert form-alert--success" role="status">Receipt posted. Inventory is now at the receiving location.</div> : null}
    {notice === "receiving_completed" ? <div className="form-alert form-alert--success" role="status">Receiving completed. The container delivery report and any exceptions are ready.</div> : null}
    {notice === "exception_closed" ? <div className="form-alert form-alert--success" role="status">Receiving exception closed.</div> : null}
    {notice === "putaway_posted" ? <div className="form-alert form-alert--success" role="status">Putaway posted. Stock is now at its destination location.</div> : null}
    {error ? <div className="form-alert" role="alert">{error}</div> : null}
    <div className="warehouse-filter">
      <label htmlFor="warehouse-filter">Warehouse scope</label>
      <select aria-describedby="warehouse-scope-description" id="warehouse-filter" onChange={(event) => {
        const nextWarehouseId = event.target.value;
        const nextInventory = dashboard.inventory.filter((row) =>
          (!nextWarehouseId || row.warehouseId === nextWarehouseId) && (incompleteView || row.isPart === partsView));
        updateView({
          warehouse_id: nextWarehouseId,
          inventory_aisle: "",
          inventory_section: "",
          inventory_brand: nextInventory.some((row) => row.brandId === inventoryBrandId) ? inventoryBrandId : "",
          inventory_category: nextInventory.some((row) => row.categoryId === inventoryCategoryId) ? inventoryCategoryId : "",
          inventory_subcategory: nextInventory.some((row) => row.subcategoryId === inventorySubcategoryId) ? inventorySubcategoryId : "",
        });
        setActivePutawayId(null);
        setExpandedLocations(new Set());
      }} value={warehouseId}>
        <option value="">All warehouses (active and inactive)</option>
        {activeWarehouses.length ? <optgroup label="Active warehouses">
          {activeWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</option>)}
        </optgroup> : null}
        {inactiveWarehouses.length ? <optgroup label="Inactive warehouses · historical review">
          {inactiveWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouseNameLabel(warehouse.name, true)}</option>)}
        </optgroup> : null}
      </select>
      <p id="warehouse-scope-description">Summary counts cover the selected warehouse scope. Search and filters apply to the current list. Inactive warehouses are for historical review.</p>
    </div>
    <section className="metric-grid warehouse-summary" aria-label="Warehouse overview">
      {summaries.map((summary) => <button className={summary.tab === "inventory" ? "metric metric--link warehouse-summary-on-hand" : "metric metric--link"} key={summary.tab} onClick={() => {
        setTab(summary.tab, true);
        document.getElementById(`warehouse-tab-main-${mainTabFor(summary.tab)}`)?.focus();
      }} type="button">
        <span>{summary.label}</span>
        <span><strong>{numberFormatter.format(summary.value)}</strong> {summary.unit}{summary.value === 1 ? "" : "s"}</span>
        <span className="warehouse-summary-scope">{summaryScope}</span>
      </button>)}
    </section>
    <details className="warehouse-stock-count-guide">
      <summary>How stock is counted</summary>
      <div className="warehouse-summary-notes">
        <p>Physical On Hand includes product and part stock, excluding demolished stock. Each box or unboxed item counts as one stock unit. A complete set needs all required boxes, each identified, in the same warehouse.</p>
        <p>{warehouseReservedSets !== undefined
          ? "Order reservations count complete sets by fulfillment warehouse. Legacy holds and stock outside regular, pickable inventory are counted in stock units."
          : "Allocated stock is reserved. Unavailable stock includes allocated units and stock outside regular, pickable inventory."}</p>
        {warehouseReservedSets !== undefined ? <p>{countLabel(warehouseReservedSets, "complete set")} reserved for orders by fulfillment warehouse.</p> : null}
        {reconciles && unavailable >= 0.0005 ? <p><strong>{numberFormatter.format(unavailable)} on-hand units unavailable {warehouseReservedSets !== undefined ? "before order reservations" : ""}</strong> · {numberFormatter.format(allocatedPickable)} {warehouseReservedSets !== undefined ? "in legacy holds" : "allocated in regular pickable stock"} · {numberFormatter.format(outsidePickable)} outside regular pickable stock</p> : null}
      </div>
    </details>
    {reservationReview ? <details className="warehouse-stock-count-guide">
      <summary>Reservation reconciliation · {countLabel(reservationReviewCount, "entry to review", "entries to review")}</summary>
      <p className="inventory-summary-note">Old location allocations count individual stock units. Order demand and reservations count complete sets or individual unboxed items.</p>
      {reservationReview.length ? <div className="table-wrap">
        <table>
          <thead><tr>
            <th scope="col">SKU</th><th scope="col">Fulfillment warehouse</th>
            <th scope="col">Old allocated stock units</th><th scope="col">Legacy hold stock units</th>
            <th scope="col">Open order sets</th><th scope="col">Reserved sets</th><th scope="col">Review</th>
          </tr></thead>
          <tbody>{reservationReview.map((row) => <tr key={`${row.product_id}:${row.warehouse_id}`}>
            <th scope="row"><a className="table-link" href={row.isPart
              ? partDetailHref(row.product_id, "inventory") : productDetailHref(row.product_id, undefined, "inventory")}>{row.sku}</a></th>
            <td>{row.warehouse_name ?? "Unassigned"}</td>
            <td>{numberFormatter.format(Number(row.old_allocated_units))}</td>
            <td>{numberFormatter.format(Number(row.recorded_legacy_hold_units))}</td>
            <td>{numberFormatter.format(Number(row.open_order_sets))}</td>
            <td>{numberFormatter.format(Number(row.reserved_sets))}</td>
            <td>{row.review_reasons.length ? <>
              <strong>Review</strong>
              <ul>{row.review_reasons.map((reason: string) => <li key={reason}>{reason}</li>)}</ul>
            </> : "Reconciled"}</td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState text="No reservations, open orders, or legacy holds in this warehouse scope." />}
    </details> : null}
    <WarehouseTabs active={mainTab} onSelect={(nextTab) => {
      if (nextTab !== mainTab) setTab(nextTab);
    }} />
    <div aria-labelledby={`warehouse-tab-main-${mainTab}`} id="warehouse-panel-main" ref={activePanel} role="tabpanel">
    {mainTab === "receiving" ? <div className="stacked-sections">
      <article className="data-section">
        <WarehouseViewButtons label="Receiving views" views={receivingViews} active={tab} onSelect={setTab} />
        <div className="section-title warehouse-inventory-heading">
          <h3>{tab === "receiving" ? "Incoming Containers" : "Receiving Exceptions"}</h3>
          <div className="warehouse-inventory-tools">
            <span>{tab === "receiving" ? countLabel(receiving.length, "incoming container") : countLabel(exceptions.length, "exception")}</span>
          </div>
        </div>
        {tab === "receiving" ? <>
          {receiving.length ? <div className="table-wrap"><table><thead><tr><th>Container</th><th>Destination</th><th>Arrival</th><th>Packed</th><th>Received</th><th>Remaining</th><th>Status</th><th>Action</th></tr></thead><tbody>{receiving.map((row) => <tr key={row.id}><td><a className="table-link" href={`/?module=container-detail&container=${row.id}`}>{row.number}</a></td><td>{warehouseNameLabel(row.warehouseName, inactiveWarehouseIds.has(row.warehouseId))}</td><td>{dateLabel(row.arrivalDate ?? row.eta)}</td><td>{numberFormatter.format(row.packed)}</td><td>{numberFormatter.format(row.received)}</td><td><strong>{numberFormatter.format(row.remaining)}</strong></td><td><StatusBadge tone="good" value={statusLabel(row.status)} /></td><td>{inactiveWarehouseIds.has(row.warehouseId) ? "Inactive warehouse" : <a className="small-action" href={`/?module=warehouse-receive&container=${row.id}`}>Receive</a>}</td></tr>)}</tbody></table></div> : <EmptyState text="No containers are awaiting receipt." />}
        </> : <>
          {exceptions.length ? <div className="table-wrap"><table><thead><tr><th>Container</th><th>Vendor</th><th>SKU</th><th>Expected</th><th>Delivered</th><th>Difference</th><th>Delivery Date</th><th>Status</th><th>Resolution</th></tr></thead><tbody>{exceptions.map((row) => <tr key={row.id}><td><a className="table-link" href={`/?module=container-detail&container=${row.containerId}&container_tab=delivery_report`}>{row.containerNumber}</a></td><td>{row.vendorName}</td><td>{row.sku}</td><td>{numberFormatter.format(row.expected)}</td><td>{numberFormatter.format(row.delivered)}</td><td>{numberFormatter.format(row.delivered - row.expected)}</td><td>{dateLabel(row.deliveryDate)}</td><td><StatusBadge tone={row.status === "open" ? "warn" : "good"} value={statusLabel(row.status)} /></td><td>{row.status === "open" ? <form action={closeExceptionAction} className="warehouse-exception-close"><input name="exception_id" type="hidden" value={row.id} /><input aria-label={`Resolution note for ${row.sku}`} maxLength={1000} name="resolution_note" placeholder="Resolution note" required /><input aria-label={`Closed by for ${row.sku}`} maxLength={120} name="closed_by_name" placeholder="Closed by" required /><button className="small-action" type="submit">Close</button></form> : <span>{row.resolutionNote ?? "Closed"}{row.closedBy ? ` · ${row.closedBy}` : ""}</span>}</td></tr>)}</tbody></table></div> : <EmptyState text="No receiving exceptions have been recorded." />}
        </>}
      </article>
      <article className="data-section"><div className="section-title"><h3>Receiving Records</h3>{dashboard.receivingRecordsReadable ? <span>{countLabel(receipts.length, "receipt")}</span> : null}</div>{!dashboard.receivingRecordsReadable ? <EmptyState text="Receiving records are unavailable until database access is enabled." /> : receipts.length ? <div className="table-wrap"><table><thead><tr><th>Receipt</th><th>Source</th><th>Warehouse</th><th>Received Date</th><th>Status</th></tr></thead><tbody>{receipts.map((row) => <tr key={row.id}><td>{row.number}</td><td>{row.hasContainerLink ? <a className="table-link" href={`/?module=container-detail&container=${row.sourceId}`}>{row.sourceNumber}</a> : row.sourceNumber}</td><td>{warehouseNameLabel(row.warehouseName, inactiveWarehouseIds.has(row.warehouseId))}</td><td>{dateLabel(row.date)}</td><td><StatusBadge tone={row.status === "posted" ? "good" : "neutral"} value={statusLabel(row.status)} /></td></tr>)}</tbody></table></div> : <EmptyState text="No receiving records have been entered." />}</article>
    </div> : null}
    {tab === "putaway" ? <article className="data-section"><div className="section-title"><h3>Stock at Receiving Locations</h3><span>{countLabel(putaway.length, "receiving balance")}</span></div>{putaway.length ? <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Product</th><th>Box</th><th>Warehouse</th><th>Receiving Location</th><th>Condition</th><th>Quantity</th><th>Action</th></tr></thead><tbody>{putaway.sort((a, b) => a.sku.localeCompare(b.sku) || a.boxLabel.localeCompare(b.boxLabel)).map((row) => {
      const destinations = dashboard.putawayLocations.filter((location) => location.warehouseId === row.warehouseId && (row.condition === "regular" ? location.pickable : row.condition === "hold" ? location.hold : row.condition === "damaged" ? location.damaged : false));
      return <Fragment key={row.id}><tr><td><a className="table-link" href={`/?module=products&product=${row.productId}`}>{row.sku}</a></td><td>{row.productName}</td><td>{row.boxLabel}</td><td>{warehouseNameLabel(row.warehouseName, row.warehouseInactive)}</td><td>{row.locationCode}</td><td>{statusLabel(row.condition)}</td><td><strong>{numberFormatter.format(row.onHand)}</strong></td><td>{row.warehouseInactive ? "Historical balance" : <button className="small-action" onClick={() => setActivePutawayId(activePutawayId === row.id ? null : row.id)} type="button">{activePutawayId === row.id ? "Close" : "Put Away"}</button>}</td></tr>{!row.warehouseInactive && activePutawayId === row.id ? <tr className="warehouse-putaway-row"><td colSpan={8}><PutawayForm balanceId={row.id} destinations={destinations} onSubmit={putawayAction} quantity={row.onHand} /></td></tr> : null}</Fragment>;
    })}</tbody></table></div> : <EmptyState text="No stock is waiting at receiving locations." />}</article> : null}
    {mainTab === "inventory" || partsSection ? <article aria-labelledby="warehouse-inventory-heading" className="data-section">
      <WarehouseViewButtons label={partsSection ? "Part stock views" : "Product stock views"}
        views={stockViews} active={tab} counts={stockViewCounts} onSelect={setTab} />
      <div className="section-title warehouse-inventory-heading">
        <h3 id="warehouse-inventory-heading">{stockViews.find((view) => view.id === tab)?.label}</h3>
        <div className="warehouse-inventory-tools">
          {specialStock ? <>
            <label className="sr-only" htmlFor="warehouse-special-search">{partsSection ? "Search SKU or part" : "Search SKU or product"}</label>
            <input id="warehouse-special-search" onChange={(event) => updateView({ inventory_q: event.target.value })} placeholder={partsSection ? "Search SKU or part" : "Search SKU or product"} type="search" value={search} />
          </> : <>
            <label className="sr-only" htmlFor="warehouse-search">Search SKU</label>
            <input id="warehouse-search" onChange={(event) => updateView({ inventory_q: event.target.value })} placeholder="Search full or partial SKU" type="search" value={search} />
          </>}
          <RowsPerPage size={pageSize} onSizeChange={(size) => updateView({ inventory_page_size: size === 10 ? "" : String(size) })} />
        </div>
      </div>
      {specialStock ? <>
        {demolishedView ? <p className="warehouse-sku-inventory-note">Damaged or unsellable stock recorded under Demolished.</p> : null}
        {search.trim() ? <div className="warehouse-inventory-selection" aria-label="Active filters" role="group">
          <div><span>Search:</span> <strong>{search.trim()}</strong></div>
          <button className="secondary-action secondary-action--light warehouse-clear-filters" onClick={clearFilters} type="button">Clear filters</button>
        </div> : null}
        <SpecialStockList demolished={demolishedView} rows={visibleSpecialStock.slice(paging.start, paging.end)} searching={Boolean(search.trim())} warehouseReturn={inventoryReturn} />
      </> : <>
      <p className="warehouse-sku-inventory-note">{incompleteView
        ? "Capacity uses regular, pickable boxes on hand. Quarantine and other excluded stock appear in the details. Each warehouse is calculated separately."
        : partsView ? "Physical On Hand totals stock at matching locations. Expand a part to see its linked parent products."
          : "Physical On Hand includes units without a box assignment. Complete Sets counts identified, regular, pickable boxes in each warehouse separately."}</p>
      <details className="warehouse-advanced-search" ref={advancedSearch}><summary>Advanced Search</summary><div className="warehouse-advanced-fields">
          <label>Aisle<select onChange={(event) => updateView({ inventory_aisle: event.target.value, inventory_section: "" })} value={inventoryAisleId}><option value="">All aisles</option>{inventoryAisles.map((aisle) => <option key={aisle.id} value={aisle.id}>{aisle.label}</option>)}</select></label>
          <label>Section<select disabled={!inventoryAisleId} onChange={(event) => updateView({ inventory_section: event.target.value })} value={inventorySectionId}><option value="">{inventoryAisleId ? "All sections" : "Select an aisle first"}</option>{inventorySections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}</select></label>
        <label>Brand<select onChange={(event) => updateView({ inventory_brand: event.target.value })} value={inventoryBrandId}><option value="">All brands</option>{inventoryBrands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
        {!partsView ? <>
        <label>Product Category<select onChange={(event) => {
          const categoryId = event.target.value;
          const keepSubcategory = !categoryId || dashboard.productSubcategories.some((item) => item.id === inventorySubcategoryId && item.categoryId === categoryId);
          updateView({ inventory_category: categoryId, inventory_subcategory: keepSubcategory ? inventorySubcategoryId : "" });
        }} value={inventoryCategoryId}><option value="">All product categories</option>{inventoryCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <label>Subcategory<select onChange={(event) => updateView({ inventory_subcategory: event.target.value })} value={inventorySubcategoryId}>
          <option value="">All subcategories</option>
          {inventorySubcategories.map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{subcategory.name}</option>)}
        </select></label>
        <label>Boxes per Unit<select onChange={(event) => updateView({ inventory_boxes: event.target.value })} value={selectedBoxCount}>
          {WAREHOUSE_BOX_COUNT_OPTIONS.filter((option) => !incompleteView || option !== "1").map((option) => (
            <option key={option} value={option}>{option === "all" ? "All box counts" : option}</option>
          ))}
        </select></label>
        </> : null}
      </div></details>
      {selectedInventoryFilters.length ? <div className="warehouse-inventory-selection" aria-label="Active filters" role="group">
        {selectedInventoryFilters.map((filter) => <div key={filter.label}><span>{filter.label}:</span> <strong>{filter.value}</strong></div>)}
        <button className="secondary-action secondary-action--light warehouse-clear-filters" onClick={clearFilters} type="button">Clear filters</button>
      </div> : null}
      {paging.total ? partsView ? <PartOnHandTable
        groups={visibleLocationGroups.slice(paging.start, paging.end)}
        dashboard={dashboard}
        descending={descending}
        onSort={() => updateView({ inventory_sort: descending ? "" : "sku_desc" })}
        expandedLocations={expandedLocations}
        onToggle={toggleLocations}
        showWarehouse={!warehouseId}
        warehouseReturn={inventoryReturn}
      /> : <div aria-label={incompleteView ? "Incomplete sets by SKU" : "Product stock grouped by SKU"} className="table-wrap warehouse-stock-table-wrap" role="region" tabIndex={0}>
        <table className="warehouse-inventory-table warehouse-stock-overview-table">
          <thead><tr>
            <StockSkuHeading descending={descending} onSort={() => updateView({ inventory_sort: descending ? "" : "sku_desc" })} />
            <th scope="col">Product</th>
            <th scope="col">Brands</th>
            <th scope="col">Product Type</th>
            <th className="warehouse-inventory-quantity" scope="col">Boxes<br />per Unit</th>
            <th className="warehouse-stock-count" scope="col">{incompleteView ? "Complete-Set Capacity" : "Physical On Hand"}</th>
            {incompleteView ? <>
              <th className="warehouse-stock-count" scope="col">Unmatched Boxes</th>
              <th scope="col">Extra Boxes / Needed for Next Set</th>
            </> : <>
              <th className="warehouse-stock-count" scope="col">Complete Sets (identified boxes)</th>
              <th scope="col">Location</th>
            </>}
          </tr></thead>
          <tbody>{visibleLocationGroups.slice(paging.start, paging.end).map((balances) => {
            const { productId, sku, productName, brandName, subcategoryName } = balances[0];
            const expanded = expandedLocations.has(productId);
            const detailsId = `warehouse-${tab}-details-${productId}`;
            const packing = dashboard.inventoryPackaging[productId];
            const boxesPerUnit = requiredBoxesPerUnit(packing);
            const warehouses = !incompleteView && (inventoryAisleId || inventorySectionId) && packing && !packing.noBoxNeeded
              ? completeSetsForStock(balances, packing.requiredBoxes)
              : skuSets.get(productId) ?? [];
            const completeSets = warehouses.reduce((sum, warehouse) => sum + warehouse.completeSets, 0);
            const reservations = dashboard.reservationSummary?.filter((row) =>
              row.productId === productId && (!warehouseId || row.warehouseId === warehouseId));
            const reservedSets = reservations?.reduce((sum, row) => sum + row.reserved, 0) ?? 0;
            const availableSets = reservations?.reduce((sum, row) => sum + row.available, 0);
            const unassignedUnits = !incompleteView && packing && !packing.noBoxNeeded
              ? balances.reduce((sum, row) => !row.boxId || row.boxLabel === "Unassigned" ? sum + row.onHand : sum, 0)
              : 0;
            const boxAssignment = unassignedUnits > 0 ? {
              quantity: unassignedUnits,
              href: productEditHref("edit-product-inventory", productId, { tab: "inventory", warehouseReturn: inventoryReturn }),
            } : undefined;
            const detailLabel = incompleteView ? "box requirements" : "location balances";
            return <Fragment key={productId}>
              <tr className="warehouse-location-group">
                <StockSkuCell sku={sku} href={productDetailHref(productId, undefined, "inventory", inventoryReturn)}
                  balanceCount={incompleteView ? undefined : balances.length} detailLabel={detailLabel}
                  expanded={expanded} detailsId={detailsId} onToggle={() => toggleLocations(productId)} />
                <td>{productName}</td>
                <td>{brandName ?? "Not set"}</td>
                <td>{subcategoryName ?? "Not set"}</td>
                <td className="warehouse-inventory-quantity">{boxesPerUnit === null ? "Not set" : numberFormatter.format(boxesPerUnit)}</td>
                {incompleteView ? <>
                  <td className="warehouse-stock-count"><strong>{countLabel(completeSets, "set")}</strong></td>
                  <td className="warehouse-stock-count"><strong>{countLabel(warehouses.reduce((sum, warehouse) => sum + warehouse.unmatched, 0), "box", "boxes")}</strong></td>
                  <td><ul className="warehouse-box-locations">
                    {warehouses.filter((warehouse) => warehouse.unmatched > 0).map((warehouse) => <li key={warehouse.warehouseId}>
                      {!warehouseId ? <strong>{warehouseNameLabel(warehouse.warehouseName, warehouse.warehouseInactive)} · </strong> : null}
                      {warehouse.requiredBoxes.flatMap((box) => [
                        ...(box.unmatched > 0 ? [`${box.label}: ${numberFormatter.format(box.unmatched)} extra`] : []),
                        ...(box.shortageForNextSet > 0 ? [`${box.label}: ${numberFormatter.format(box.shortageForNextSet)} needed`] : []),
                      ]).join(" · ")}
                    </li>)}
                  </ul></td>
                </> : <>
                  <td className="warehouse-stock-count"><strong>{countLabel(balances.reduce((sum, row) => sum + row.onHand, 0), "stock unit")}</strong></td>
                  <td className="warehouse-stock-count">{warehouses.length ? countLabel(completeSets, "set") : (
                    <span title={packing?.noBoxNeeded ? "No packing box required" : "Required packing boxes are not configured"}>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">{packing?.noBoxNeeded ? "No packing box required" : "Required packing boxes are not configured"}</span>
                    </span>
                  )}
                    {availableSets !== undefined ? <small className="warehouse-sku-quantity-detail">{countLabel(availableSets, "set")} available to sell in warehouse scope</small> : null}
                    {reservedSets > 0 ? <small className="warehouse-sku-quantity-detail">{countLabel(reservedSets, "set")} reserved for unshipped orders</small> : null}
                    {boxAssignment ? <div className="warehouse-sku-quantity-detail"><BoxAssignmentLink {...boxAssignment} /></div> : null}
                  </td>
                  <StockLocationsCell balances={balances} showWarehouse={!warehouseId} />
                </>}
              </tr>
              {expanded ? <tr className="warehouse-location-group-details" id={detailsId}>
                <td colSpan={8}>
                  {incompleteView ? <WarehouseIncompleteSetDetails sku={sku} warehouses={warehouses} boxTypeLabel={boxTypeLabel} /> : (
                    <StockLocationBalances balances={balances} boxTypeLabel={boxTypeLabel} showWarehouse={!warehouseId} warehouses={warehouses}
                      boxAssignment={boxAssignment} usesWarehouseReservations={dashboard.reservationSummary !== null} />
                  )}
                </td>
              </tr> : null}
            </Fragment>;
          })}</tbody>
        </table>
      </div> : <EmptyState text={selectedInventoryFilters.length ? "No inventory matches these filters." : partsView ? "No parts are on hand in this warehouse scope." : incompleteView ? "No multi-box products have unmatched usable boxes in this warehouse scope." : "No products are on hand in this warehouse scope."} />}
      </>}
      <FinancialListPagination {...paging} noun={specialStock ? "stock balances" : partsView ? "parts" : "SKUs"}
        summaryNote={specialStock || incompleteView ? undefined : countLabel(countStockLocations(visibleInventory), "stock location")}
        onPageChange={(nextPage) => updateView({ inventory_page: nextPage === 1 ? "" : String(nextPage) }, false)} />
    </article> : null}
    </div>
  </section>;
}
