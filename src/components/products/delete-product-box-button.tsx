"use client";

import { useFormStatus } from "react-dom";

export function DeleteProductBoxButton({ sequence }: { sequence: number }) {
  const { pending } = useFormStatus();
  return (
    <button
      aria-label={`Delete Box ${sequence}`}
      className="danger-action danger-action--small"
      disabled={pending}
      onClick={(event) => {
        if (!window.confirm(`Delete Box ${sequence} from this product’s packing boxes?`)) event.preventDefault();
      }}
      type="submit"
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
