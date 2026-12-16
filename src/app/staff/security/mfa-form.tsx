"use client";

import { useId, useState, type FormEvent } from "react";
import Image from "next/image";
import type { StaffEnrollment } from "../actions";

export function StaffMfaForm({ verifiedFactorId }: { verifiedFactorId?: string }) {
  const codeId = useId();
  const errorId = `${codeId}-error`;
  const [enrollment, setEnrollment] = useState<StaffEnrollment>({});
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const factorId = verifiedFactorId ?? enrollment.factorId;
  // Supabase can return raw SVG with newlines, including after the closing tag.
  const qrSvg = enrollment.qrCode?.trim().match(/^data:image\/svg\+xml(?:;(?:charset=)?utf-8)?,([\s\S]+)$/i)?.[1];
  const qrSource = qrSvg
    ? `data:image/svg+xml;charset=utf-8,${qrSvg.trimStart().startsWith("<") ? encodeURIComponent(qrSvg.trim()) : qrSvg}`
    : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/staff/session", { method: "POST", body: new URLSearchParams([...form].map(([key, value]) => [key, String(value)])) });
      const result = await response.json();
      if (result.error) setError(result.error);
      else if (typeof result.destination === "string" && result.destination.startsWith("/") && !result.destination.startsWith("//")) window.location.assign(result.destination);
      else setEnrollment(result);
    } catch {
      setError("The security request failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="staff-mfa-content">
      <form className="erp-sign-in-form" onSubmit={submit}>
        <input name="intent" type="hidden" value={factorId ? "verify" : "enroll"} />
        {qrSource ? <Image className="staff-mfa-qr" src={qrSource} alt="Authenticator setup QR code" width={176} height={176} unoptimized /> : null}
        {enrollment.secret ? <p className="staff-mfa-setup-key">Manual setup key <code>{enrollment.secret}</code></p> : null}
        {factorId ? (
          <div className="erp-sign-in-field">
            <input name="factor_id" type="hidden" value={factorId} />
            <label htmlFor={codeId}>Authenticator code</label>
            <input
              id={codeId}
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              required
              readOnly={busy}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `erp-sign-in-guidance ${errorId}` : "erp-sign-in-guidance"}
              value={code}
              onChange={(event) => { setCode(event.target.value); setError(""); }}
              onPaste={(event) => {
                const pasted = event.clipboardData.getData("text").replace(/[\s-]/g, "");
                if (!/^\d{6}$/.test(pasted)) return;
                event.preventDefault();
                setCode(pasted);
                setError("");
              }}
            />
          </div>
        ) : null}
        {error ? <p className="form-error" id={errorId} role="alert">{error}</p> : null}
        <button className="primary-action" type="submit" disabled={busy}>{factorId ? "Verify code" : "Set up authenticator"}</button>
      </form>
      <StaffMfaSignOut disabled={busy} />
    </div>
  );
}

export function StaffMfaSignOut({ disabled }: { disabled?: boolean }) {
  return (
    <form className="staff-mfa-sign-out" action="/staff/session" method="post">
      <button className="text-action" name="intent" value="logout" type="submit" disabled={disabled}>Sign out</button>
    </form>
  );
}
