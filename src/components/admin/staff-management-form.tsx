"use client";

import { useActionState, type ReactNode } from "react";
import { manageStaff } from "./staff-management-actions";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";

export function StaffManagementForm({ children, label, operation, target, role, className }: {
  children?: ReactNode;
  label: string;
  operation: "invite" | "assign" | "remove" | "deactivate" | "send-password-reset";
  target?: string;
  role?: string;
  className?: string;
}) {
  const [state, action, pending] = useActionState(manageStaff, {});
  return <form action={action} className={className}>
    <input type="hidden" name="operation" value={operation} />
    {target ? <input type="hidden" name="target" value={target} /> : null}
    {role ? <input type="hidden" name="role" value={role} /> : null}
    {children}
    {operation === "deactivate" ? <ConfirmRemoveButton disabled={pending} label={label} confirmLabel="Deactivate account" title="Deactivate staff account?" message="This blocks the staff member from protected ERP pages and preserves their activity history." />
      : <button type="submit" disabled={pending} className={operation === "remove" || operation === "send-password-reset" ? "secondary-action" : "primary-action"}>{pending ? (operation === "send-password-reset" ? "Sending…" : "Saving…") : label}</button>}
    {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
    {state.notice ? <p role="status">{state.notice}</p> : null}
  </form>;
}
