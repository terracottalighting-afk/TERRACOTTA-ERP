"use client";

import { useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { ContainerStatusOption } from "@/lib/purchasing";

function StatusButtons({ departure }: { departure: boolean }) {
  const { pending } = useFormStatus();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();
  if (!departure) return <button className="secondary-action" disabled={pending} type="submit">Update Status</button>;

  return <>
    <button className="secondary-action" data-erp-write="" disabled={pending} type="button"
      onClick={() => dialog.current?.showModal()}>Confirm Factory Departure</button>
    <dialog className="confirmation-dialog" ref={dialog} aria-labelledby={title} aria-describedby={description}>
      <div className="confirmation-dialog__content">
        <h2 id={title}>Confirm Factory Departure</h2>
        <div id={description}>
          <p>Please confirm that this container has physically departed the factory.</p>
          <p>Once confirmed, the container contents will be locked, and the associated purchase order quantities will be updated as factory exited.</p>
        </div>
        <label>Factory Exit Date
          <input type="date" name="factory_exit_date" required defaultValue={new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Chicago" }).format(new Date())} />
        </label>
        <div className="form-actions">
          <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => dialog.current?.close()} type="button">Cancel</button>
          <button className="secondary-action" disabled={pending} name="confirm_departure" value="yes" type="submit">Confirm Departure</button>
        </div>
      </div>
    </dialog>
  </>;
}

export function ContainerStatusForm({ action, containerId, options }: {
  action: (data: FormData) => void | Promise<void>;
  containerId: string;
  options: ContainerStatusOption[];
}) {
  const [status, setStatus] = useState("");
  return <form action={action} className="container-status-form">
    <input name="container_id" type="hidden" value={containerId} />
    <select aria-label="Container status" value={status} onChange={event => setStatus(event.target.value)} name="container_status" required>
      <option disabled value="">Select status</option>
      {options.map(option => <option key={option.code} value={option.code}>{option.code === "loaded" ? "Loaded / Factory Exited" : option.label}</option>)}
    </select>
    <StatusButtons departure={status === "loaded"} />
  </form>;
}
