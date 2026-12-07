"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import type { ShipmentCreationResult } from "./shipment-create-form";

export function ShipmentSectionEditForm({ action, children, className, id }: {
  action: (data: FormData) => Promise<ShipmentCreationResult>;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const router = useRouter();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const result = await action(data);
      if ("redirectTo" in result) {
        router.replace(result.redirectTo);
        return;
      }
      setError(result.error);
    } catch {
      setError("The save response could not be received. Check the shipment review before retrying.");
    }
    submitting.current = false;
    setPending(false);
  }

  return <form method="post" aria-busy={pending} className={className} id={id} onSubmit={save}>
    {children}
    {error && <p className="form-alert shipment-section-edit-error" role="alert">{error}</p>}
  </form>;
}
