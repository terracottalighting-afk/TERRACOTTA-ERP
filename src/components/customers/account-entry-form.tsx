"use client";

import { AccountSalesFields, type CoverageLoader } from "./account-sales-fields";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ErpForm, ErpFormActions } from "@/components/ui/erp-form";
import { ErpFieldError } from "@/components/ui/erp-field-error";

export type AccountSaveResult =
  | { customerId: string; error?: undefined }
  | { error: string; field?: string; customerId?: string };

type Control = HTMLInputElement | HTMLSelectElement;
type Issue = { control: Control; message: string };

function validate(control: Control) {
  if (!control.willValidate) return "";
  if (control.validity.badInput) return control.validationMessage;
  if (control.required && !control.value.trim()) {
    return control instanceof HTMLSelectElement ? "Select an option." : "This field is required.";
  }
  return control.validationMessage;
}

function reveal(target: HTMLElement) {
  const details = target.closest("details");
  if (details) details.open = true;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center" });
}

export function AccountEntryForm({ accountsHref, children, saveAction, territoryOptions, loadCoverageAction }: {
  territoryOptions: { id: string; name: string }[];
  loadCoverageAction: CoverageLoader;
  accountsHref: string;
  children: ReactNode;
  saveAction: (data: FormData) => Promise<AccountSaveResult>;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const locked = useRef(false);
  const saved = useRef(false);
  const [location, setLocation] = useState({ eligible: true, zip: "" });
  const [pending, setPending] = useState(false);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [failure, setFailure] = useState<{ error: string; customerId?: string }>();

  useEffect(() => {
    const form = formRef.current!;
    const snapshot = () => JSON.stringify([...new FormData(form)]);
    const initial = snapshot();
    const dirty = () => !saved.current && (snapshot() !== initial ||
      Array.from(form.querySelectorAll("input")).some(input => input.validity.badInput));
    const discard = () => !dirty() || window.confirm("Leave Create Account and discard unsaved changes?");
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]");
      if (link && !link.download && (!link.target || link.target === "_self") && !discard()) event.preventDefault();
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!dirty()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const onHistory = (event: NavigateEvent) => {
      if (event.navigationType === "traverse" && event.destination.sameDocument && event.cancelable && !discard()) event.preventDefault();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    window.navigation?.addEventListener("navigate", onHistory);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
      window.navigation?.removeEventListener("navigate", onHistory);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    setFailure(undefined);
    const invalid = Array.from(form.querySelectorAll<Control>("input, select"))
      .map(control => ({ control, message: validate(control) }))
      .filter(issue => issue.message);
    setIssues(invalid);
    if (invalid.length) {
      requestAnimationFrame(() => reveal(invalid[0].control));
      return;
    }
    locked.current = true;
    setPending(true);
    try {
      const result = await saveAction(new FormData(form));
      if (result.error === undefined) {
        saved.current = true;
        router.push("/?customer=" + encodeURIComponent(result.customerId));
        return;
      }
      locked.current = !!result.customerId;
      const field = result.field && form.elements.namedItem(result.field);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
        setIssues([{ control: field, message: result.error }]);
        requestAnimationFrame(() => reveal(field));
      } else {
        setFailure(result);
      }
    } catch {
      locked.current = false;
      setFailure({ error: "Could not confirm the save. Check Accounts before retrying." });
    } finally {
      if (!saved.current) setPending(false);
    }
  }

  useEffect(() => {
    if (failure && alertRef.current) reveal(alertRef.current);
  }, [failure]);

  return (
    <ErpForm ref={formRef} noValidate method="post"
      onSubmit={submit} aria-busy={pending} inert={pending}
      onFocus={event => {
        const target = event.target;
        if (target.closest("fieldset") && target.getBoundingClientRect().bottom > window.innerHeight - 80) {
          target.scrollIntoView({ block: "center" });
        }
      }}
      onChange={event => {
        const changed = event.target as EventTarget;
        if ((changed instanceof HTMLInputElement || changed instanceof HTMLSelectElement) &&
            ["is_shipping_address", "is_showroom", "postal_code", "country_code"].includes(changed.name)) {
          const data = new FormData(event.currentTarget);
          const postal = String(data.get("postal_code") ?? "").trim();
          setLocation({
            eligible: data.has("is_shipping_address") || data.has("is_showroom"),
            zip: data.get("country_code") === "USA" ? postal : "",
          });
        }
        const sharing = changed instanceof HTMLInputElement && changed.name === "billing_same_as_main" && changed.checked;
        const termsChanged = changed instanceof HTMLSelectElement && changed.name === "payment_terms";
        if (issues.length) setIssues(current => current.filter(({ control }) =>
          !(sharing && control.name.startsWith("billing_contact_")) &&
          !(termsChanged && (control.name === "payment_days" || control.name === "credit_limit")) &&
          control !== changed && control.isConnected && !!validate(control)));
      }}>
      {children}
      <AccountSalesFields {...location} territories={territoryOptions} loadCoverageAction={loadCoverageAction} />
      {issues.map(issue => <ErpFieldError key={issue.control.name} {...issue} />)}
      {failure && <div className="form-alert" role="alert" tabIndex={-1} ref={alertRef}>
        {failure.customerId && <>Account created, but some details could not be saved.{" "}
          <Link href={"/?customer=" + encodeURIComponent(failure.customerId)}>Review account</Link>. </>}
        {failure.error}
      </div>}
      <ErpFormActions
        submitLabel={pending ? "Creating…" : "Create Account"}
        disabled={pending || !!failure?.customerId}
        cancelHref={accountsHref}
      />
    </ErpForm>
  );
}
