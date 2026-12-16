"use client";

import Link from "next/link";
import { vendorPurchasingHref, withPurchasingReturn } from "@/lib/purchasing-navigation";
import { useEffect, useRef } from "react";
import { ContainerScheduleDisplay } from "@/components/purchasing/container-schedule-display";
import { containerScheduleSummary, type ContainerSchedule } from "@/lib/container-schedule";
import { EmptyState, StatusBadge } from "@/components/ui";
import { dateLabel, money, numberFormatter } from "@/lib/formatters";
import { formatVendorPrice } from "@/lib/vendor-price-currency";
import { isActivePurchaseOrder, isIncomingContainer } from "@/lib/purchasing-dashboard-filters";
import { PurchasingExpensesReport, type PurchasingExpensesReportData } from "@/components/purchasing/purchasing-expenses-report";
import { PurchasingProductsReport, type PurchasingProductsReportData } from "@/components/purchasing/purchasing-products-report";

type Agency = { id: string; business_type: string; agency_name: string; contact_name: string | null; contact_email: string | null; contact_phone: string | null };
type Dashboard = { agencies: Agency[]; containers: (ContainerSchedule & { container_number: string; etd: string | null; freight_amount: number; id: string; shipping_agency: string | null })[]; invoices: { id: string; container_id: string; container_number: string; loaded_date: string | null; vendor_id: string; vendor_name: string; erp_invoice_number: string; vendor_invoice_number: string | null; invoice_date: string | null; due_date: string | null; total_amount: number; invoice_status: "open" | "paid" }[]; purchaseOrders: { expected_ready_date: string | null; id: string; po_date: string; currency: string; status: string; financialMismatch?: boolean; total_amount: number | null; vendor_name_snapshot: string; vendor_po_number: string; vendor_confirmed_at: string | null; loading: { ordered: number; exited: number; status: string } }[]; vendors: { contact_name: string | null; email: string | null; id: string; name: string; status: string; vendor_number: string }[] };

import {poStage as statusLabel} from "@/lib/purchasing";
const agencyHref = (agency: Agency) => `/?module=purchasing-agency&purchasing_agency=${agency.id}`;

function AgencySection({ agencies, businessType, title }: { agencies: Agency[]; businessType: string; title: string }) { const rows = agencies.filter((agency) => agency.business_type === businessType); return <article className="data-section"><div className="section-title"><h3>{title}</h3><div className="section-actions"><span>{rows.length}</span><a className="small-action" href={`/?module=purchasing-agency&agency_type=${businessType}`}>Add Agency</a></div></div>{rows.length ? <div className="table-wrap"><table><thead><tr><th>Agency</th><th>Contact</th><th>Email</th><th>Phone</th></tr></thead><tbody>{rows.map((agency) => <tr key={agency.id}><td><a className="text-action" href={agencyHref(agency)}>{agency.agency_name}</a></td><td>{agency.contact_name || "Not set"}</td><td>{agency.contact_email || "Not set"}</td><td>{agency.contact_phone || "Not set"}</td></tr>)}</tbody></table></div> : <EmptyState text={`No ${title.toLowerCase()} have been added yet.`} />}</article>; }

function InvoiceList({ invoices, openOnly }: { invoices: Dashboard["invoices"]; openOnly: boolean }) { return <article className="data-section"><div className="section-title"><h3>{openOnly ? "Open Invoices" : "Invoices"}</h3><span>{invoices.length}</span></div>{invoices.length ? <div className="table-wrap"><table><thead><tr><th>No.</th><th>Invoice Number</th><th>Container Number</th><th>Vendor</th><th>Factory Exit Date</th><th>Invoice Date</th><th>Due Date</th><th>Total Amount</th><th>Status</th></tr></thead><tbody>{invoices.map((invoice, index) => <tr key={invoice.id}><td>{numberFormatter.format(index + 1)}</td><td><Link className="text-action" href={`/?module=vendor-invoice&vendor_invoice=${invoice.id}`}>{invoice.erp_invoice_number}</Link>{invoice.vendor_invoice_number ? <><br /><small>Vendor: {invoice.vendor_invoice_number}</small></> : null}</td><td><Link className="text-action" href={withPurchasingReturn(`/?module=container&container=${invoice.container_id}`, dashboardHref("invoices", { purchasing_invoice_status: openOnly ? "open" : "" }))}>{invoice.container_number}</Link></td><td><Link className="text-action" href={`/?module=vendor&vendor=${invoice.vendor_id}`}>{invoice.vendor_name}</Link></td><td>{dateLabel(invoice.loaded_date)}</td><td>{dateLabel(invoice.invoice_date)}</td><td>{dateLabel(invoice.due_date)}</td><td>{money(invoice.total_amount)}</td><td><StatusBadge tone={invoice.invoice_status === "paid" ? "good" : "neutral"} value={invoice.invoice_status} /></td></tr>)}</tbody></table></div> : <EmptyState text={openOnly ? "No open container vendor invoices." : "No container vendor invoices have been saved."} />}</article>; }

