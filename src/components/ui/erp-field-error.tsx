"use client";

import { useEffect, useId } from "react";
import { createPortal } from "react-dom";

export function ErpFieldError({ control, message }: {
  control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  message: string;
}) {
  const id = useId();
  useEffect(() => {
    const previous = control.getAttribute("aria-describedby");
    control.setAttribute("aria-invalid", "true");
    control.setAttribute("aria-describedby", [previous, id].filter(Boolean).join(" "));
    return () => {
      control.removeAttribute("aria-invalid");
      if (previous) control.setAttribute("aria-describedby", previous);
      else control.removeAttribute("aria-describedby");
    };
  }, [control, id]);
  const label = control.closest("label");
  return label && createPortal(<span id={id} className="erp-field-error">{message}</span>, label);
}
