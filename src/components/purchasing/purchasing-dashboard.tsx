"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EmptyState, StatusBadge } from "@/components/ui";
import { dateLabel, money, numberFormatter } from "@/lib/formatters";
import { isActivePurchaseOrder, isIncomingContainer } from "@/lib/purchasing-dashboard-filters";
import { PurchasingExpensesReport, type PurchasingExpensesReportData } from "@/components/purchasing/purchasing-expenses-report";
import { PurchasingProductsReport, type PurchasingProductsReportData } from "@/components/purchasing/purchasing-products-report";

type Agency = { id: string; business_type: string; agency_name: string; contact_name: string | null; contact_email: string | null; contact_phone: string | null };
type Dashboard = { agencies: Agency[]; containers: { arrival_date: string | null; container_number: string; container_status: string; loaded_date: string | null; etd: string | null; eta: string | null; freight_amount: number; id: string; shipping_agency: string | null }[]; invoices: { id: string; container_id: string; container_number: string; loaded_date: string | null; vendor_id: string; vendor_name: string; erp_invoice_number: string; vendor_invoice_number: string | null; invoice_date: string | null; due_date: string | null; total_amount: number; invoice_status: "open" | "paid" }[]; purchaseOrders: { expected_ready_date: string | null; id: string; po_date: string; status: string; total_amount: number | null; vendor_name_snapshot: string; vendor_po_number: string; vendor_confirmed_at: string | null; loading: { ordered: number; exited: number; status: string } }[]; vendors: { contact_name: string | null; email: string | null; id: string; name: string; status: string; vendor_number: string }[] };

const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const agencyHref = (agency: Agency) => `/?module=purchasing-agency&purchasing_agency=${agency.id}`;

function AgencySection({ agencies, businessType, title }: { agencies: Agency[]; businessType: string; title: string }) { const rows = agencies.filter((agency) => agency.business_type === businessType); return <article className="data-section"><div className="section-title"><h3>{title}</h3><div className="section-actions"><span>{rows.length}</span><a className="small-action" href={`/?module=purchasing-agency&agency_type=${businessType}`}>Add Agency</a></div></div>{rows.length ? <div className="table-wrap"><table><thead><tr><th>Agency</th><th>Contact</th><th>Email</th><th>Phone</th></tr></thead><tbody>{rows.map((agency) => <tr key={agency.id}><td><a className="text-action" href={agencyHref(agency)}>{agency.agency_name}</a></td><td>{agency.contact_name || "Not set"}</td><td>{agency.contact_email || "Not set"}</td><td>{agency.contact_phone || "Not set"}</td></tr>)}</tbody></table></div> : <EmptyState text={`No ${title.toLowerCase()} have been added yet.`} />}</article>; }

function InvoiceList({ invoices }: { invoices: Dashboard["invoices"] }) { return <article className="data-section"><div className="section-title"><h3>Invoices</h3><span>{invoices.length}</span></div>{invoices.length ? <div className="table-wrap"><table><thead><tr><th>No.</th><th>Invoice Number</th><th>Container Number</th><th>Vendor</th><th>Container Loaded Date</th><th>Invoice Date</th><th>Due Date</th><th>Total Amount</th><th>Status</th></tr></thead><tbody>{invoices.map((invoice, index) => <tr key={invoice.id}><td>{numberFormatter.format(index + 1)}</td><td><Link className="text-action" href={`/?module=vendor-invoice&vendor_invoice=${invoice.id}`}>{invoice.erp_invoice_number}</Link>{invoice.vendor_invoice_number ? <><br /><small>Vendor: {invoice.vendor_invoice_number}</small></> : null}</td><td><Link className="text-action" href={`/?module=container&container=${invoice.container_id}`}>{invoice.container_number}</Link></td><td><Link className="text-action" href={`/?module=vendor&vendor=${invoice.vendor_id}`}>{invoice.vendor_name}</Link></td><td>{dateLabel(invoice.loaded_date)}</td><td>{dateLabel(invoice.invoice_date)}</td><td>{dateLabel(invoice.due_date)}</td><td>{money(invoice.total_amount)}</td><td><StatusBadge tone={invoice.invoice_status === "paid" ? "good" : "neutral"} value={invoice.invoice_status} /></td></tr>)}</tbody></table></div> : <EmptyState text="No container vendor invoices have been saved." />}</article>; }

