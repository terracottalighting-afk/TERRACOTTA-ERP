"use client";

import type { ErpEditorAction } from "@/components/ui/erp-form";
import { useUnsavedChanges } from "@/components/ui/use-unsaved-changes";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ErpFieldError } from "./erp-field-error";
import { ErpForm, ErpFormGrid, ErpFormSection } from "./erp-form";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Issue = { control: Control; message: string };
type Props = {
  title: string;
  layout: "code" | "reason" | "carrier" | "months" | "report" | "aisle" | "description";
  children: ReactNode;
  saveAction: ErpEditorAction;
  submitLabel: string;
  cancel: string | (() => void);
  error?: string;
  errorField?: string | ((message: string) => string | undefined);
  extraAction?: ReactNode;
};

function validate(form: HTMLFormElement) {
  const issues: Issue[] = [];
  for (const control of form.querySelectorAll<Control>("input, select, textarea")) {
    if (!control.willValidate) continue;
    const value = control.value.trim();
    if (!control.validity.valid || (control.required && !value)) {
      issues.push({ control, message: control.validationMessage || "This field is required." });
    }
  }
  return issues;
}

export function CompactEditor({ title, layout, children, saveAction, submitLabel, cancel, error, errorField, extraAction }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const locked = useRef(false);
  const { canDiscard, markSaved } = useUnsavedChanges(form, locked);
  const [rejection, setRejection] = useState("");
  const embedded = typeof cancel === "function";
  const [pending, startTransition] = useTransition();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    if (pending) return;
    if (locked.current && !rejection && !failure && form.current) markSaved(form.current);
    locked.current = false;
  }, [pending, rejection, failure, markSaved]);

  // A dashboard URL error may belong to a different settings manager.
  const message = rejection || (!embedded ? error : undefined);
  const field = layout === "aisle" && /choose a zone/i.test(message ?? "") ? "warehouse_zone_id"
    : typeof errorField === "function" ? errorField(message ?? "") : errorField;
  useEffect(() => {
    if (!message || pending) return;
    const target = field && form.current?.querySelector<Control>(`[name="${field}"]:enabled:not([type=hidden])`);
    if (target) {
      setIssues([{ control: target, message }]);
      target.focus();
    } else {
      setFailure(message);
    }
  }, [message, field, pending]);

  useEffect(() => {
    if (failure && !pending) alert.current?.focus();
  }, [failure, pending]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || locked.current) return;
    const invalid = validate(event.currentTarget);
    setFailure("");
    setIssues(invalid);
    if (invalid.length) {
      requestAnimationFrame(() => invalid[0].control.focus());
      return;
    }
    locked.current = true;
    setRejection("");
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      try {
        const result = await saveAction(data);
        if (result) setRejection(result.error);
      } catch (cause) {
        unstable_rethrow(cause);
        setFailure("Could not confirm the save. Check the record before retrying.");
      }
    });
  }

  return (
    <div className={`erp-form-page compact-editor compact-${layout}`}>
      <ErpForm ref={form} method="post" noValidate onSubmit={submit} inert={pending} aria-busy={pending}
        onChange={event => {
          const changed: EventTarget = event.target;
          if (issues.length) setIssues(current => current.filter(issue => issue.control !== changed));
        }}>
        <ErpFormSection title={title}>
          <ErpFormGrid>{children}</ErpFormGrid>
          {issues.map(issue => <ErpFieldError key={issue.control.name} {...issue} />)}
          {failure && <div ref={alert} tabIndex={-1} className="form-alert" role="alert">{failure}</div>}
          <div className="form-actions erp-form-actions">
            <button className="primary-action" disabled={pending} type="submit">{pending ? "Saving…" : submitLabel}</button>
            {extraAction}
            {typeof cancel === "string"
              ? <Link href={cancel} className="secondary-action secondary-action--light">Cancel</Link>
              : <button className="secondary-action secondary-action--light" onClick={() => { if (canDiscard()) cancel(); }} type="button">Cancel</button>}
          </div>
        </ErpFormSection>
      </ErpForm>
    </div>
  );
}
