import Link from "next/link";

import { ModulePlaceholder, StatusBadge } from "@/components/ui";
import { PrimaryShowroomDashboardTabs } from "@/components/customers/primary-showroom-dashboard-tabs";
import { PrimaryShowroomBreadcrumb } from "@/components/customers/primary-showroom-breadcrumb";
import { customerPrimaryShowroomsHref } from "@/lib/primary-showroom-navigation";
import { addressSnapshotLines, label } from "@/lib/formatters";
import type { ShowroomPerformance } from "@/lib/primary-showroom-performance";

type CustomerName = { name: string };

type PrimaryShowroomDashboard = {
  displays: {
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
  }[];
  enrollment: {
    approved_date: string | null;
    current_display_count: number;
    enrollment_date: string;
    expiration_date: string | null;
    last_review_date: string | null;
    next_review_date: string | null;
    pending_renew_date: string | null;
    minimum_annual_sales_target: number | null;
    program_status: string;
    required_display_count: number;
    required_display_count_configured: boolean | null;
  };
  location: {
    address_line_1: string | null;
    address_line_2: string | null;
    city: string | null;
    country: string | null;
    id: string;
    location_name: string;
    postal_code: string | null;
    state_province: string | null;
  };
  performance: ShowroomPerformance;
  registrations: {
    created_at: string;
    documentCount: number;
    id: string;
    imageCount: number;
    purpose: string;
    registration_name: string;
  }[];
  snapshots: {
    display_count: number;
    id: string;
    snapshot_date: string;
    snapshot_name: string;
  }[];
  primaryShowroomContact: {
    email: string | null;
    id: string;
    name: string;
    phone: string | null;
    title: string | null;
  } | null;
  salesCoverage: {
    agency_name: string | null;
    sales_rep_name: string | null;
  } | null;
};

export async function PrimaryShowroomDashboardPage({
  customerId,
  enrollmentId,
  createSnapshotAction,
  deleteSnapshotAction,
  initialTab,
  performanceType,
  loadCustomer,
  loadPrimaryShowroomDashboard,
}: {
  customerId?: string;
  enrollmentId?: string;
  createSnapshotAction: (formData: FormData) => void | Promise<void>;
  deleteSnapshotAction: (formData: FormData) => void | Promise<void>;
  initialTab?: "profile" | "displays" | "history" | "registration" | "performance";
  performanceType?: string;
  loadCustomer: (customerId: string) => Promise<CustomerName>;
  loadPrimaryShowroomDashboard: (customerId: string, enrollmentId: string) => Promise<PrimaryShowroomDashboard>;
}) {
  if (!customerId || !enrollmentId) {
    return <ModulePlaceholder moduleName="Primary Showroom page requires a selected showroom" />;
  }

  const [customer, dashboard] = await Promise.all([
    loadCustomer(customerId),
    loadPrimaryShowroomDashboard(customerId, enrollmentId),
  ]);
  const address = addressSnapshotLines({ ...dashboard.location, location_name: null }).join(", ");
  const locationEditHref = `/?module=edit-location&customer=${customerId}&location=${dashboard.location.id}`;

  return (<div className="primary-showroom-page">
    <div className="primary-showroom-navigation">
      <PrimaryShowroomBreadcrumb customerId={customerId} customerName={customer.name} showroomName={dashboard.location.location_name} />
      <Link className="text-action primary-showroom-back" href={customerPrimaryShowroomsHref(customerId)}>Back to Primary Showrooms</Link>
    </div>
    <section className="dashboard-panel primary-showroom-detail">
      <header className="record-hero primary-showroom-detail-header">
        <div>
          <span className="primary-showroom-identity-label">Showroom</span>
          <div className="header-line">
            <h1>
              <Link
                className="record-link"
                href={`/?module=view-location&customer=${customerId}&location=${dashboard.location.id}&location_tab=profile`}
              >
                {dashboard.location.location_name}
              </Link>
            </h1>
            <StatusBadge tone={dashboard.enrollment.program_status === "active" ? "good" : "warn"} value={`Program status: ${label(dashboard.enrollment.program_status)}`} />
          </div>
          <dl className="primary-showroom-identity">
            <div><dt>Customer account</dt><dd><Link className="text-action" href={`/?customer=${customerId}`}>{customer.name}</Link></dd></div>
          </dl>
        </div>
      </header>

      <PrimaryShowroomDashboardTabs
        addDisplayHref={`/?module=primary-showroom-display-add&customer=${customerId}&primary_showroom=${enrollmentId}`}
        createSnapshotAction={createSnapshotAction}
        createSnapshotHref={`/?module=primary-showroom-snapshot-create&customer=${customerId}&primary_showroom=${enrollmentId}`}
        customerId={customerId}
        customerName={customer.name}
        displays={dashboard.displays}
        deleteSnapshotAction={deleteSnapshotAction}
        enrollmentId={enrollmentId}
        importFromPoHref={`/?module=primary-showroom-display-import&customer=${customerId}&primary_showroom=${enrollmentId}`}
        initialTab={initialTab}
        key={`${enrollmentId}:${initialTab ?? "profile"}:${dashboard.performance.startDate}:${dashboard.performance.endDate}:${performanceType ?? "total"}`}
        locationName={dashboard.location.location_name}
        locationAddress={address}
        profile={{
          address,
          approvedDate: dashboard.enrollment.approved_date,
          currentDisplayCount: dashboard.enrollment.current_display_count,
          enrollmentDate: dashboard.enrollment.enrollment_date,
          expirationDate: dashboard.enrollment.expiration_date,
          lastReviewDate: dashboard.enrollment.last_review_date,
          locationEditHref,
          nextReviewDate: dashboard.enrollment.next_review_date,
          pendingRenewDate: dashboard.enrollment.pending_renew_date,
          minimumAnnualSalesTarget: dashboard.enrollment.minimum_annual_sales_target,
          primaryShowroomContact: dashboard.primaryShowroomContact,
          programStatus: dashboard.enrollment.program_status,
          requiredDisplayCount: dashboard.enrollment.required_display_count,
          requiredDisplayCountConfigured: dashboard.enrollment.required_display_count_configured,
          salesCoverage: dashboard.salesCoverage,
        }}
        profileEditHref={`/?module=edit-primary-showroom&customer=${customerId}&primary_showroom=${enrollmentId}&primary_showroom_section=profile`}
        performance={dashboard.performance}
        performanceType={performanceType}
        registrationHref={`/?module=primary-showroom-registration-add&customer=${customerId}&primary_showroom=${enrollmentId}`}
        registrations={dashboard.registrations}
        measuresEditHref={`/?module=edit-primary-showroom&customer=${customerId}&primary_showroom=${enrollmentId}&primary_showroom_section=measures`}
        primaryShowroomContactEditHref={
          dashboard.primaryShowroomContact
            ? `/?module=edit-contact&customer=${customerId}&contact=${dashboard.primaryShowroomContact.id}&primary_showroom=${enrollmentId}`
            : `/?module=view-location&customer=${customerId}&location=${dashboard.location.id}&location_tab=contacts`
        }
        snapshots={dashboard.snapshots}
      />
    </section>
  </div>);
}
