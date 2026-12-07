"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { EmptyState, StatusBadge } from "@/components/ui";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";
import { PrimaryShowroomRegistrationTab } from "@/components/customers/primary-showroom-registration-pages";
import { PrimaryShowroomPerformanceResults } from "@/components/customers/primary-showroom-performance-results";
import { dateLabel, label, money, numberFormatter } from "@/lib/formatters";
import { showroomPerformanceType, type ShowroomPerformance, type ShowroomPerformanceType } from "@/lib/primary-showroom-performance";
import { requiredDisplaysState } from "@/lib/primary-showroom-requirements";

type Display = {
  counts_toward_primary_showroom: boolean;
  customer_po_number_snapshot: string | null;
  display_discount_percent_snapshot: number | null;
  display_shipped_date_snapshot: string | null;
  display_status: string;
  id: string;
  minimum_floor_through_date: string | null;
  off_floor_date: string | null;
  product_name_snapshot: string | null;
  replacement_required: boolean;
  sku_snapshot: string;
};

type Snapshot = {
  display_count: number;
  id: string;
  snapshot_date: string;
  snapshot_name: string;
};

type Registration = { created_at: string; documentCount: number; id: string; imageCount: number; purpose: string; registration_name: string; };

export function PrimaryShowroomDashboardTabs({
  createSnapshotAction,
  createSnapshotHref,
  deleteSnapshotAction,
  customerId,
  customerName,
  locationName,
  locationAddress,
  addDisplayHref,
  importFromPoHref,
  initialTab,
  profileEditHref,
  primaryShowroomContactEditHref,
  measuresEditHref,
  displays,
  enrollmentId,
  profile,
  performance,
  performanceType,
  registrationHref,
  registrations,
  snapshots,
}: {
  createSnapshotAction: (formData: FormData) => void | Promise<void>;
  createSnapshotHref: string;
  deleteSnapshotAction: (formData: FormData) => void | Promise<void>;
  customerId: string;
  customerName: string;
  locationName: string;
  locationAddress: string;
  addDisplayHref: string;
  importFromPoHref: string;
  initialTab?: "profile" | "displays" | "history" | "registration" | "performance";
  profileEditHref: string;
  primaryShowroomContactEditHref: string;
  measuresEditHref: string;
  displays: Display[];
  enrollmentId: string;
  profile: {
    address: string;
    approvedDate: string | null;
    currentDisplayCount: number;
    enrollmentDate: string;
    expirationDate: string | null;
    lastReviewDate: string | null;
    locationEditHref: string;
    nextReviewDate: string | null;
    pendingRenewDate: string | null;
    minimumAnnualSalesTarget: number | null;
    primaryShowroomContact: {
      email: string | null;
      id: string;
      name: string;
      phone: string | null;
      title: string | null;
    } | null;
    requiredDisplayCount: number;
    requiredDisplayCountConfigured: boolean | null;
    programStatus: string;
    salesCoverage: {
      agency_name: string | null;
      sales_rep_name: string | null;
    } | null;
  };
  performance: ShowroomPerformance;
  performanceType?: string;
  registrationHref: string;
  registrations: Registration[];
  snapshots: Snapshot[];
}) {
  const [activeTab, setActiveTab] = useState<"profile" | "displays" | "history" | "registration" | "performance">(initialTab ?? "profile");
  const [historyTab, setHistoryTab] = useState<"current" | "snapshots">("current");
  const [skuFilter, setSkuFilter] = useState("");
  const [poFilter, setPoFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [performanceTab, setPerformanceTab] = useState<ShowroomPerformanceType>(() => showroomPerformanceType(performanceType));
  const exportHref = `/?${new URLSearchParams({
    module: "primary-showroom-performance-report", customer: customerId, primary_showroom: enrollmentId,
    primary_showroom_performance_from: performance.startDate, primary_showroom_performance_to: performance.endDate,
    primary_showroom_performance_type: performanceTab,
  })}`;

  const filteredDisplays = useMemo(() => displays.filter((display) => {
    const matchesSku = !skuFilter || display.sku_snapshot.toLowerCase().includes(skuFilter.toLowerCase());
    const matchesPo = !poFilter || (display.customer_po_number_snapshot ?? "").toLowerCase().includes(poFilter.toLowerCase());
    const matchesStatus = statusFilter === "all" || display.display_status === statusFilter;
    return matchesSku && matchesPo && matchesStatus;
  }), [displays, poFilter, skuFilter, statusFilter]);
  const currentDisplays = displays.filter((display) => display.display_status === "active" && display.counts_toward_primary_showroom);
  const displayRequirement = requiredDisplaysState(profile.requiredDisplayCount, profile.requiredDisplayCountConfigured);
  const displayActions = <div className="primary-showroom-display-actions">
    <Link className="small-action" href={addDisplayHref}>Add a Display</Link>
    <Link className="secondary-action secondary-action--light" href={importFromPoHref}>Import from PO</Link>
  </div>;

  const displayTable = (rows: Display[], editable = false) => rows.length === 0 ? (
    <EmptyState text="No display items match this view." />
  ) : (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>SKU</th><th>Name</th><th>Original PO</th><th>Discount</th><th>Shipped Date</th><th>Mature Date</th><th>Status</th><th>Sold / Off Date</th><th>Replace</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((display) => (
            <tr key={display.id}>
              <td>{editable ? <Link className="text-action" href={`/?module=edit-primary-showroom-display&customer=${customerId}&primary_showroom=${enrollmentId}&primary_showroom_display=${display.id}&primary_showroom_tab=${activeTab}`}>{display.sku_snapshot}</Link> : display.sku_snapshot}</td>
              <td>{display.product_name_snapshot ?? "Display item"}</td>
              <td>{display.customer_po_number_snapshot ?? "Not set"}</td>
              <td>{display.display_discount_percent_snapshot === null ? "Not set" : `${display.display_discount_percent_snapshot}%`}</td>
              <td>{dateLabel(display.display_shipped_date_snapshot)}</td>
              <td>{dateLabel(display.minimum_floor_through_date)}</td>
              <td><StatusBadge tone={display.display_status === "active" ? "good" : "neutral"} value={display.display_status === "active" ? "On floor" : "Off floor"} /></td>
              <td>{dateLabel(display.off_floor_date)}</td>
              <td>{display.replacement_required ? "Yes" : "No"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <section className="tab-strip primary-showroom-tabs" aria-label="Primary showroom sections">
        <button aria-current={activeTab === "profile" ? "page" : undefined} onClick={() => setActiveTab("profile")} type="button">Profile</button>
        <button aria-current={activeTab === "displays" ? "page" : undefined} onClick={() => setActiveTab("displays")} type="button">Displays</button>
        <button aria-current={activeTab === "history" ? "page" : undefined} onClick={() => setActiveTab("history")} type="button">Current &amp; History</button>
        <button aria-current={activeTab === "registration" ? "page" : undefined} onClick={() => setActiveTab("registration")} type="button">Registration / Renewal</button>
        <button aria-current={activeTab === "performance" ? "page" : undefined} onClick={() => setActiveTab("performance")} type="button">Performance</button>
      </section>

      {activeTab === "profile" ? (
        <section className="detail-grid">
          <article className="info-panel">
            <div className="panel-title-row"><h3>Showroom Profile</h3><Link className="text-action" href={profileEditHref}>Edit</Link></div>
            <dl>
              <div><dt>Customer location address</dt><dd>{profile.address || "Not set"}<Link className="text-action primary-showroom-location-link" href={profile.locationEditHref}>Edit Location</Link></dd></div>
              <div><dt>Initial Enrollment Date</dt><dd>{dateLabel(profile.enrollmentDate)}</dd></div>
              <div><dt>Program Approval Date</dt><dd>{profile.approvedDate ? dateLabel(profile.approvedDate) : "No approval date recorded"}</dd></div>
              <div><dt>Last Review Date</dt><dd>{dateLabel(profile.lastReviewDate)}</dd></div>
              <div><dt>Next Review Date</dt><dd>{dateLabel(profile.nextReviewDate)}</dd></div>
              <div><dt>Membership Expiration</dt><dd>{dateLabel(profile.expirationDate)}</dd></div>
            </dl>
            {profile.programStatus === "pending" ? <p className="field-help">New enrollments start Pending. This enrollment has no recorded reason for remaining Pending. Adding documents, displays, or program measures does not change the saved program status.</p> : null}
          </article>
          <article className="info-panel">
            <div className="panel-title-row"><h3>Program Measures</h3><Link className="text-action" href={measuresEditHref}>Edit</Link></div>
            <dl>
              <div><dt>Current Displays on Floor</dt><dd>{numberFormatter.format(profile.currentDisplayCount)}</dd></div>
              <div><dt>Required Displays</dt><dd>{displayRequirement === "unset" ? "Not set" : displayRequirement === "unconfirmed" ? "0 saved (setup unconfirmed)" : profile.requiredDisplayCount === 0 ? "0 (no displays required)" : numberFormatter.format(profile.requiredDisplayCount)}</dd></div>
              <div><dt>Minimum Annual Sales Target</dt><dd>{profile.minimumAnnualSalesTarget === null ? "Not set" : `${money(profile.minimumAnnualSalesTarget)}${profile.minimumAnnualSalesTarget === 0 ? " (no minimum)" : ""}`}</dd></div>
            </dl>
          </article>
          <article className="info-panel">
            <div className="panel-title-row"><h3>Primary Showroom Contact</h3><Link className="text-action" href={primaryShowroomContactEditHref}>Edit</Link></div>
            {profile.primaryShowroomContact ? (
              <dl>
                <div><dt>Name</dt><dd>{profile.primaryShowroomContact.name}</dd></div>
                <div><dt>Title</dt><dd>{profile.primaryShowroomContact.title ?? "Not set"}</dd></div>
                <div><dt>Email</dt><dd>{profile.primaryShowroomContact.email ?? "Not set"}</dd></div>
                <div><dt>Phone</dt><dd>{profile.primaryShowroomContact.phone ?? "Not set"}</dd></div>
              </dl>
            ) : <EmptyState text="No location contact is marked Primary Showroom Contact." />}
          </article>
          <article className="info-panel">
            <h3>Sales Coverage</h3>
            <dl>
              <div><dt>Sales Agency</dt><dd>{profile.salesCoverage?.agency_name ?? "Not assigned"}</dd></div>
              <div><dt>Sales Rep</dt><dd>{profile.salesCoverage?.sales_rep_name ?? "Not assigned"}</dd></div>
            </dl>
          </article>
        </section>
      ) : null}

      {activeTab === "displays" ? (
        <article className="data-section primary-showroom-displays">
          <div className="section-title">
            <h3>Display Items ({numberFormatter.format(displays.length)})</h3>
            {displays.length ? displayActions : null}
          </div>
          {displays.length ? <>
            <div className="filter-grid">
              <label>SKU<input onChange={(event) => setSkuFilter(event.target.value)} placeholder="Search SKU" value={skuFilter} /></label>
              <label>PO #<input onChange={(event) => setPoFilter(event.target.value)} placeholder="Search PO number" value={poFilter} /></label>
              <label>Status
                <select onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
                  <option value="all">All statuses</option>
                  <option value="active">On floor</option>
                  <option value="sold">Sold</option>
                  <option value="swapped">Swapped</option>
                  <option value="removed">Removed</option>
                  <option value="needs_refresh">Needs refresh</option>
                  <option value="expired">Expired</option>
                </select>
              </label>
            </div>
            {displayTable(filteredDisplays, true)}
          </> : <div className="primary-showroom-displays-empty">
            <p>No displays are recorded for this showroom. Add an item manually or import displays from a customer PO.</p>
            {displayActions}
          </div>}
        </article>
      ) : null}

      {activeTab === "history" ? (
        <>
          <section className="tab-strip tab-strip--nested" aria-label="Primary showroom history sections">
            <button aria-current={historyTab === "current" ? "page" : undefined} onClick={() => setHistoryTab("current")} type="button">Current</button>
            <button aria-current={historyTab === "snapshots" ? "page" : undefined} onClick={() => setHistoryTab("snapshots")} type="button">Snapshots</button>
          </section>
          {historyTab === "current" ? (
            <article className="data-section">
              <div className="section-title">
                <div><h3>Current Floor Displays</h3><p>Shows the on-floor items that currently count toward this showroom. A snapshot saves a dated copy of this list and count, along with the showroom contact and sales coverage.</p></div>
                <Link className="small-action" href={createSnapshotHref}>Create a Snapshot</Link>
              </div>
              {currentDisplays.length ? displayTable(currentDisplays) : <div className="showroom-history-empty">
                <EmptyState text={displays.length ? "No on-floor displays currently count toward this showroom. Review item status and counting settings in Displays." : "No displays have been added. Add or import an item in Displays to build the counted floor set."} />
                <button className="secondary-action secondary-action--light" onClick={() => setActiveTab("displays")} type="button">Go to Displays</button>
              </div>}
            </article>
          ) : (
            <article className="data-section">
              <div className="section-title"><div><h3>Snapshots</h3><p>Dated records of the counted floor set, showroom contact, and sales coverage when each snapshot was saved.</p></div><span>{snapshots.length}</span></div>
              {snapshots.length === 0 ? <div className="showroom-history-empty"><EmptyState text="No display snapshots have been saved yet." /><button className="secondary-action secondary-action--light" onClick={() => setHistoryTab("current")} type="button">Review Current Floor Displays</button></div> : <div className="table-wrap"><table><thead><tr><th>Snapshot Name</th><th>Snapshot Date</th><th>Counted Displays</th><th>Actions</th></tr></thead><tbody>{snapshots.map((snapshot) => <tr key={snapshot.id}><td><Link className="record-link" href={`/?module=primary-showroom-snapshot&customer=${customerId}&primary_showroom=${enrollmentId}&primary_showroom_snapshot=${snapshot.id}`}>{snapshot.snapshot_name}</Link></td><td>{dateLabel(snapshot.snapshot_date)}</td><td>{numberFormatter.format(snapshot.display_count)}</td><td><form action={deleteSnapshotAction}><input name="customer_id" type="hidden" value={customerId} /><input name="enrollment_id" type="hidden" value={enrollmentId} /><input name="snapshot_id" type="hidden" value={snapshot.id} /><ConfirmRemoveButton message={`Remove snapshot “${snapshot.snapshot_name}”? Its saved display list will also be permanently removed.`} /></form></td></tr>)}</tbody></table></div>}
            </article>
          )}
        </>
      ) : null}

      {activeTab === "registration" ? <PrimaryShowroomRegistrationTab addHref={registrationHref} customerId={customerId} enrollment={profile} enrollmentId={enrollmentId} registrations={registrations} /> : null}

      {activeTab === "performance" ? <>
        <section className="tab-strip tab-strip--nested" aria-label="Primary showroom performance sections">
          <button aria-current={performanceTab === "total" ? "page" : undefined} onClick={() => setPerformanceTab("total")} type="button">Total Sales</button>
          <button aria-current={performanceTab === "itemized" ? "page" : undefined} onClick={() => setPerformanceTab("itemized")} type="button">Itemized Report</button>
        </section>
        <form className="primary-showroom-performance-filter" method="get">
          <input name="module" type="hidden" value="primary-showroom" />
          <input name="customer" type="hidden" value={customerId} />
          <input name="primary_showroom" type="hidden" value={enrollmentId} />
          <input name="primary_showroom_tab" type="hidden" value="performance" />
          <input name="primary_showroom_performance_type" type="hidden" value={performanceTab} />
          <label>From<input defaultValue={performance.startDate} name="primary_showroom_performance_from" required type="date" /></label>
          <label>To<input defaultValue={performance.endDate} name="primary_showroom_performance_to" required type="date" /></label>
          <button className="secondary-action" type="submit">Run Report</button>
          {performance.error ? null : <Link className="text-action" href={exportHref}>Export Report</Link>}
        </form>
        <PrimaryShowroomPerformanceResults customerName={customerName} locationName={locationName} locationAddress={locationAddress} performance={performance} reportType={performanceTab} />
      </> : null}
    </>
  );
}