function PurchaseOrdersSection({ orders, title = "Purchase Orders", showCreate = true }: { orders: Dashboard["purchaseOrders"]; title?: string; showCreate?: boolean }) {
  return <article className="data-section">
    <div className="section-title"><h3>{title}</h3><div className="section-actions"><span>{orders.length}</span>{showCreate ? <Link className="small-action" href="/?module=create-vendor-purchase-order">Create Order</Link> : null}</div></div>
    {orders.length ? <div className="table-wrap"><table><thead><tr><th>PO Number</th><th>Vendor</th><th>PO Date</th><th>Expected Ready</th><th>Total</th><th>PO Stage</th><th>Factory Loading</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}>
      <td><Link className="text-action" href={`/?module=vendor-purchase-order&purchase_order=${order.id}`}>{order.vendor_po_number}</Link></td><td>{order.vendor_name_snapshot}</td><td>{dateLabel(order.po_date)}</td><td>{dateLabel(order.expected_ready_date)}</td><td>{money(order.total_amount ?? 0)}</td>
      <td><StatusBadge tone={order.status === "closed" || order.status === "cancelled" ? "neutral" : "good"} value={statusLabel(order.status)} /></td>
      <td><StatusBadge tone={order.loading.status === "Fully Loaded" ? "good" : "neutral"} value={order.loading.status} /><br /><small>{numberFormatter.format(order.loading.exited)} / {numberFormatter.format(order.loading.ordered)} exited</small></td>
    </tr>)}</tbody></table></div> : <EmptyState text={title === "Active Purchase Orders" ? "No purchase orders are waiting for factory loading." : "No purchase orders have been created yet."} />}
  </article>;
}

function ContainersSection({ containers, title = "Container Shipments", showCreate = true }: { containers: Dashboard["containers"]; title?: string; showCreate?: boolean }) {
  return <article className="data-section">
    <div className="section-title"><h3>{title}</h3><div className="section-actions"><span>{containers.length}</span>{showCreate ? <Link className="small-action" href="/?module=create-container">Create Container</Link> : null}</div></div>
    {containers.length ? <div className="table-wrap"><table><thead><tr><th>Container</th><th>Shipping Agency</th><th>Loaded</th><th>Expected Departure</th><th>Expected Arrival</th><th>Actual Arrival</th><th>Status</th></tr></thead><tbody>{containers.map((container) => <tr key={container.id}>
      <td><Link className="text-action" href={`/?module=container&container=${container.id}`}>{container.container_number}</Link></td><td>{container.shipping_agency || "Not set"}</td><td>{dateLabel(container.loaded_date)}</td><td>{dateLabel(container.etd)}</td><td>{dateLabel(container.eta)}</td><td>{dateLabel(container.arrival_date)}</td><td><StatusBadge tone={["delivered", "delivered_with_exceptions", "cancelled", "closed"].includes(container.container_status) ? "neutral" : "good"} value={statusLabel(container.container_status)} /></td>
    </tr>)}</tbody></table></div> : <EmptyState text={title === "Incoming Containers" ? "No loaded containers are awaiting delivery." : "No container shipments have been created yet."} />}
  </article>;
}

