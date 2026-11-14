"use client";

import { useState } from "react";
import { calculateProductPrices, parseMultiplier, parsePrice, type PricingMultipliers } from "@/lib/product-pricing";

export function ProductPricingFields({ basePrice, currency, defaults }: {
  basePrice: number | null;
  currency: string;
  defaults: PricingMultipliers;
}) {
  const [base, setBase] = useState(String(basePrice ?? ""));
  const [imap, setImap] = useState(String(defaults.imap));
  const [msrp, setMsrp] = useState(String(defaults.msrp));
  const [nonStocking, setNonStocking] = useState(String(defaults.nonStocking));
  const parsedBase = parsePrice(base);
  const parsedImap = parseMultiplier(imap);
  const parsedMsrp = parseMultiplier(msrp);
  const parsedNonStocking = parseMultiplier(nonStocking);
  const prices = parsedBase !== null && parsedImap !== null && parsedMsrp !== null && parsedNonStocking !== null
    ? calculateProductPrices(parsedBase, { imap: parsedImap, msrp: parsedMsrp, nonStocking: parsedNonStocking })
    : null;
  const money = (value: number | undefined) => value === undefined ? "Not set" : new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);

  return <div className="product-pricing-groups">
    <div className="form-grid product-pricing-group">
      <h3>Prices</h3>
      <label>DN Base Price<input min="0" name="dn_base_price" onChange={(event) => setBase(event.target.value)} required step="0.01" type="number" value={base} /></label>
      <label>IMAP<input readOnly value={money(prices?.imapPrice)} /></label>
      <label>MSRP<input readOnly value={money(prices?.msrpPrice)} /></label>
      <label>Non-Stocking Price<input readOnly value={money(prices?.nonStockingPrice)} /></label>
      <label>Currency<input readOnly value={currency} /></label>
    </div>
    <div className="form-grid product-pricing-group">
      <h3>Multipliers</h3>
      <label>IMAP Multiplier<input min="0.0001" name="imap_multiplier" onChange={(event) => setImap(event.target.value)} required step="0.0001" type="number" value={imap} /></label>
      <label>MSRP Multiplier<input min="0.0001" name="msrp_multiplier" onChange={(event) => setMsrp(event.target.value)} required step="0.0001" type="number" value={msrp} /></label>
      <label>Non-Stocking Multiplier<input min="0.0001" name="non_stocking_multiplier" onChange={(event) => setNonStocking(event.target.value)} required step="0.0001" type="number" value={nonStocking} /></label>
    </div>
  </div>;
}
