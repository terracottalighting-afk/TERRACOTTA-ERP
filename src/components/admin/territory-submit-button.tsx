"use client";

import { useFormStatus } from "react-dom";

export function TerritorySubmitButton({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  const label = editing ? "Save Territory Changes" : "Create Territory";
  return <button aria-live="polite" className="primary-action" disabled={pending} type="submit">{pending ? editing ? "Saving Territory Coverage..." : "Creating Territory..." : label}</button>;
}
