"use client";

import { useFormStatus } from "react-dom";

export function RgaSubmitButton({ label, pendingLabel, decision }: {
  label: string;
  pendingLabel: string;
  decision?: "approve" | "reject";
}) {
  const { pending, data } = useFormStatus();
  const submitting = pending && (!decision || data?.get("review_decision") === decision);
  return (
    <button className={decision === "reject" ? "danger-action" : "primary-action"} disabled={pending}
      name={decision ? "review_decision" : undefined} type="submit" value={decision}>
      {submitting ? pendingLabel : label}
    </button>
  );
}
