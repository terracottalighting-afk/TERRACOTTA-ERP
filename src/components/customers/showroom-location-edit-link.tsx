"use client";

import Link from "next/link";

export function ShowroomLocationEditLink({ href, formId }: { href: string; formId: string }) {
  return <Link className="text-action" href={href} onNavigate={(event) => {
    const form = document.getElementById(formId);
    const dates = form?.querySelectorAll<HTMLInputElement>('input[type="date"]');
    const hasChanges = Array.from(dates ?? []).some((input) => input.value !== input.defaultValue || input.validity.badInput);
    if (hasChanges && !window.confirm("Your showroom date changes are unsaved. Open Edit Location and discard these changes?")) {
      event.preventDefault();
    }
  }}>Edit Location</Link>;
}