function PurchaseOrdersSection({ orders, title = "Purchase Orders", showCreate = true, emptyText, origin }: { orders: Dashboard["purchaseOrders"]; title?: string; showCreate?: boolean; emptyText: string; origin: string }) {
  return <article className="data-section">
    <div className="section-title"><h3>{title}</h3><div className="section-actions"><span>{orders.length}</span>{showCreate ? <Link className="small-action" href={withPurchasingReturn("/?module=create-vendor-purchase-order", origin)}>Create Draft PO</Link> : null}</div></div>
    {orders.length ? <div className="table-wrap"><table><thead><tr><th>PO Number</th><th>Vendor</th><th>PO Date</th><th>Expected Ready</th><th>Total</th><th>PO Stage</th><th>Factory Loading</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}>
      <td><Link className="text-action" href={withPurchasingReturn(`/?module=vendor-purchase-order&purchase_order=${order.id}`, origin)}>{order.vendor_po_number}</Link></td><td>{order.vendor_name_snapshot}</td><td>{dateLabel(order.po_date)}</td><td>{dateLabel(order.expected_ready_date)}</td><td>{order.financialMismatch ? "Review PO totals" : formatVendorPrice(order.total_amount, order.currency)}</td>
      <td><StatusBadge tone={order.status === "closed" || order.status === "cancelled" ? "neutral" : "good"} value={statusLabel(order.status)} /></td>
      <td><StatusBadge tone={order.loading.status === "Fully Loaded" ? "good" : "neutral"} value={order.loading.status} /><br /><small>{numberFormatter.format(order.loading.exited)} / {numberFormatter.format(order.loading.ordered)} exited</small></td>
    </tr>)}</tbody></table></div> : <EmptyState text={emptyText} />}
  </article>;
}

function ContainersSection({ containers, incomingOnly, query, origin }: { containers: Dashboard["containers"]; incomingOnly: boolean; query: string; origin: string }) {
  const term = query.toLowerCase();
  const rows = term ? containers.filter((container) => container.container_number.toLowerCase().includes(term)) : containers;
  return <article className="data-section">
    <div className="section-title"><h3>{incomingOnly ? "Incoming Containers" : "Container Shipments"}</h3><div className="section-actions"><span>{rows.length}</span>{!incomingOnly ? <Link className="small-action" href={withPurchasingReturn("/?module=create-container", origin)}>Create Container</Link> : null}</div></div>
    <form action="/" aria-label="Container search" className="purchasing-list-search" key={origin}>
      <input name="module" type="hidden" value="purchasing" />
      <input name="purchasing_tab" type="hidden" value="containers" />
      {incomingOnly ? <input name="purchasing_container_status" type="hidden" value="incoming" /> : null}
      <label className="sr-only" htmlFor="purchasing-container-q">Container number</label>
      <input id="purchasing-container-q" name="purchasing_container_q" type="search" placeholder="Container number" defaultValue={query} maxLength={250} />
      <button className="secondary-action secondary-action--light" type="submit">Search</button>
      {query ? <Link className="advanced-search-link" href={containerListHref(incomingOnly)}>Clear search</Link> : null}
    </form>
    {rows.length ? <div className="table-wrap"><table><thead><tr><th>Container</th><th>Shipping Agency</th><th>Factory Exit Date</th><th>Expected Departure</th><th>Arrival / Delivery</th><th>Status</th></tr></thead><tbody>{rows.map((container) => <tr key={container.id}>
      <td><Link className="text-action" href={withPurchasingReturn(`/?module=container&container=${container.id}`, origin)}>{container.container_number}</Link></td><td>{container.shipping_agency || "Not set"}</td><td>{dateLabel(container.loaded_date)}</td><td>{dateLabel(container.etd)}</td><td><ContainerScheduleDisplay schedule={containerScheduleSummary(container)} /></td><td><StatusBadge tone={["delivered", "delivered_with_exceptions", "cancelled", "closed"].includes(container.container_status) ? "neutral" : "good"} value={container.container_status === "loaded" ? "Loaded / Factory Exited" : statusLabel(container.container_status)} /></td>
    </tr>)}</tbody></table></div> : <EmptyState text={query ? "No containers match this search." : incomingOnly ? "No loaded containers are awaiting delivery." : "No container shipments have been created yet."} />}
  </article>;
}

