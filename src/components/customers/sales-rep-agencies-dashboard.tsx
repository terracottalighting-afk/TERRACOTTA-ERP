"use client";

import Link from "next/link";
import { Fragment, useId, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";

import { AgencyServerListPagination, type AgencyPage } from "@/components/customers/agency-list-pagination";
import { StatusBadge } from "@/components/ui";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";
import { SalesRepAgencyStatusControl } from "@/components/customers/sales-rep-agency-status-control";
import type { PendingCommissionInvoice } from "@/lib/agency-commission";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

type Agency = {
  agency_code: string;
  commission_default_percent: number;
  email: string | null;
  id: string;
  main_contact_name: string | null;
  name: string;
  pendingInvoices: PendingCommissionInvoice[];
  status: "active" | "inactive";
};

type SalesRep = {
  agency: { id: string; name: string } | null;
  email: string | null;
  id: string;
  name: string;
  phone: string | null;
  role_title: string | null;
  status: "active" | "inactive";
};

type DashboardView = "active" | "inactive" | "sales-reps";

export function SalesRepAgenciesDashboard({
  agencies,
  counts,
  page,
  pageSize,
  view,
  removeSalesRepAction,
  salesReps,
  updateAgencyStatusAction,
}: {
  agencies: Agency[];
  counts: Record<DashboardView, number>;
  page: AgencyPage;
  pageSize: number;
  view: DashboardView;
  removeSalesRepAction?: (formData: FormData) => void | Promise<void>;
  salesReps: SalesRep[];
  updateAgencyStatusAction?: (formData: FormData) => void | Promise<void>;
}) {
  const panelId = useId();
  const showManagement = Boolean(removeSalesRepAction && updateAgencyStatusAction);
  const router = useRouter();
  const [expandedAgencies, setExpandedAgencies] = useState<string[]>([]);
  const views = [
    { id: "active", label: "Active Agencies" },
    { id: "inactive", label: "Inactive Agencies" },
    { id: "sales-reps", label: "Individual Sales Reps" },
  ] as const;
  const pageParams = { module: "sales-rep-agencies", agency_directory_view: view };

  function selectView(nextView: DashboardView) {
    if (nextView === view) return;
    const query = new URLSearchParams({ ...pageParams, agency_directory_view: nextView, agency_page_size: String(pageSize) });
    router.push("/?" + query.toString());
  }

  function handleTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = views.findIndex((item) => item.id === view);
    let nextIndex: number;
    switch (event.key) {
      case "ArrowLeft": nextIndex = (index + views.length - 1) % views.length; break;
      case "ArrowRight": nextIndex = (index + 1) % views.length; break;
      case "Home": nextIndex = 0; break;
      case "End": nextIndex = views.length - 1; break;
      default: return;
    }
    event.preventDefault();
    selectView(views[nextIndex].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  return (
    <section className="dashboard-panel sales-rep-agencies-dashboard">
      <div className="agency-directory-toolbar">
        <div
          aria-label="Sales coverage view"
          className="metric-grid agency-directory-tabs"
          onKeyDown={handleTabKey}
          role="tablist"
        >
          {views.map((item) => (
            <button
              aria-controls={panelId}
              aria-selected={view === item.id}
              className="metric agency-directory-tab"
              id={`${panelId}-${item.id}`}
              key={item.id}
              onClick={() => selectView(item.id)}
              role="tab"
              tabIndex={view === item.id ? 0 : -1}
              type="button"
            >
              <span className="agency-directory-tab-label">{item.label}</span>
              <strong className="accounts-type-count">{counts[item.id]}</strong>
              {view === item.id ? <span aria-hidden="true" className="agency-directory-selected">✓ Selected</span> : null}
            </button>
          ))}
        </div>
        {view === "active" && showManagement ? (
          <Link className="primary-action" href="/?module=sales-rep-agency-edit">Create Agency</Link>
        ) : null}
      </div>

      <div aria-labelledby={`${panelId}-${view}`} className="table-wrap agency-directory-results" id={panelId} role="tabpanel" tabIndex={0}>
        {view === "sales-reps" ? (
          <table className="data-table agency-directory-table agency-directory-table--reps">
            <thead>
              <tr>
                <th>Sales Rep</th>
                <th>Agency</th>
                <th>Role / Title</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Status</th>
                {showManagement && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {salesReps.map((salesRep) => (
                <tr key={salesRep.id}>
                  <td>
                    {showManagement ? <Link
                      className="record-link"
                      href={`/?module=sales-rep&rep=${salesRep.id}`}
                    >
                      {salesRep.name}
                    </Link> : salesRep.name}
                  </td>
                  <td>
                    {salesRep.agency ? showManagement ? (
                      <Link
                        className="record-link"
                        href={`/?module=sales-rep-agency&agency=${salesRep.agency.id}`}
                      >
                        {salesRep.agency.name}
                      </Link>
                    ) : salesRep.agency.name : (
                      "Independent"
                    )}
                  </td>
                  <td>{salesRep.role_title ?? "Not set"}</td>
                  <td>{salesRep.email ?? "Not set"}</td>
                  <td>{salesRep.phone ?? "Not set"}</td>
                  <td>
                    <StatusBadge
                      tone={salesRep.status === "active" ? "good" : "warn"}
                      value={salesRep.status === "active" ? "Active" : "Inactive"}
                    />
                  </td>
                  {removeSalesRepAction && <td>
                    {salesRep.agency ? <form action={removeSalesRepAction}><input name="agency_id" type="hidden" value={salesRep.agency.id} /><input name="sales_rep_id" type="hidden" value={salesRep.id} /><ConfirmRemoveButton label="Remove from Agency" message="This removes the sales rep from their agency and clears their sub-territory coverage. The Sales Rep record will remain in the system." variant="text" /></form> : "-"}
                  </td>}
                </tr>
              ))}
              {!salesReps.length ? (
                <tr>
                  <td colSpan={showManagement ? 7 : 6}>No sales reps have been configured.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        ) : (
          <table className="data-table agency-directory-table agency-directory-table--agencies" role="table">
            <thead>
              <tr role="row">
                <th role="columnheader" scope="col">Agency</th>
                <th role="columnheader" scope="col">Code</th>
                <th role="columnheader" scope="col">Main Contact</th>
                <th role="columnheader" scope="col">Email</th>
                {showManagement && <><th role="columnheader" scope="col" className="agency-commission">Default Commission</th>
                <th role="columnheader" scope="col">Pending Commission</th></>}
                <th role="columnheader" scope="col">Status</th>
                {showManagement && <th role="columnheader" scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {agencies.map((agency) => {
                const count = agency.pendingInvoices.length;
                const total = currency.format(agency.pendingInvoices.reduce((sum, invoice) => sum + invoice.commissionPayableCents, 0) / 100);
                const expanded = count > 0 && expandedAgencies.includes(agency.id);
                const detailsId = `${panelId}-pending-${agency.id}`;
                const summary = <><strong>{total}</strong><small>{count} {count === 1 ? "invoice" : "invoices"}</small></>;
                return (
                  <Fragment key={agency.id}>
                    <tr className="agency-directory-row" role="row">
                      <td className="agency-directory-name" role="cell">
                        {showManagement ? <Link
                          className="record-link"
                          href={`/?module=sales-rep-agency&agency=${agency.id}`}
                        >
                          {agency.name}
                        </Link> : agency.name}
                      </td>
                      <td data-label="Code" role="cell">{agency.agency_code}</td>
                      <td data-label="Main Contact" role="cell">{agency.main_contact_name ?? "-"}</td>
                      <td data-label="Email" role="cell">{agency.email ?? "-"}</td>
                      {showManagement && <><td className="agency-commission" data-label="Default Commission" role="cell">{agency.commission_default_percent}%</td>
                      <td data-label="Pending Commission" role="cell">
                        {count ? <button
                          aria-controls={detailsId}
                          aria-expanded={expanded}
                          aria-label={`Pending commission for ${agency.name}, ${total} across ${count} ${count === 1 ? "invoice" : "invoices"}`}
                          className="text-action agency-pending-summary"
                          onClick={() => setExpandedAgencies((ids) => expanded ? ids.filter((id) => id !== agency.id) : [...ids, agency.id])}
                          type="button"
                        >
                          {summary}<span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
                        </button> : <span className="agency-pending-summary">{summary}</span>}
                      </td></>}
                      <td data-label="Status" role="cell">
                        <StatusBadge
                          tone={agency.status === "active" ? "good" : "warn"}
                          value={agency.status === "active" ? "Active" : "Inactive"}
                        />
                      </td>
                      {updateAgencyStatusAction && <td className="agency-status-action" data-label="Actions" role="cell">
                        <SalesRepAgencyStatusControl agencyId={agency.id} agencyName={agency.name} status={agency.status} updateAction={updateAgencyStatusAction} />
                      </td>}
                    </tr>
                    {showManagement && count ? <tr className="agency-pending-row" hidden={!expanded} id={detailsId} role="row">
                      <td colSpan={8} role="cell">
                        {expanded ? <table aria-label={`Pending commission invoices for ${agency.name}`} className="data-table agency-pending-invoices">
                          <thead><tr>
                            <th scope="col">Invoice</th><th scope="col">Customer</th>
                            <th scope="col">Invoice Amount</th><th scope="col">Commission Payable</th>
                          </tr></thead>
                          <tbody>{agency.pendingInvoices.map((invoice) => <tr key={invoice.id}>
                            <td><Link className="record-link" href={`/?module=invoice-document&invoice=${invoice.id}`}>{invoice.number}</Link></td>
                            <td>{invoice.customer}</td>
                            <td>{currency.format(invoice.invoiceAmount)}</td>
                            <td>{currency.format(invoice.commissionPayableCents / 100)}</td>
                          </tr>)}</tbody>
                        </table> : null}
                      </td>
                    </tr> : null}
                  </Fragment>
                );
              })}
              {!agencies.length ? (
                <tr>
                  <td colSpan={showManagement ? 8 : 5}>No {view} sales rep agencies have been configured.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        )}
      </div>
      <AgencyServerListPagination noun={view === "sales-reps" ? "sales reps" : "agencies"} page={page} pageSize={pageSize} params={pageParams} />
    </section>
  );
}
