"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function ProductSaveButton({ label, disabled, name, value, secondary = false, pendingLabel = "Saving..." }: {
  label: ReactNode;
  disabled?: boolean;
  name?: string;
  value?: string;
  secondary?: boolean;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button aria-busy={pending || undefined} className={secondary ? "secondary-action secondary-action--light" : "primary-action"} disabled={disabled || pending} name={name} type="submit" value={value}>
      {pending ? pendingLabel : label}
    </button>
  );
}
