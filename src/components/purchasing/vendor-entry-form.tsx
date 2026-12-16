"use client";

import type { ErpEditorAction } from "@/components/ui/erp-form";
import { useUnsavedChanges } from "@/components/ui/use-unsaved-changes";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ErpFieldError } from "@/components/ui/erp-field-error";
import { ErpForm, ErpFormActions } from "@/components/ui/erp-form";
import { vendorPaymentTermsCurrency } from "@/lib/vendor-payment-terms";

type Control = HTMLInputElement | HTMLSelectElement;
type Issue = { control: Control; message: string };

function validate(form: HTMLFormElement) {
  const issues: Issue[] = [];
  for (const control of form.querySelectorAll<Control>("input, select")) {
    if (!control.willValidate) continue;
    if (control.name === "name" && !control.value.trim()) {
      issues.push({ control, message: "Vendor name is required." });
    } else if (control.name === "payment_terms" && vendorPaymentTermsCurrency(control.value)) {
      issues.push({ control, message: "Enter payment terms such as Net 30. Choose currency separately." });
    } else if (!control.validity.valid) {
      issues.push({ control, message: control.validationMessage });
    }
  }
  return issues;
}

export function VendorEntryForm({ children, returnHref, error, saveAction }: {
  children: ReactNode;
  returnHref: string;
  error?: string;
  saveAction: ErpEditorAction;
}) {
  const [pending, startTransition] = useTransition();
  const locked = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  useUnsavedChanges(formRef, locked);
  const alertRef = useRef<HTMLDivElement>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [failure, setFailure] = useState("");
  const message = failure || error;

  useEffect(() => {
    if (!pending) {
      locked.current = false;
      if (message) alertRef.current?.focus();
    }
  }, [pending, message]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || locked.current) return;
    const form = event.currentTarget;
    const invalid = validate(form);
    setIssues(invalid);
    setFailure("");
    if (invalid.length) {
      requestAnimationFrame(() => {
        invalid[0].control.focus();
        invalid[0].control.scrollIntoView({ block: "center" });
      });
      return;
    }

    locked.current = true;
    const data = new FormData(form);
    startTransition(async () => {
      try {
        const result = await saveAction(data);
        if (result) setFailure(result.error);
      } catch (cause) {
        unstable_rethrow(cause);
        setFailure("Could not confirm the save. Check Vendors before retrying.");
      }
    });
  }

  return (
    <ErpForm ref={formRef} method="post" noValidate onSubmit={submit} aria-busy={pending} inert={pending}
      onChange={event => {
        const changed: EventTarget = event.target;
        if (issues.length) setIssues(current => current.filter(issue => issue.control !== changed));
      }}
      onFocus={event => {
        const control = event.target;
        const bar = event.currentTarget.querySelector(".erp-form-actions");
        if (bar && control.closest("fieldset") && control.getBoundingClientRect().bottom > bar.getBoundingClientRect().top - 8) {
          control.scrollIntoView({ block: "center" });
        }
      }}>
      {children}
      {issues.map(issue => <ErpFieldError key={issue.control.name} {...issue} />)}
      {message && !pending && (
        <div ref={alertRef} role="alert" tabIndex={-1} className="form-alert">{message}</div>
      )}
      <ErpFormActions submitLabel={pending ? "Saving…" : "Save Vendor"} disabled={pending} cancelHref={returnHref} />
    </ErpForm>
  );
}
