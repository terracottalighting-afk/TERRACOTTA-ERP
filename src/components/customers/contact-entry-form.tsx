"use client";

import { useUnsavedChanges } from "@/components/ui/use-unsaved-changes";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ErpFieldError } from "@/components/ui/erp-field-error";
import {
  ErpCheckbox, ErpForm, ErpFormActions, ErpFormGrid, ErpFormPage, ErpFormSection, ErpRequiredKey,
} from "@/components/ui/erp-form";
import { primaryShowroomDashboardUrl } from "@/lib/primary-showroom-navigation";
import type { ContactRoleFlags } from "./contact-role-badges";

export type Contact = ContactRoleFlags & {
  customer_location_id?: string | null;
  department: string | null;
  email: string | null;
  fax?: string | null;
  is_active?: boolean;
  mobile?: string | null;
  name: string;
  phone?: string | null;
  title: string | null;
};

export type ContactLocationOption = { id: string; location_name: string };
export type ContactSaveAction = (data: FormData, inlineErrors: true) => Promise<{ error: string } | void>;

const roles = [
  ["is_primary", "Primary contact"],
  ["is_purchasing_contact", "Purchasing contact"],
  ["is_billing_contact", "Billing contact"],
  ["is_warehouse_receiver", "Warehouse receiver"],
  ["is_showroom_floor_sales", "Showroom floor sales"],
  ["is_showroom_manager", "Showroom manager"],
  ["is_primary_showroom_contact", "Primary Showroom Contact"],
] as const;

type Props = {
  customerId: string;
  customerName: string;
  locations: ContactLocationOption[];
  error?: string;
  saveAction: ContactSaveAction;
} & (
  | { contact: Contact; contactId: string; showroomEnrollmentId?: string }
  | { contact?: never; contactId?: never; showroomEnrollmentId?: never }
);

type Errors = Record<string, string>;

function contactError(error: string): Errors {
  if (error === "missing_required") return { name: "Contact name is required." };
  if (error.includes("customer_contact_email_format_check")) return { email: "Enter a valid email address." };
  if (error.includes("customer_contact_one_primary_showroom_contact_per_location")) {
    return { customer_location_id: "This location already has a Primary Showroom Contact." };
  }
  if (error.includes("Primary Showroom Contact must be assigned")) return { customer_location_id: error };
  return { general: error };
}

function validate(form: HTMLFormElement) {
  const errors: Errors = {};
  for (const field of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")) {
    if (!field.willValidate) continue;
    if (field.required && !field.value.trim()) {
      errors[field.name] = field.name === "name" ? "Contact name is required."
        : "Select a location for the Primary Showroom Contact.";
    } else if (!field.validity.valid) {
      errors[field.name] = field.validationMessage;
    }
  }
  return errors;
}

