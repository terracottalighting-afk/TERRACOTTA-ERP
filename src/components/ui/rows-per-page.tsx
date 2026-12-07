"use client";

import { ROWS_PER_PAGE_OPTIONS } from "@/lib/list-pagination";

export function RowsPerPage({ size, name, form, options = ROWS_PER_PAGE_OPTIONS, onSizeChange, preferenceCookie }: {
  size: number;
  name?: string;
  form?: string;
  options?: readonly number[];
  preferenceCookie?: string;
  onSizeChange?: (size: number) => void;
}) {
  return <label className="account-page-size agency-rows-per-page">
    Rows per page
    <select form={form} name={name} {...(onSizeChange ? { value: size } : { defaultValue: size })} onChange={(event) => {
      const nextSize = Number(event.currentTarget.value);
      if (preferenceCookie) document.cookie = preferenceCookie + "=" + nextSize + "; Path=/; SameSite=Lax; Max-Age=31536000";
      if (onSizeChange) onSizeChange(nextSize);
      else event.currentTarget.form?.requestSubmit();
    }}>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  </label>;
}