const tabs = [
  { id: "vendors", label: "Vendors" },
  { id: "agencies", label: "Shipping & Customs Agencies" },
  { id: "purchase-orders", label: "Purchase Orders" },
  { id: "containers", label: "Containers" },
  { id: "invoices", label: "Invoices" },
  { id: "reports", label: "Reports" },
] as const;

type Tab = (typeof tabs)[number]["id"];

function dashboardHref(tab: Tab, filters: Record<string, string> = {}) {
  const params = new URLSearchParams({ module: "purchasing", purchasing_tab: tab });
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return `/?${params}`;
}

function containerListHref(incomingOnly: boolean, query = "") {
  return dashboardHref("containers", { purchasing_container_status: incomingOnly ? "incoming" : "", purchasing_container_q: query });
}

function ListFilters({ label, active, links }: {
  label: string;
  active: string;
  links: { label: string; href: string }[];
}) {
  return (
    <nav aria-label={label} className="accounts-filter-group">
      <div className="accounts-status-options">
        {links.map((link) => (
          <Link aria-current={link.href === active ? "page" : undefined} href={link.href} key={link.href}>{link.label}</Link>
        ))}
      </div>
    </nav>
  );
}

function VendorSection({ vendors, activeOnly, query }: { vendors: Dashboard["vendors"]; activeOnly: boolean; query: string }) {
  const search = query.trim();
  const term = search.toLowerCase();
  const status = activeOnly ? "active" : "";
  const vendorHref = (vendorStatus: string, q: string) => dashboardHref("vendors", {
    purchasing_vendor_status: vendorStatus,
    purchasing_vendor_q: q,
  });
  const rows = vendors.filter((vendor) => !term
    || vendor.name.toLowerCase().includes(term)
    || vendor.vendor_number?.toLowerCase().includes(term));

  return (
    <>
      <ListFilters label="Vendor status" active={vendorHref(status, search)} links={[
        { label: "All Vendors", href: vendorHref("", search) },
        { label: "Active Vendors", href: vendorHref("active", search) },
      ]} />
      <article className="data-section">
        <div className="section-title">
          <h3>{activeOnly ? "Active Vendors" : "Vendors"}</h3>
          <div className="section-actions">
            <span>{numberFormatter.format(rows.length)}</span>
            <Link className="small-action" href={withPurchasingReturn("/?module=add-vendor", vendorHref(status, search))}>Add Vendor</Link>
          </div>
        </div>
        <form action="/" aria-label="Vendor search" className="purchasing-list-search" key={vendorHref(status, search)}>
          <input name="module" type="hidden" value="purchasing" />
          <input name="purchasing_tab" type="hidden" value="vendors" />
          {activeOnly ? <input name="purchasing_vendor_status" type="hidden" value="active" /> : null}
          <label className="sr-only" htmlFor="purchasing-vendor-q">Vendor name or number</label>
          <input id="purchasing-vendor-q" name="purchasing_vendor_q" type="search" placeholder="Vendor name or number" defaultValue={search} />
          <button className="secondary-action secondary-action--light" type="submit">Search</button>
          {search ? <Link className="advanced-search-link" href={vendorHref(status, "")}>Clear search</Link> : null}
        </form>
        {rows.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Vendor No.</th><th>Vendor</th><th>Primary Contact</th><th>Email</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((vendor) => {
                  const href = vendorPurchasingHref(vendor.id, "profile", vendorHref(status, search));
                  return (
                    <tr key={vendor.id}>
                      <td>{vendor.vendor_number ? <Link className="table-link" href={href}>{vendor.vendor_number}</Link> : "Not set"}</td>
                      <td><Link className="table-link" href={href}>{vendor.name}</Link></td>
                      <td>{vendor.contact_name ?? "Not set"}</td>
                      <td>{vendor.email ?? "Not set"}</td>
                      <td><StatusBadge tone={vendor.status === "active" ? "good" : "neutral"} value={vendor.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <EmptyState text={search ? "No vendors match this search. Try a different name or number." : activeOnly ? "No active vendors. Check All Vendors to see other records." : "No vendors have been added yet."} />}
      </article>
    </>
  );
}

export function PurchasingDashboard({
  dashboard,
  containerQuery = "",
  expenseReport,
  productsReport,
  selectedContainerStatus,
  selectedInvoiceStatus,
  selectedPurchaseOrderStatus,
  selectedReport,
  selectedTab,
  selectedVendorStatus,
  vendorQuery = "",
}: {
  dashboard: Dashboard;
  containerQuery?: string;
  expenseReport: PurchasingExpensesReportData | null;
  productsReport: PurchasingProductsReportData | null;
  selectedContainerStatus?: string;
  selectedInvoiceStatus?: string;
  selectedPurchaseOrderStatus?: string;
  selectedReport?: string;
  selectedTab?: string;
  selectedVendorStatus?: string;
  vendorQuery?: string;
}) {
  const legacyActiveOrders = selectedTab === "active-purchase-orders";
  const legacyIncomingContainers = selectedTab === "incoming-containers";
  const tab = legacyActiveOrders ? "purchase-orders" : legacyIncomingContainers ? "containers"
    : tabs.find((item) => item.id === selectedTab)?.id ?? "vendors";
  const poFilter = legacyActiveOrders || selectedPurchaseOrderStatus === "active" ? "active"
    : selectedPurchaseOrderStatus === "draft" ? "draft" : "";
  const incomingOnly = legacyIncomingContainers || selectedContainerStatus === "incoming";
  const containerSearch = containerQuery.trim().slice(0, 250);
  const containerOrigin = containerListHref(incomingOnly, containerSearch);
  const openOnly = selectedInvoiceStatus === "open";
  const activeVendorsOnly = selectedVendorStatus === "active";
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = tabsRef.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !selected) return;
    const left = strip.scrollLeft + selected.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - selected.clientWidth) / 2;
    strip.scrollTo({ left, behavior: "auto" });
  }, [tab]);

  const activeVendors = dashboard.vendors.filter((vendor) => vendor.status === "active");
  const draftOrders = dashboard.purchaseOrders.filter((order) => order.status === "draft");
  const activeOrders = dashboard.purchaseOrders.filter(isActivePurchaseOrder);
  const incomingContainers = dashboard.containers.filter(isIncomingContainer);
  const openInvoices = dashboard.invoices.filter((invoice) => invoice.invoice_status === "open");
  const activeVendorsHref = dashboardHref("vendors", { purchasing_vendor_status: "active" });
  const draftOrdersHref = dashboardHref("purchase-orders", { purchasing_po_status: "draft" });
  const activeOrdersHref = dashboardHref("purchase-orders", { purchasing_po_status: "active" });
  const incomingHref = containerListHref(true);
  const openInvoicesHref = dashboardHref("invoices", { purchasing_invoice_status: "open" });
  const cards = [
    { label: "Active Vendors", count: activeVendors.length, href: activeVendorsHref, selected: tab === "vendors" && activeVendorsOnly && !vendorQuery.trim() },
    { label: "Draft Purchase Orders", count: draftOrders.length, href: draftOrdersHref, selected: tab === "purchase-orders" && poFilter === "draft" },
    { label: "Active Purchase Orders", count: activeOrders.length, href: activeOrdersHref, selected: tab === "purchase-orders" && poFilter === "active" },
    { label: "Incoming Containers", count: incomingContainers.length, href: incomingHref, selected: tab === "containers" && incomingOnly },
    { label: "Open Invoices", count: openInvoices.length, href: openInvoicesHref, selected: tab === "invoices" && openOnly },
  ];

  return (
    <section className="dashboard-panel purchasing-dashboard">
      <nav aria-label="Purchasing summaries" className="metric-grid purchasing-summary-cards">
        {cards.map((card) => (
          <Link aria-current={card.selected ? "page" : undefined} className="metric metric--link" href={card.href} key={card.href}>
            <span>{card.label}</span>
            <strong>{numberFormatter.format(card.count)}</strong>
          </Link>
        ))}
      </nav>
      <nav aria-label="Purchasing sections" className="tab-strip" ref={tabsRef}>
        {tabs.map((item) => (
          <Link aria-current={tab === item.id ? "page" : undefined} href={dashboardHref(item.id)} key={item.id}>{item.label}</Link>
        ))}
      </nav>
      {tab === "vendors" ? <VendorSection vendors={activeVendorsOnly ? activeVendors : dashboard.vendors} activeOnly={activeVendorsOnly} query={vendorQuery} /> : null}
      {tab === "purchase-orders" ? (
        <>
          <ListFilters label="Purchase order views" active={dashboardHref("purchase-orders", { purchasing_po_status: poFilter })} links={[
            { label: "All Purchase Orders", href: dashboardHref("purchase-orders") },
            { label: "Draft", href: draftOrdersHref },
            { label: "Active", href: activeOrdersHref },
          ]} />
          <PurchaseOrdersSection
            origin={dashboardHref("purchase-orders", { purchasing_po_status: poFilter })}
            orders={poFilter === "active" ? activeOrders : poFilter === "draft" ? draftOrders : dashboard.purchaseOrders}
            showCreate={poFilter !== "active"}
            title={poFilter === "active" ? "Active Purchase Orders" : poFilter === "draft" ? "Draft Purchase Orders" : undefined}
            emptyText={poFilter === "active" ? "No confirmed purchase orders are waiting for factory loading." : poFilter === "draft" ? "No draft purchase orders." : "No purchase orders have been created yet."}
          />
        </>
      ) : null}
      {tab === "containers" ? (
        <>
          <ListFilters label="Container views" active={containerOrigin} links={[
            { label: "All Containers", href: containerListHref(false, containerSearch) },
            { label: "Incoming", href: containerListHref(true, containerSearch) },
          ]} />
          <ContainersSection origin={containerOrigin} containers={incomingOnly ? incomingContainers : dashboard.containers} incomingOnly={incomingOnly} query={containerSearch} />
        </>
      ) : null}
      {tab === "agencies" ? (
        <section className="stacked-sections">
          <AgencySection agencies={dashboard.agencies} businessType="shipping" title="Shipping Agencies" />
          <AgencySection agencies={dashboard.agencies} businessType="customs_broker" title="Customs Broker Agencies" />
        </section>
      ) : null}
      {tab === "invoices" ? (
        <>
          <ListFilters label="Invoice status" active={openOnly ? openInvoicesHref : dashboardHref("invoices")} links={[
            { label: "All Invoices", href: dashboardHref("invoices") },
            { label: "Open", href: openInvoicesHref },
          ]} />
          <InvoiceList invoices={openOnly ? openInvoices : dashboard.invoices} openOnly={openOnly} />
        </>
      ) : null}
      {tab === "reports" ? (
        <section className="purchasing-reports">
          <nav aria-label="Purchasing reports" className="tab-strip tab-strip--nested">
            <Link aria-current={selectedReport === "products" ? undefined : "page"} href={dashboardHref("reports", { purchasing_report: "expenses" })}>Purchasing Expenses</Link>
            <Link aria-current={selectedReport === "products" ? "page" : undefined} href={dashboardHref("reports", { purchasing_report: "products" })}>Products Purchased</Link>
          </nav>
          {selectedReport === "products"
            ? productsReport && <PurchasingProductsReport report={productsReport} />
            : expenseReport && <PurchasingExpensesReport report={expenseReport} />}
        </section>
      ) : null}
    </section>
  );
}
