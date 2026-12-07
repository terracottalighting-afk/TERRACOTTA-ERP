"use client";

import { useState } from "react";
import { showroomDisplayStatuses } from "@/lib/primary-showroom-display-types";

export function PrimaryShowroomDisplayStatusFields({ initialStatus }: { initialStatus: string }) {
  const [status, setStatus] = useState(initialStatus);
  const changed = status !== initialStatus;
  return <>
    <label>Status<select name="status" onChange={(event) => setStatus(event.target.value)} value={status}>{showroomDisplayStatuses.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
    {changed ? <label className="full-width-field">Reason for Status Change<textarea name="status_change_note" placeholder="Explain why this display status is changing" required rows={3} /></label> : null}
  </>;
}
