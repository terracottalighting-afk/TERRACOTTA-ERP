"use client";

import { useFormStatus } from "react-dom";

export function RemoveParentLinkButton({ partSku, parentSku }: { partSku: string; parentSku: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      aria-label={`Remove Link to ${parentSku}`}
      className="text-action text-action--button text-action--danger"
      disabled={pending}
      onClick={(event) => {
        if (!window.confirm(`Remove the link between ${partSku} and ${parentSku}? Both records will be kept.`)) event.preventDefault();
      }}
      type="submit"
    >
      {pending ? "Removing…" : "Remove Link"}
    </button>
  );
}
