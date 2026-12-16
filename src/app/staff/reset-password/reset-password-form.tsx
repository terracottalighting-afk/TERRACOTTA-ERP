"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const getToken = () => new URLSearchParams(window.location.hash.slice(1)).get("token_hash") ?? "";
const getServerToken = () => null;

export function StaffResetPasswordForm({ recovery }: { recovery: { requiresMfa: boolean; setup?: boolean } | null }) {
  const token = useSyncExternalStore(subscribeToHash, getToken, getServerToken);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsNewLink, setNeedsNewLink] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (form.get("intent") === "begin-reset" && token) form.set("token_hash", token);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/staff/session", { method: "POST", body: form });
      const result = await response.json();
      if (result.destination === "/staff/reset-password") {
        window.history.replaceState(window.history.state, "", result.destination);
        window.location.reload();
        return;
      }
      if (result.destination === "/sign-in?status=password-reset") {
        window.location.replace(result.destination);
        return;
      }
      setError(result.error || "The password reset could not be completed. Try again.");
      if (result.requestNewLink) {
        window.history.replaceState(window.history.state, "", window.location.pathname);
        setNeedsNewLink(true);
      }
    } catch {
      setError("The password reset could not be completed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (token === null) return <p>Checking the reset link…</p>;
  const canStart = !needsNewLink && /^[a-z0-9_-]{32,200}$/i.test(token);
  const canFinish = !needsNewLink && !token && recovery;
  return (
    <>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {canStart ? (
        <form className="erp-sign-in-form" action="/staff/session" method="post" onSubmit={submit}>
          <input name="intent" type="hidden" value="begin-reset" />
          <button className="primary-action" type="submit" disabled={busy}>{busy ? "Checking…" : "Continue to reset password"}</button>
        </form>
      ) : canFinish ? (
        <form className="erp-sign-in-form" action="/staff/session" method="post" onSubmit={submit}>
          <input name="intent" type="hidden" value="complete-reset" />
          <p className="erp-sign-in-guidance" id="staff-new-password-rules">Use at least 12 characters.</p>
          <div className="erp-sign-in-field">
            <label htmlFor="staff-new-password">New password</label>
            <input id="staff-new-password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} aria-describedby="staff-new-password-rules" required />
          </div>
          <div className="erp-sign-in-field">
            <label htmlFor="staff-confirm-password">Confirm password</label>
            <input id="staff-confirm-password" name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
          </div>
          {recovery.requiresMfa ? (
            <div className="erp-sign-in-field">
              <label htmlFor="staff-reset-authenticator">Authenticator code</label>
              <input id="staff-reset-authenticator" name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required />
            </div>
          ) : null}
          <button className="primary-action" type="submit" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
        </form>
      ) : !error ? <p>This reset link is missing or invalid.</p> : null}
      {needsNewLink || (!canStart && !canFinish) ? <p>For first-time setup, ask your administrator to resend the password setup link.</p> : null}
      {!recovery?.setup && <div><Link className="text-action" href="/staff/forgot-password">Request a new link</Link></div>}
    </>
  );
}
