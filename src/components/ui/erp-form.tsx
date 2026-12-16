import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ErpSectionTitle } from "./erp-section-title";

export function ErpFormPage({ title, description, backHref, backLabel, className = "", children }: {
  title: string;
  description?: string;
  backHref: string;
  backLabel: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`erp-form-page ${className}`.trim()}>
      <section className="erp-form-header">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        <Link className="secondary-action secondary-action--light" href={backHref}>
          {backLabel}
        </Link>
      </section>
      {children}
    </section>
  );
}

// Keep the native form API, including React 19 ref and server action support.
// Successful editor actions redirect. Validation failures stay on the mounted draft.
export type ErpEditorAction = (data: FormData) => void | Promise<void | { error: string }>;

export function ErpForm({ className = "", ...props }: ComponentProps<"form">) {
  return <form className={`customer-form dashboard-panel ${className}`.trim()} {...props} />;
}

export function ErpFormSection({ title, help, children, ...props }: ComponentProps<"fieldset"> & {
  title: string;
  help?: string;
}) {
  return (
    <fieldset {...props}>
      <legend>{help ? <ErpSectionTitle title={title} help={help} /> : title}</legend>
      {children}
    </fieldset>
  );
}

export function ErpFormGrid({ columns = 2, className = "", ...props }: ComponentProps<"div"> & {
  columns?: 2 | 3 | 4;
}) {
  return <div className={`form-grid ${className}`.trim()} data-columns={columns} {...props} />;
}

export function ErpCheckbox({ label, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  return (
    <label className="checkbox-label">
      <input {...props} type="checkbox" />
      {label}
    </label>
  );
}

export function ErpRequiredKey() {
  return (
    <small className="erp-required-key">
      <span aria-hidden="true">*</span> Required field
    </small>
  );
}

export function ErpFormActions({ submitLabel, cancelHref, disabled = false }: {
  submitLabel: string;
  cancelHref: string;
  disabled?: boolean;
}) {
  return (
    <div className="form-actions erp-form-actions">
      <button type="submit" className="primary-action" disabled={disabled}>{submitLabel}</button>
      <Link className="secondary-action secondary-action--light" href={cancelHref}>Cancel</Link>
    </div>
  );
}
