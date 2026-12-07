import Link from "next/link";

import { AgencyBreadcrumb } from "@/components/customers/agency-header";
import { ModulePlaceholder } from "@/components/ui";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type Agency = { id: string; name: string };
type SalesRep = { id: string; address_line_1: string | null; address_line_2: string | null; city: string | null; email: string | null; is_principal: boolean; name: string; notes: string | null; phone: string | null; postal_code: string | null; role_title: string | null; state_province: string | null; status: string };
type FormAction = (formData: FormData) => void | Promise<void>;

export async function SalesRepEditor({ agencyId, createAction, error, salesRepId, saveAction }: { agencyId?: string; createAction: FormAction; error?: string; salesRepId?: string; saveAction: FormAction }) {
  if (!agencyId) return <ModulePlaceholder moduleName="Add Sales Rep requires a selected agency" />;
  const supabase = createSupabaseUntypedAdminClient();
  const { data: agency, error: agencyError } = await supabase.from("sales_rep_agency").select("id, name").eq("id", agencyId).maybeSingle();
  if (agencyError) throw new Error(agencyError.message);
  if (!agency) return <ModulePlaceholder moduleName="Sales Rep Agency not found" />;
  const selectedAgency = agency as Agency;
  let salesRep: SalesRep | null = null;
  if (salesRepId) {
    const { data, error: salesRepError } = await supabase.from("sales_rep").select("id, address_line_1, address_line_2, city, email, is_principal, name, notes, phone, postal_code, role_title, state_province, status").eq("id", salesRepId).eq("sales_rep_agency_id", selectedAgency.id).maybeSingle();
    if (salesRepError) throw new Error(salesRepError.message);
    if (!data) return <ModulePlaceholder moduleName="Sales Rep not found" />;
    salesRep = data as SalesRep;
  }
  const isEditing = Boolean(salesRep);
  const returnUrl = salesRep
    ? `/?module=sales-rep&rep=${salesRep.id}`
    : `/?module=sales-rep-agency&agency=${selectedAgency.id}`;

  return (
    <>
      {!isEditing ? (
        <header className="workspace-header module-dashboard-header sales-rep-create-breadcrumb">
          <AgencyBreadcrumb agency={selectedAgency} section={{ href: `${returnUrl}&agency_tab=sales-reps`, label: "Sales Reps" }} title="Add Sales Rep" />
        </header>
      ) : null}
      <section className={isEditing ? "dashboard-panel" : "dashboard-panel sales-rep-agency-editor"}>
        {salesRep ? (
          <section className="form-header">
            <div><span className="eyebrow">Sales Coverage</span><h2>Edit {salesRep.name}</h2><p>{selectedAgency.name}</p></div>
            <Link className="secondary-action secondary-action--light" href={returnUrl}>Cancel</Link>
          </section>
        ) : (
          <header className="sales-rep-create-heading">
            <h1>Add Sales Rep</h1>
            <p>{selectedAgency.name}</p>
          </header>
        )}
        {error ? <div className="form-alert" role="alert">{decodeURIComponent(error)}</div> : null}
        <form action={isEditing ? saveAction : createAction} className={isEditing ? "customer-form" : "customer-form sales-rep-agency-edit-form"}>
          <input name="agency_id" type="hidden" value={selectedAgency.id} />
          {salesRep ? <input name="sales_rep_id" type="hidden" value={salesRep.id} /> : null}
          <fieldset>
            <legend>Sales Rep Profile</legend>
            <div className="form-grid">
              <label>Name<input defaultValue={salesRep?.name ?? ""} name="name" required /></label>
              <label>Role / Title<input defaultValue={salesRep?.role_title ?? ""} name="role_title" /></label>
              <label>Email<input defaultValue={salesRep?.email ?? ""} name="email" type="email" /></label>
              <label>Phone<input defaultValue={salesRep?.phone ?? ""} name="phone" /></label>
              <div className={isEditing ? undefined : "sales-rep-principal-field"}>
                <label className="checkbox-label">
                  <input aria-describedby="sales-rep-principal-help" defaultChecked={salesRep?.is_principal ?? false} name="is_principal" type="checkbox" />
                  <strong>Agency Principal</strong>
                </label>
                <p className="field-help" id="sales-rep-principal-help">Mark this rep as the agency principal.</p>
              </div>
              <label className={isEditing ? undefined : "sales-rep-notes-field"}>Notes<textarea defaultValue={salesRep?.notes ?? ""} name="notes" rows={3} /></label>
            </div>
          </fieldset>
          <fieldset>
            <legend>Sales Rep Address</legend>
            <div className="form-grid">
              <label className="form-grid-span">Address Line 1<input defaultValue={salesRep?.address_line_1 ?? ""} name="address_line_1" /></label>
              <label className="form-grid-span">Address Line 2<input defaultValue={salesRep?.address_line_2 ?? ""} name="address_line_2" /></label>
              <label>City<input defaultValue={salesRep?.city ?? ""} name="city" /></label>
              <label>State / Province<input defaultValue={salesRep?.state_province ?? ""} name="state_province" /></label>
              <label>ZIP / Postal Code<input defaultValue={salesRep?.postal_code ?? ""} name="postal_code" /></label>
              {salesRep ? <label>Status<select defaultValue={salesRep.status ?? "active"} name="status"><option value="active">Active</option><option value="inactive">Inactive</option></select></label> : null}
            </div>
          </fieldset>
          <div className="form-actions">
            <button className="primary-action" type="submit">{isEditing ? "Save Sales Rep Changes" : "Save Sales Rep"}</button>
            <Link className="secondary-action secondary-action--light" href={returnUrl}>Cancel</Link>
          </div>
        </form>
      </section>
    </>
  );
}
