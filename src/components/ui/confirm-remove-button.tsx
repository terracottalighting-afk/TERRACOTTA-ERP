"use client";

import { useId, useRef } from "react";

export function ConfirmRemoveButton({
  confirmLabel = "Confirm",
  disabled = false,
  form,
  label = "Remove",
  message,
  title = "Remove Assignment?",
  variant = "button",
}: {
  confirmLabel?: string;
  disabled?: boolean;
  form?: string;
  label?: string;
  message: string;
  title?: string;
  variant?: "button" | "text";
}) {
  const titleId = useId();
  const messageId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const triggerClassName = variant === "text" ? "text-action text-action--button text-action--danger" : "danger-action danger-action--small";
  return (
    <>
      <button data-erp-write="" className={triggerClassName} disabled={disabled} form={form} onClick={(event) => {
        formRef.current = event.currentTarget.form;
        dialogRef.current?.showModal();
      }} type="button">{label}</button>
      <dialog aria-describedby={messageId} aria-labelledby={titleId} className="confirmation-dialog" ref={dialogRef}>
        <div className="confirmation-dialog__content">
          <h2 id={titleId}>{title}</h2>
          <p id={messageId}>{message}</p>
          <div className="form-actions">
            <button className="secondary-action secondary-action--light" onClick={() => dialogRef.current?.close()} type="button">Cancel</button>
            <button className="danger-action" onClick={() => {
              dialogRef.current?.close();
              formRef.current?.requestSubmit();
            }} type="button">{confirmLabel}</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