export function ContactEntryForm({
  customerId, customerName, locations, contact, contactId, showroomEnrollmentId, saveAction, error,
}: Props) {
  const backHref = showroomEnrollmentId
    ? primaryShowroomDashboardUrl(customerId, showroomEnrollmentId, "profile")
    : `/?customer=${encodeURIComponent(customerId)}&tab=overview&overview_section=contacts#contacts`;
  const [form, setForm] = useState<HTMLFormElement | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const locked = useRef(false);
  const [pending, startTransition] = useTransition();
  const [showroom, setShowroom] = useState(!!contact?.is_primary_showroom_contact);
  const [errors, setErrors] = useState<Errors>(() => error ? contactError(error) : {});
  const focusError = useRef(!!error);

  useEffect(() => {
    if (!form || !focusError.current || pending) return;
    focusError.current = false;
    const target = form.elements.namedItem(Object.keys(errors)[0]) ?? alertRef.current;
    if (target instanceof HTMLElement) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center" });
    }
  }, [form, errors, pending]);

  useUnsavedChanges(form, locked, "Discard unsaved contact changes?");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const invalid = validate(form);
    focusError.current = !!Object.keys(invalid).length;
    setErrors(invalid);
    if (focusError.current) return;

    const data = new FormData(form);
    locked.current = true;
    startTransition(async () => {
      try {
        const result = await saveAction(data, true);
        if (!result) return; // Successful actions redirect to the originating record.
        setErrors(contactError(result.error));
      } catch (cause) {
        unstable_rethrow(cause);
        setErrors({ general: "Could not confirm the save. Check the customer’s contacts before retrying." });
      }
      locked.current = false;
      focusError.current = true;
    });
  }

  return (
    <ErpFormPage className="contact-entry" title={contact ? "Edit Contact" : "Add Contact"}
      description={contact ? `${contact.name} · ${customerName}` : customerName}
      backLabel={showroomEnrollmentId ? "Back to Showroom" : "Back to Contacts"} backHref={backHref}>
      <ErpForm ref={setForm} noValidate method="post" onSubmit={submit} aria-busy={pending}
        onFocus={event => {
          const target = event.target;
          if (target.closest("fieldset") && target.getBoundingClientRect().bottom > window.innerHeight - 80) {
            target.scrollIntoView({ block: "center" });
          }
        }}
        onChange={event => {
          const field = event.target;
          if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
          setErrors(previous => {
            const next = { ...previous };
            delete next[field.name];
            if (field.name === "is_primary_showroom_contact") delete next.customer_location_id;
            return next;
          });
        }}>
        <input type="hidden" name="customer_id" value={customerId} />
        {contact && <input type="hidden" name="contact_id" value={contactId} />}
        {showroomEnrollmentId && <input type="hidden" name="primary_showroom" value={showroomEnrollmentId} />}
        <ErpRequiredKey />
        <ErpFormSection title="Contact Information" inert={pending}>
          <ErpFormGrid className="contact-details">
            <label>Contact Name<input name="name" defaultValue={contact?.name} required /></label>
            <label>Title<input name="title" defaultValue={contact?.title ?? ""} /></label>
            <label>Department<input name="department" defaultValue={contact?.department ?? ""} /></label>
            <label>Email<input name="email" type="email" defaultValue={contact?.email ?? ""} /></label>
            <label>Phone<input name="phone" defaultValue={contact?.phone ?? ""} /></label>
            <label>Mobile<input name="mobile" defaultValue={contact?.mobile ?? ""} /></label>
            <label>Location
              <select name="customer_location_id" defaultValue={contact?.customer_location_id ?? ""} required={showroom}>
                <option value="">Account-level contact</option>
                {locations.map(location => <option key={location.id} value={location.id}>{location.location_name}</option>)}
              </select>
            </label>
            <label>Fax<input name="fax" defaultValue={contact?.fax ?? ""} /></label>
            {contact && <label>Status
              <select name="status" defaultValue={contact.is_active === false ? "inactive" : "active"}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>}
          </ErpFormGrid>
        </ErpFormSection>
        <ErpFormSection title="Contact Roles" help="A Primary Showroom Contact must be assigned to a location." inert={pending}>
          <ErpFormGrid>
            <div className="checkbox-cluster">
              {roles.map(([name, label]) => (
                <ErpCheckbox key={name} name={name} label={label} defaultChecked={contact?.[name]}
                  onChange={name === "is_primary_showroom_contact" ? event => setShowroom(event.target.checked) : undefined} />
              ))}
            </div>
          </ErpFormGrid>
        </ErpFormSection>
        {Object.entries(errors).map(([name, message]) => {
          const control = form?.elements.namedItem(name);
          return (control instanceof HTMLInputElement || control instanceof HTMLSelectElement)
            ? <ErpFieldError key={name} control={control} message={message} />
            : <div key={name} ref={alertRef} className="form-alert" role="alert" tabIndex={-1}>{message}</div>;
        })}
        <ErpFormActions submitLabel={pending ? "Saving…" : contact ? "Save Changes" : "Create Contact"}
          disabled={pending} cancelHref={backHref} />
      </ErpForm>
    </ErpFormPage>
  );
}
