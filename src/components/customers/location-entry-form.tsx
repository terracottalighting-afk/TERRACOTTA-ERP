"use client";

import { useUnsavedChanges } from "@/components/ui/use-unsaved-changes";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ErpFieldError } from "@/components/ui/erp-field-error";
import { ErpForm, ErpFormActions } from "@/components/ui/erp-form";

type Failure = { error: string; field?: string; created?: boolean };
export type LocationSaveAction = (data: FormData, inlineErrors: true) => Promise<Failure | void>;
type Issue = { control: HTMLInputElement | HTMLSelectElement; message: string };

function validate(form: HTMLFormElement) {
  const issues: Issue[] = [];
  for (const control of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")) {
    if (!control.willValidate) continue;
    if (control.required && !control.value.trim()) {
      issues.push({ control, message: "Location name is required." });
    } else if (!control.validity.valid) {
      issues.push({ control, message: control.validationMessage });
    }
  }
  return issues;
}

export function LocationEntryForm({ children, error, locationsHref, saveAction }: {
  children: ReactNode;
  error?: string;
  locationsHref: string;
  saveAction: LocationSaveAction;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const locked = useRef(false);
  const [pending, startTransition] = useTransition();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [failure, setFailure] = useState<Failure | undefined>(() => error
    ? { error: error === "missing_required" ? "Location name is required." : error }
    : undefined);
  const needsFocus = useRef(false);

  useUnsavedChanges(formRef, locked, "Discard unsaved location changes?");

  useEffect(() => {
    if (!needsFocus.current || pending) return;
    const target = issues[0]?.control ?? alertRef.current;
    if (!target) return;
    needsFocus.current = false;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  }, [issues, pending, failure]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const invalid = validate(form);
    setFailure(undefined);
    setIssues(invalid);
    needsFocus.current = invalid.length > 0;
    if (invalid.length) return;

    locked.current = true;
    const data = new FormData(form);
    startTransition(async () => {
      try {
        const result = await saveAction(data, true);
        if (!result) return; // Successful saves redirect to Locations.
        // Coverage and showroom enrollment run after the insert. Never repeat that insert.
        locked.current = !!result.created;
        const control = result.field && form.elements.namedItem(result.field);
        if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) {
          setIssues([{ control, message: result.error }]);
        } else {
          setFailure(result);
        }
      } catch (cause) {
        unstable_rethrow(cause);
        locked.current = false;
        setFailure({ error: "Could not confirm the save. Check Locations before retrying." });
      }
      needsFocus.current = true;
    });
  }

  return (
    <ErpForm ref={formRef} method="post" noValidate onSubmit={submit} aria-busy={pending} inert={pending}
      onFocus={event => {
        const target = event.target;
        if (target.closest("fieldset") && target.getBoundingClientRect().bottom > window.innerHeight - 80) {
          target.scrollIntoView({ block: "center" });
        }
      }}
      onChange={event => {
        const changed: EventTarget = event.target;
        if (issues.length) setIssues(current => current.filter(({ control }) =>
          control !== changed && !(changed instanceof HTMLInputElement &&
            changed.name === "is_shipping_address" && control.name === "is_default_ship_to")));
      }}>
      {children}
      {issues.map(issue => <ErpFieldError key={issue.control.name} {...issue} />)}
      {failure && (
        <div ref={alertRef} className="form-alert" role="alert" tabIndex={-1}>
          {failure.error}
          {failure.created && <> <a href={locationsHref}>Review Locations</a></>}
        </div>
      )}
      <ErpFormActions submitLabel={pending ? "Adding…" : "Add Location"}
        disabled={pending || failure?.created} cancelHref={locationsHref} />
    </ErpForm>
  );
}
