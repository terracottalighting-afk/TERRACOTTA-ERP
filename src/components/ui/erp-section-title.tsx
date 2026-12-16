"use client";

import { useEffect, useId, useRef, useState } from "react";

export function ErpSectionTitle({ title, help }: { title: string; help: string }) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <span className="erp-section-title">
      <span>{title}</span>
      <span ref={anchor} className="erp-form-info"
        onPointerEnter={event => { if (event.pointerType === "mouse") setOpen(true); }}
        onPointerLeave={event => {
          if (event.pointerType === "mouse" && !anchor.current?.contains(document.activeElement)) setOpen(false);
        }}>
        <button type="button" aria-label={title + " information"} aria-describedby={id}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
            <circle cx="8" cy="8" r="6.6" />
            <path d="M8 7.4v4M8 4.6v.3" strokeLinecap="round" />
          </svg>
        </button>
        <span id={id} hidden={!open} role="tooltip">{help}</span>
      </span>
    </span>
  );
}
