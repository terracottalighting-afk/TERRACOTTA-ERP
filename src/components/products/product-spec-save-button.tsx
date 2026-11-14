"use client";

import { useFormStatus } from "react-dom";

export function ProductSpecSaveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button disabled={pending} type="submit">
      {pending ? "Saving..." : label}
    </button>
  );
}
