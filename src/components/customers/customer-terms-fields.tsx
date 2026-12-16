"use client";

import { useState } from "react";
import { label } from "@/lib/formatters";
import { customerPaymentTerms, defaultCustomerTerm } from "@/lib/customer-payment-terms";

function PaymentTermsCreditFields() {
  const [term, setTerm] = useState<(typeof customerPaymentTerms)[number]>(defaultCustomerTerm);
  const [customDays, setCustomDays] = useState("");
  const [creditLimit, setCreditLimit] = useState("");

  return (
    <>
      <label>
        Payment Terms
        <select
          name="payment_terms"
          onChange={event => setTerm(customerPaymentTerms[event.target.selectedIndex])}
          value={term.name}
        >
          {customerPaymentTerms.map(term => (
            <option key={term.name} value={term.name}>{term.name}</option>
          ))}
        </select>
      </label>
      <label>
        Payment Days
        <input
          value={term.days ?? customDays}
          onChange={event => setCustomDays(event.target.value)}
          min="0"
          name="payment_days"
          placeholder={term.days === null ? "Enter days" : undefined}
          readOnly={term.days !== null}
          step="1"
          type="number"
        />
      </label>
      <label>
        Credit Limit
        <input
          name="credit_limit"
          type="number"
          min="0"
          step="0.01"
          disabled={!term.credit}
          value={term.credit ? creditLimit : "0"}
          onChange={event => setCreditLimit(event.target.value)}
          placeholder="Blank uses system default"
        />
      </label>
    </>
  );
}

export function FreightTermsFields({
  defaultFlatRatePercent = "",
  defaultFreightAllowance = "",
  defaultFreightLevelId = "",
  defaultFreightTerms = "prepaid",
  defaultGroundCollectAccount = "",
  defaultGroundCollectCarrier = "",
  defaultLtlCollectAccount = "",
  defaultLtlCollectCarrier = "",
  freightLevels = [],
  includePaymentTerms = false,
  inheritedFreightLevelLabel,
  savedPickupFreightLevelLabel,
  savedUnavailableFreightLevel,
}: {
  defaultFlatRatePercent?: string;
  defaultFreightAllowance?: string;
  defaultFreightLevelId?: string;
  defaultFreightTerms?: string;
  defaultGroundCollectAccount?: string;
  defaultGroundCollectCarrier?: string;
  defaultLtlCollectAccount?: string;
  defaultLtlCollectCarrier?: string;
  includePaymentTerms?: boolean;
  freightLevels?: { id: string; levelName: string; freeFreightAllowance: number; freightRatePercent: number }[];
  inheritedFreightLevelLabel?: string;
  savedPickupFreightLevelLabel?: string;
  savedUnavailableFreightLevel?: string;
}) {
  const [freightTerms, setFreightTerms] = useState(defaultFreightTerms);
  const [freightLevelId, setFreightLevelId] = useState(defaultFreightLevelId);
  const isCollect = freightTerms === "collect";
  const isCustomerPickup = freightTerms === "customer_pickup";
  const isCustomFreightLevel = freightLevelId === "custom";

  const extraFields = (
    <>
      {isCustomFreightLevel && !isCustomerPickup ? (
        <>
          <label>
            Custom FFA Amount
            <input defaultValue={defaultFreightAllowance} min="0" name="custom_freight_allowance_amount" required step="0.01" type="number" />
          </label>
          <label>
            Custom Freight Rate (%)
            <input defaultValue={defaultFlatRatePercent} min="0" name="custom_freight_rate_percent" required step="0.01" type="number" />
          </label>
        </>
      ) : null}
      {isCollect ? (
        <>
          <label>
            Truck Freight / LTL Customer Carrier
            <input defaultValue={defaultLtlCollectCarrier} name="ltl_customer_collect_carrier" placeholder="Truck Freight / LTL carrier provided by customer" />
          </label>
          <label>
            Truck Freight / LTL Customer Carrier Account No.
            <input defaultValue={defaultLtlCollectAccount} name="ltl_customer_collect_account_number" />
          </label>
          <label>
            Ground Customer Carrier
            <input
              defaultValue={defaultGroundCollectCarrier}
              name="ground_customer_collect_carrier"
              placeholder="Ground carrier provided by customer"
            />
          </label>
          <label>
            Ground Customer Carrier Account No.
            <input defaultValue={defaultGroundCollectAccount} name="ground_customer_collect_account_number" />
          </label>
        </>
      ) : null}
    </>
  );

  return (
    <fieldset>
      <legend>{includePaymentTerms ? "Payment, Credit & Freight" : "Freight Terms"}</legend>
      {inheritedFreightLevelLabel ? (
        <p className="fieldset-note">
          Freight terms, such as Prepaid or Collect, determine who pays the carrier.
          The freight level sets the free-freight allowance (FFA) and the rate used below that allowance.
        </p>
      ) : null}
      <div className={includePaymentTerms ? "form-grid account-terms" : "form-grid"}>
        {includePaymentTerms && <PaymentTermsCreditFields />}
        <label>
          Freight Terms
          <select name="freight_terms" onChange={(event) => setFreightTerms(event.target.value)} value={freightTerms}>
            <option value="prepaid">Prepaid</option>
            <option value="collect">Collect</option>
            <option value="customer_pickup">Customer Pickup</option>
            {!["prepaid", "collect", "customer_pickup"].includes(defaultFreightTerms) ? (
              <option value={defaultFreightTerms}>{label(defaultFreightTerms)}</option>
            ) : null}
          </select>
        </label>
        <label>
          Freight Level
          <select
            disabled={isCustomerPickup}
            name="freight_level_id"
            onChange={(event) => setFreightLevelId(event.target.value)}
            required={!isCustomerPickup && freightLevels.length > 0 && inheritedFreightLevelLabel === undefined}
            value={isCustomerPickup ? "" : freightLevelId}
          >
            {isCustomerPickup ? <option value="">{savedPickupFreightLevelLabel ?? "Level 0 - Free Freight"}</option> : (
              <option value={inheritedFreightLevelLabel ? "account_type_default" : ""}>{inheritedFreightLevelLabel ?? "Select freight level"}</option>
            )}
            {!isCustomerPickup && savedUnavailableFreightLevel ? (
              <option value={defaultFreightLevelId}>{savedUnavailableFreightLevel}</option>
            ) : null}
            {!isCustomerPickup ? freightLevels.map((level) => <option key={level.id} value={level.id}>{level.levelName} - FFA ${level.freeFreightAllowance.toFixed(2)} / {level.freightRatePercent}%</option>) : null}
            {!isCustomerPickup ? <option value="custom">Custom</option> : null}
          </select>
        </label>
        {includePaymentTerms ? (
          (isCollect || (isCustomFreightLevel && !isCustomerPickup)) && (
            <div className="form-grid freight-details">{extraFields}</div>
          )
        ) : extraFields}
      </div>
    </fieldset>
  );
}
