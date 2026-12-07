import Link from "next/link";

import { ModulePlaceholder } from "@/components/ui";
import { PrimaryShowroomBreadcrumb } from "@/components/customers/primary-showroom-breadcrumb";
import { primaryShowroomDashboardUrl, showroomLocationEditHref } from "@/lib/primary-showroom-navigation";
import { requiredDisplaysState } from "@/lib/primary-showroom-requirements";
import { addressSnapshotLines } from "@/lib/formatters";
import { ShowroomLocationEditLink } from "@/components/customers/showroom-location-edit-link";

type PrimaryShowroomForEdit = {
  enrollment: {
    current_display_count: number;
    enrollment_date: string;
    expiration_date: string | null;
    last_review_date: string | null;
    next_review_date: string | null;
    minimum_annual_sales_target: number | null;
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
};

export async function EditPrimaryShowroomForm({
  customerId,
  enrollmentId,
  error,
  loadCustomer,
  loadPrimaryShowroom,
  locationUpdated,
  saveAction,
  section,
}: {
  customerId?: string;
  enrollmentId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<{ name: string }>;
  loadPrimaryShowroom: (customerId: string, enrollmentId: string) => Promise<PrimaryShowroomForEdit>;
  locationUpdated?: boolean;
  saveAction: (formData: FormData) => void | Promise<void>;
  section?: string;
}) {
  if (!customerId || !enrollmentId) {
    return <ModulePlaceholder moduleName="Primary Showroom editing requires a selected showroom" />;
  }

  const [customer, showroom] = await Promise.all([loadCustomer(customerId), loadPrimaryShowroom(customerId, enrollmentId)]);
  const editMeasures = section === "measures";
  const title = editMeasures ? "Edit Program Measures" : "Edit Showroom Profile";
  const dashboardHref = primaryShowroomDashboardUrl(customerId, enrollmentId, "profile");
  const displayRequirement = requiredDisplaysState(showroom.enrollment.required_display_count, showroom.enrollment.required_display_count_configured);
  const address = addressSnapshotLines({ ...showroom.location, location_name: null });
  const formId = "primary-showroom-profile-form";
  const locationEditHref = showroomLocationEditHref(customerId, showroom.location.id, enrollmentId);

  return (<div className="primary-showroom-page">
    <PrimaryShowroomBreadcrumb customerId={customerId} customerName={customer.name} showroomName={showroom.location.location_name} editor={{ title, returnHref: dashboardHref }} />
    <section className="dashboard-panel customer-account-editor primary-showroom-editor">
      <header className="record-hero customer-account-editor-header">
        <div>
          <h1>{title}</h1>
          <dl className="primary-showroom-identity">
            <div><dt>Showroom</dt><dd>{showroom.location.location_name}</dd></div>
            <div><dt>Customer account</dt><dd>{customer.name}</dd></div>
          </dl>
        </div>
      </header>

      {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}
      {!editMeasures && locationUpdated ? <p className="form-success showroom-location-notice" role="status">Location changes saved.</p> : null}

      {!editMeasures ? <section className="info-panel primary-showroom-linked-location" aria-labelledby="showroom-location-address">
        <div className="panel-title-row">
          <h2 id="showroom-location-address">Customer location address</h2>
          <ShowroomLocationEditLink href={locationEditHref} formId={formId} />
        </div>
        <address>{address.length ? address.map((line, index) => <div key={index}>{line}</div>) : "No address saved for this location."}</address>
      </section> : null}

      <form action={saveAction} className="customer-form customer-account-editor-form" id={formId}>
        <input name="customer_id" type="hidden" value={customerId} />
        <input name="enrollment_id" type="hidden" value={enrollmentId} />
        <input name="section" type="hidden" value={editMeasures ? "measures" : "profile"} />
        {editMeasures ? (
          <fieldset>
            <legend>Program Measures</legend>
            <div className="form-grid">
              <label>Current Displays on Floor<input defaultValue={showroom.enrollment.current_display_count} min="0" name="current_display_count" required type="number" /></label>
              <label>Required Displays<input aria-describedby="required-displays-help" defaultValue={displayRequirement === "configured" ? showroom.enrollment.required_display_count : ""} min="0" name="required_display_count" type="number" /><small className="field-help" id="required-displays-help">Leave blank if the requirement is unset. Enter 0 to specify no required displays.</small></label>
              <label>Minimum Annual Sales Target<input aria-describedby="sales-target-help" defaultValue={showroom.enrollment.minimum_annual_sales_target ?? ""} min="0" name="minimum_annual_sales_target" step="0.01" type="number" /><small className="field-help" id="sales-target-help">Leave blank if the target is unset. Enter 0 to specify no minimum.</small></label>
            </div>
          </fieldset>
        ) : (
          <fieldset>
            <legend>Enrollment and review dates</legend>
            <div className="form-grid primary-showroom-review-dates">
              <label>Initial Enrollment Date<input defaultValue={showroom.enrollment.enrollment_date} name="enrollment_date" required type="date" /></label>
              <div>
                <label>Last Review Date<input aria-describedby="showroom-last-review-help" defaultValue={showroom.enrollment.last_review_date ?? ""} name="last_review_date" type="date" /></label>
                <small className="field-help" id="showroom-last-review-help">When the most recent showroom review was completed.</small>
              </div>
              <div>
                <label>Next Review Date<input aria-describedby="showroom-next-review-help" defaultValue={showroom.enrollment.next_review_date ?? ""} name="next_review_date" type="date" /></label>
                <small className="field-help" id="showroom-next-review-help">When the next showroom review is scheduled. Leave blank if none is planned.</small>
              </div>
              <div>
                <label>Membership Expiration<input aria-describedby="showroom-expiration-help" defaultValue={showroom.enrollment.expiration_date ?? ""} name="expiration_date" type="date" /></label>
                <small className="field-help" id="showroom-expiration-help">When the current program membership ends.</small>
              </div>
            </div>
          </fieldset>
        )}
        <div className="form-actions">
          <button className="primary-action" type="submit">Save Changes</button>
          <Link className="secondary-action secondary-action--light" href={dashboardHref}>Cancel</Link>
        </div>
      </form>
    </section>
  </div>);
}
