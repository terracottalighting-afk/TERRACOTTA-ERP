"use client";

import { ErpSectionTitle } from "@/components/ui/erp-section-title";
import { useState } from "react";

function readMainContact(form: HTMLFormElement) {
  const data = new FormData(form);
  const value = (key: string) => String(data.get("main_location_contact_" + key) ?? "").trim();
  return { name: value("name"), email: value("email"), phone: value("phone") };
}

export function AccountContactFields({ showRoles }: { showRoles: boolean }) {
  const [shared, setShared] = useState(false);
  const [contact, setContact] = useState({ name: "", email: "", phone: "" });

  return (
    <>
      <fieldset className="contact-fields" onChange={event => {
          if (shared) setContact(readMainContact(event.currentTarget.form!));
        }}>
        <legend><ErpSectionTitle title="Main Location Contact" help="Additional contacts can be added from the Contacts tab after saving." /></legend>
        <div className="form-grid">
          <label>
            Contact Name
            <input name="main_location_contact_name" required />
          </label>
          <label>
            Title
            <input name="main_location_contact_title" />
          </label>
          <label>
            Department
            <input name="main_location_contact_department" />
          </label>
          <label>
            Email
            <input name="main_location_contact_email" required type="email" />
          </label>
          <label>
            Phone
            <input name="main_location_contact_phone" required />
          </label>
          <label>
            Mobile
            <input name="main_location_contact_mobile" />
          </label>
          <details className="contact-designations" open={showRoles}>
            <summary>Contact roles (optional)</summary>
            <div className="checkbox-cluster">
              <label className="checkbox-label">
                <input name="main_contact_is_purchasing" type="checkbox" />
                Purchasing Contact
              </label>
              <label className="checkbox-label">
                <input
                  name="main_contact_is_warehouse_receiver"
                  type="checkbox"
                />
                Warehouse receiver
              </label>
              <label className="checkbox-label">
                <input
                  name="main_contact_is_showroom_floor_sales"
                  type="checkbox"
                />
                Showroom floor sales
              </label>
              <label className="checkbox-label">
                <input
                  name="main_contact_is_showroom_manager"
                  type="checkbox"
                />
                Showroom manager
              </label>
            </div>
          </details>
        </div>
      </fieldset>

      <fieldset className="contact-fields">
        <legend className="billing-header">
          <ErpSectionTitle title="Billing Contact" help="Used for invoices and accounts receivable emails." />
          <label className="checkbox-label">
            <input type="checkbox" name="billing_same_as_main" checked={shared}
              onChange={event => {
                setShared(event.target.checked);
                if (event.target.checked) setContact(readMainContact(event.target.form!));
              }}
            />
            Same as Main Location Contact
          </label>
        </legend>
        {shared && (
          <dl className="billing-summary">
            <div><dt>Contact Name</dt><dd>{contact.name || "—"}</dd></div>
            <div><dt>Email</dt><dd>{contact.email || "—"}</dd></div>
            <div><dt>Phone</dt><dd>{contact.phone || "—"}</dd></div>
          </dl>
        )}
        <div hidden={shared}>
          <div className="form-grid">
            <label>
              Contact Name
              <input disabled={shared} name="billing_contact_name" required />
            </label>
            <label>
              Title
              <input disabled={shared} name="billing_contact_title" />
            </label>
            <label>
              Department
              <input
                disabled={shared}
                defaultValue="Accounting"
                name="billing_contact_department"
              />
            </label>
            <label>
              Email
              <input disabled={shared} name="billing_contact_email" required type="email" />
            </label>
            <label>
              Phone
              <input disabled={shared} name="billing_contact_phone" required />
            </label>
            <label>
              Mobile
              <input disabled={shared} name="billing_contact_mobile" />
            </label>
          </div>
        </div>
      </fieldset>
    </>
  );
}
