"use client";

import { useState } from "react";
import { money } from "@/lib/formatters";
import { parsePrice } from "@/lib/product-pricing";

function editablePrice(value: string, currency: string) {
  const prefix = currency === "USD" ? "$" : `${currency} `;
  const trimmed = value.trim();
  const digits = trimmed.startsWith(prefix) ? trimmed.slice(prefix.length).trim() : trimmed;
  const normalized = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(digits) ? digits.replaceAll(",", "") : digits;
  return parsePrice(normalized) === null ? value : normalized;
}

function formatPrice(value: number, currency: string) {
  return currency === "USD" ? money(value) : `${currency} ${value.toFixed(2)}`;
}

export function PartCustomerPriceField({ currency, price }: { currency: string; price: number | null }) {
  const [display, setDisplay] = useState(price === null ? "" : formatPrice(price, currency));
  const raw = editablePrice(display, currency);

  return (
    <div className="part-customer-price-field">
      <label htmlFor="new-part-customer-price">New customer price ({currency})</label>
      <input
        aria-describedby="part-customer-price-help"
        autoComplete="off"
        id="new-part-customer-price"
        inputMode="decimal"
        onBlur={() => {
          const parsed = parsePrice(raw);
          if (parsed !== null) setDisplay(formatPrice(parsed, currency));
        }}
        onChange={(event) => {
          const value = event.target.value;
          const next = editablePrice(value, currency);
          event.currentTarget.setCustomValidity(next.trim() && parsePrice(next) === null ? "Enter a nonnegative price with at most two decimal places." : "");
          setDisplay(value);
        }}
        type="text"
        value={display}
      />
      <input name="customer_price" type="hidden" value={raw} />
      <p className="fieldset-note" id="part-customer-price-help">Leave the price blank when this part has no set selling price. Enter 0 for a free part.</p>
    </div>
  );
}