export function PurchasingDashboard({ dashboard, expenseReport, productsReport, selectedReport, selectedInvoiceStatus, selectedTab }: { dashboard: Dashboard; expenseReport: PurchasingExpensesReportData | null; productsReport: PurchasingProductsReportData | null; selectedReport?: string; selectedInvoiceStatus?: string; selectedTab?: string }) {
  type Tab = "vendors" | "purchase-orders" | "active-purchase-orders" | "containers" | "incoming-containers" | "agencies" | "invoices" | "reports";
  const initialTab: Tab = selectedTab === "agencies" || selectedTab === "purchase-orders" || selectedTab === "active-purchase-orders" || selectedTab === "containers" || selectedTab === "incoming-containers" || selectedTab === "invoices" || selectedTab === "reports" ? selectedTab : "vendors";
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = tabsRef.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !selected) return;
    const left = strip.scrollLeft + selected.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - selected.clientWidth) / 2;
    strip.scrollTo({ left, behavior: "auto" });
  }, [tab]);
  const [invoiceFilter, setInvoiceFilter] = useState<"all" | "open">(selectedInvoiceStatus === "open" ? "open" : "all");
  const activeOrders = dashboard.purchaseOrders.filter(isActivePurchaseOrder);
  const incomingContainers = dashboard.containers.filter(isIncomingContainer);
  const tabs: { id: Tab; label: string }[] = [
    { id: "vendors", label: "Vendors" },
    { id: "agencies", label: "Shipping & Customs Agencies" },
    { id: "purchase-orders", label: "Purchase Orders" },
    { id: "active-purchase-orders", label: "Active Purchase Orders" },
    { id: "containers", label: "Containers" },
    { id: "incoming-containers", label: "Incoming Containers" },
    { id: "invoices", label: "Invoices" },
    { id: "reports", label: "Reports" },
  ];
  return <section className="dashboard-panel">
    <section className="account-header"><div><span className="eyebrow">Supply Chain</span><h2>Purchasing Dashboard</h2><p>Manage vendors, purchase orders, container shipments, and purchasing performance.</p></div></section>
    <section className="metric-grid">
      <article className="metric"><span>Active Vendors</span><strong>{numberFormatter.format(dashboard.vendors.filter((vendor) => vendor.status === "active").length)}</strong></article>
      <article className="metric"><span>Draft Purchase Orders</span><strong>{numberFormatter.format(dashboard.purchaseOrders.filter((order) => order.status === "draft").length)}</strong></article>
      <article className="metric"><span>Active Purchase Orders</span><Link className="metric-link" href="/?module=purchasing&purchasing_tab=active-purchase-orders" onClick={() => setTab("active-purchase-orders")}>{numberFormatter.format(activeOrders.length)}</Link></article>
      <article className="metric"><span>Incoming Containers</span><Link className="metric-link" href="/?module=purchasing&purchasing_tab=incoming-containers" onClick={() => setTab("incoming-containers")}>{numberFormatter.format(incomingContainers.length)}</Link></article>
      <article className="metric"><span>Open Invoices</span><Link className="metric-link" href="/?module=purchasing&purchasing_tab=invoices&purchasing_invoice_status=open" onClick={() => { setInvoiceFilter("open"); setTab("invoices"); }}>{numberFormatter.format(dashboard.invoices.filter((invoice) => invoice.invoice_status === "open").length)}</Link></article>
    </section>
    <section className="tab-strip" ref={tabsRef}>{tabs.map((item) => item.id === "reports" ? <a aria-current={tab === "reports" ? "page" : undefined} href="/?module=purchasing&purchasing_tab=reports" key={item.id}>Reports</a> : <button aria-current={tab === item.id ? "page" : undefined} key={item.id} onClick={() => { if (item.id === "invoices") setInvoiceFilter("all"); setTab(item.id); }} type="button">{item.label}</button>)}</section>
    {tab === "vendors" ? <article className="data-section"><div className="section-title"><h3>Vendors</h3><div className="section-actions"><span>{dashboard.vendors.length}</span><Link className="small-action" href="/?module=add-vendor">Add Vendor</Link></div></div>{dashboard.vendors.length ? <div className="table-wrap"><table><thead><tr><th>Vendor No.</th><th>Vendor</th><th>Primary Contact</th><th>Email</th><th>Status</th></tr></thead><tbody>{dashboard.vendors.map((vendor) => <tr key={vendor.id}><td>{vendor.vendor_number}</td><td><Link className="text-action" href={`/?module=vendor&vendor=${vendor.id}`}>{vendor.name}</Link></td><td>{vendor.contact_name ?? "Not set"}</td><td>{vendor.email ?? "Not set"}</td><td><StatusBadge tone={vendor.status === "active" ? "good" : "neutral"} value={vendor.status} /></td></tr>)}</tbody></table></div> : <EmptyState text="No vendors have been added yet." />}</article> : null}
    {tab === "purchase-orders" ? <PurchaseOrdersSection orders={dashboard.purchaseOrders} /> : null}
    {tab === "active-purchase-orders" ? <PurchaseOrdersSection orders={activeOrders} showCreate={false} title="Active Purchase Orders" /> : null}
    {tab === "containers" ? <ContainersSection containers={dashboard.containers} /> : null}
    {tab === "incoming-containers" ? <ContainersSection containers={incomingContainers} showCreate={false} title="Incoming Containers" /> : null}
    {tab === "agencies" ? <section className="stacked-sections"><AgencySection agencies={dashboard.agencies} businessType="shipping" title="Shipping Agencies" /><AgencySection agencies={dashboard.agencies} businessType="customs_broker" title="Customs Broker Agencies" /></section> : null}
    {tab === "invoices" ? <InvoiceList invoices={dashboard.invoices.filter((invoice) => invoiceFilter === "open" ? invoice.invoice_status === "open" : true)} /> : null}
    {tab === "reports" ? <section className="purchasing-reports"><nav aria-label="Purchasing reports" className="tab-strip tab-strip--nested"><a aria-current={selectedReport === "products" ? undefined : "page"} href="/?module=purchasing&purchasing_tab=reports&purchasing_report=expenses">Purchasing Expenses</a><a aria-current={selectedReport === "products" ? "page" : undefined} href="/?module=purchasing&purchasing_tab=reports&purchasing_report=products">Products Purchased</a></nav>{selectedReport === "products" ? productsReport ? <PurchasingProductsReport report={productsReport} /> : null : expenseReport ? <PurchasingExpensesReport report={expenseReport} /> : null}</section> : null}
  </section>;
}
