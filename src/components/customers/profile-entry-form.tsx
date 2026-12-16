"use client";

import type { ErpEditorAction } from "@/components/ui/erp-form";
import { useUnsavedChanges } from "@/components/ui/use-unsaved-changes";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ErpFieldError } from "@/components/ui/erp-field-error";
import { ErpForm, ErpFormActions } from "@/components/ui/erp-form";

type Control = HTMLInputElement | HTMLSelectElement;
type Issue = { control: Control; message: string };

function validate(form: HTMLFormElement) {
  const issues: Issue[] = [];
  for (const control of form.querySelectorAll<Control>("input, select")) {
    if (!control.willValidate) continue;
    if (control.required && !control.value.trim()) {
      const label = control.labels?.[0]?.firstChild?.textContent?.trim() || "This field";
      issues.push({ control, message: label + " is required." });
    } else if (!control.validity.valid) {
      issues.push({ control, message: control.validationMessage });
    }
  }
  return issues;
}

export function ProfileEntryForm({ children, backHref, saveAction, error }: {
  children: ReactNode;
  backHref: string;
  saveAction: ErpEditorAction;
  error?: string;
}) {
  const [pending, startTransition] = useTransition();
  const locked = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  useUnsavedChanges(formRef, locked);
  const alertRef = useRef<HTMLDivElement>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [failure, setFailure] = useState("");
  const message = failure || (error === "missing_required"
    ? "Customer name, account type, and business type are required."
    : error);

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
      requestAnimationFrame(() => invalid[0].control.focus());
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
        setFailure("Could not confirm the save. Check the account before retrying.");
      }
    });
  }

  return (
    <ErpForm ref={formRef} method="post" noValidate onSubmit={submit} aria-busy={pending} inert={pending}
      onChange={event => {
        const changed: EventTarget = event.target;
        if (issues.length) setIssues(current => current.filter(issue => issue.control !== changed));
      }}>
      {children}
      {issues.map(issue => <ErpFieldError key={issue.control.name} {...issue} />)}
      {message && !pending && (
        <div ref={alertRef} role="alert" tabIndex={-1} className="form-alert">{message}</div>
      )}
      <ErpFormActions submitLabel={pending ? "Saving…" : "Save Changes"} disabled={pending} cancelHref={backHref} />
    </ErpForm>
  );
}
