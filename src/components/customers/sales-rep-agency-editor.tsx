import Link from "next/link";

import { AgencyHeader } from "@/components/customers/agency-header";
import { StateProvinceAutocomplete } from "@/components/customers/state-province-autocomplete";
import { ModulePlaceholder } from "@/components/ui";
import type { AgencyEditSection } from "@/lib/agency-editor";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/supabase";

type Agency = Pick<Database["public"]["Tables"]["sales_rep_agency"]["Row"],
  "id" | "name" | "agency_code" | "main_contact_name" | "email" | "phone" |
  "commission_default_percent" | "status" | "notes"> & {
    address_line_1: string | null;
    address_line_2: string | null;
    city: string | null;
    state_province: string | null;
    postal_code: string | null;
  };
type FormAction = (formData: FormData) => void | Promise<void>;

function AgencyProfileFields({ agency }: { agency?: Agency }) {
  const name = <label>Agency Name<input defaultValue={agency?.name ?? ""} name="name" required /></label>;
  const mainContact = <label>Main Contact<input defaultValue={agency?.main_contact_name ?? ""} name="main_contact_name" /></label>;
  const email = <label>Email<input defaultValue={agency?.email ?? ""} name="email" type="email" /></label>;
  const phone = <label>Phone<input defaultValue={agency?.phone ?? ""} name="phone" /></label>;
  const commission = <label>Default Commission (%)<input defaultValue={agency?.commission_default_percent ?? 0} min="0" name="commission_default_percent" step="0.01" type="number" /></label>;
  const notes = <textarea defaultValue={agency?.notes ?? ""} id="agency-profile-notes" name="notes" rows={3} />;

  if (agency) {
    return (
      <>
        <fieldset>
          <legend>Agency identity</legend>
          <div className="form-grid">
            {name}
            <label>Agency Code<input defaultValue={agency.agency_code} readOnly /></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Main contact</legend>
          <div className="form-grid agency-contact-fields">
            {mainContact}
            {email}
            {phone}
          </div>
        </fieldset>
        <fieldset>
          <legend>Settings</legend>
          <div className="form-grid">
            {commission}
            <label>
              <span id="agency-profile-status-label">Status</span>
              <select aria-labelledby="agency-profile-status-label" defaultValue={agency.status} name="status">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend><label htmlFor="agency-profile-notes">Notes</label></legend>
          <div className="form-grid agency-notes-field">{notes}</div>
        </fieldset>
      </>
    );
  }

  return (
    <fieldset>
      <legend>Agency Profile</legend>
      <div className="form-grid">
        <p className="fieldset-note form-grid-span">Agency Code will be generated automatically from the agency name when you save.</p>
        {name}
        {mainContact}
        {email}
        {phone}
        {commission}
        <label className="form-grid-span">Notes{notes}</label>
      </div>
    </fieldset>
  );
}

function AgencyAddressFields({ agency }: { agency?: Agency }) {
  return (
    <fieldset>
      <legend>Agency Address</legend>
      <div className="form-grid">
        <label className="form-grid-span">Address Line 1<input defaultValue={agency?.address_line_1 ?? ""} name="address_line_1" /></label>
        <label className="form-grid-span">Address Line 2<input defaultValue={agency?.address_line_2 ?? ""} name="address_line_2" /></label>
        <label>City<input defaultValue={agency?.city ?? ""} name="city" /></label>
        <StateProvinceAutocomplete defaultValue={agency?.state_province ?? ""} />
        <label>ZIP / Postal Code<input defaultValue={agency?.postal_code ?? ""} name="postal_code" /></label>
      </div>
    </fieldset>
  );
}

export async function SalesRepAgencyEditor({ agencyId, createAction, error, saveAction, section }: {
  agencyId?: string;
  createAction: FormAction;
  error?: string;
  saveAction: FormAction;
  section: AgencyEditSection;
}) {
  const supabase = createSupabaseUntypedAdminClient();
  if (agencyId) {
    const { data, error: agencyError } = await supabase.from("sales_rep_agency")
      .select("id, address_line_1, address_line_2, agency_code, city, commission_default_percent, email, main_contact_name, name, notes, phone, postal_code, state_province, status")
      .eq("id", agencyId)
      .maybeSingle();
    if (agencyError) throw new Error(agencyError.message);
    if (!data) return <ModulePlaceholder moduleName="Sales Rep Agency not found" />;
    const agency = data as Agency;

    const isAddress = section === "address";
    const cancelUrl = new URLSearchParams({ module: "sales-rep-agency", agency: agency.id, agency_tab: "profile" });
    return (
      <>
        <AgencyHeader agency={agency} title={isAddress ? "Edit Agency Address" : "Edit Agency Profile"} />
        <section className="dashboard-panel sales-rep-agency-editor">
          {error ? <div className="form-alert" role="alert">{error}</div> : null}
          <form action={saveAction} className="customer-form sales-rep-agency-edit-form" key={section}>
            <input name="agency_id" type="hidden" value={agency.id} />
            {isAddress ? <AgencyAddressFields agency={agency} /> : <AgencyProfileFields agency={agency} />}
            <div className="form-actions">
              <button className="primary-action" type="submit">{isAddress ? "Save Address" : "Save Profile"}</button>
              <Link className="secondary-action secondary-action--light" href={"/?" + cancelUrl.toString()}>Cancel</Link>
            </div>
          </form>
        </section>
      </>
    );
  }

  const { data: territories, error: territoriesError } = await supabase.from("territory")
    .select("id, territory_code, name, description").eq("status", "active").order("name");
  if (territoriesError) throw new Error(territoriesError.message);
  const cancelUrl = "/?module=sales-rep-agencies";
  return (
    <section className="dashboard-panel">
      <section className="form-header">
        <div>
          <span className="eyebrow">Sales Coverage</span>
          <h2>Create Agency</h2>
          <p>Create a sales rep agency, then assign the territories it covers.</p>
        </div>
        <Link className="secondary-action secondary-action--light" href={cancelUrl}>Cancel</Link>
      </section>
      {error ? <div className="form-alert" role="alert">{error}</div> : null}
      <form action={createAction} className="customer-form">
        <AgencyProfileFields />
        <AgencyAddressFields />
        <fieldset>
          <legend>Assigned Territories</legend>
          <p className="fieldset-note">Select the reusable base territories this agency covers. Individual reps can later receive a subset of them.</p>
          <div className="territory-assignment-grid">
            {(territories ?? []).map((territory) => (
              <label className="checkbox-label" key={territory.id}>
                <input name="territory_ids" type="checkbox" value={territory.id} />
                <span><strong>{territory.name}</strong><small>{territory.territory_code}{territory.description ? " - " + territory.description : ""}</small></span>
              </label>
            ))}
          </div>
          {!territories?.length ? <p className="fieldset-note">No active territories are available to assign.</p> : null}
        </fieldset>
        <div className="form-actions">
          <button className="primary-action" type="submit">Create Agency</button>
          <Link className="secondary-action secondary-action--light" href={cancelUrl}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}
