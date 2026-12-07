"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export function ErpAccountMenu({ name }: { name: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeOnOutsidePress(event: PointerEvent) {
      const details = menu.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target)) {
        details.open = false;
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, []);

  return (
    <details
      ref={menu}
      className="erp-account-menu"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.preventDefault();
        event.currentTarget.open = false;
        trigger.current?.focus();
      }}
    >
      <summary ref={trigger} aria-label={`${name} · Account options`} title={name}><span>{name}</span></summary>
      <div className="erp-account-options">
        <Link href="/staff/account" prefetch={false} onClick={() => { if (menu.current) menu.current.open = false; }}>Profile</Link>
        <form action="/staff/session" method="post">
          <button name="intent" value="logout" type="submit">Sign out</button>
        </form>
      </div>
    </details>
  );
}
