"use client";

import { useId, useState } from "react";

export function SignInPasswordField() {
  const inputId = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="erp-sign-in-field">
      <label htmlFor={inputId}>Password</label>
      <div className="erp-sign-in-password">
        <input id={inputId} autoComplete="current-password" name="password" type={visible ? "text" : "password"} required />
        <button type="button" aria-controls={inputId} aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
