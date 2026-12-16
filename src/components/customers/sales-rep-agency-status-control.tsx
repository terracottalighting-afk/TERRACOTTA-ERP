"use client";

import { useRef } from "react";

type FormAction = (formData: FormData) => void | Promise<void>;

export function SalesRepAgencyStatusControl({ agencyId, agencyName, status, updateAction, variant = "text" }: { agencyId: string; agencyName: string; status: "active" | "inactive"; updateAction: FormAction; variant?: "text" | "button" }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isActive = status === "active";

  if (!isActive) {
    return <form action={updateAction}><input name="agency_id" type="hidden" value={agencyId} /><input name="status" type="hidden" value="active" /><button className={variant === "text" ? "text-action text-action--button" : "secondary-action secondary-action--light"} type="submit">Reactivate{variant === "button" ? " Agency" : ""}</button></form>;
  }

  return <><button data-erp-write="" className={variant === "text" ? "text-action text-action--button text-action--danger" : "danger-action danger-action--small"} onClick={(event) => { event.preventDefault(); event.stopPropagation(); dialogRef.current?.showModal(); }} type="button">Deactivate{variant === "button" ? " Agency" : ""}</button><dialog aria-describedby={`deactivate-agency-description-${agencyId}`} aria-labelledby={`deactivate-agency-${agencyId}`} className="confirmation-dialog" ref={dialogRef}><form action={updateAction}><div className="confirmation-dialog__content"><h2 id={`deactivate-agency-${agencyId}`}>Deactivate agency?</h2><p id={`deactivate-agency-description-${agencyId}`}>Are you sure you want to deactivate <strong>{agencyName}</strong>?</p><p>Its sales reps and territory assignments will be retained for future reactivation, but the agency will no longer be available for new assignments.</p><input name="agency_id" type="hidden" value={agencyId} /><input name="status" type="hidden" value="inactive" /><div className="form-actions"><button className="secondary-action secondary-action--light" onClick={() => dialogRef.current?.close()} type="button">Cancel</button><button className="danger-action" type="submit">Confirm Deactivation</button></div></div></form></dialog></>;
}
