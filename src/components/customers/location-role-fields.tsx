"use client";

import { useId, useState } from "react";

export function LocationRoleFields({
  defaultBillingAddress = false,
  defaultDefaultShipTo = false,
  defaultPrimaryShowroom = false,
  defaultShippingAddress = true,
  defaultShowroom = false,
  requireShippingForDefault = false,
}: {
  defaultBillingAddress?: boolean;
  defaultDefaultShipTo?: boolean;
  defaultPrimaryShowroom?: boolean;
  defaultShippingAddress?: boolean;
  defaultShowroom?: boolean;
  requireShippingForDefault?: boolean;
}) {
  const [isShowroom, setIsShowroom] = useState(defaultShowroom);
  const [isShipping, setIsShipping] = useState(defaultShippingAddress);
  const [isDefaultShipTo, setIsDefaultShipTo] = useState(defaultDefaultShipTo);
  const shippingRequired = requireShippingForDefault && !isShipping;
  const helpId = useId();

  return (
    <>
      <label className="checkbox-label">
        <input defaultChecked={defaultShippingAddress} name="is_shipping_address" onChange={(event) => {
          setIsShipping(event.target.checked);
          if (requireShippingForDefault && !event.target.checked) setIsDefaultShipTo(false);
        }} type="checkbox" />
        Shipping address
      </label>
      <label className="checkbox-label">
        <input aria-describedby={shippingRequired ? helpId : undefined} checked={isDefaultShipTo && !shippingRequired} disabled={shippingRequired} name="is_default_ship_to" onChange={(event) => setIsDefaultShipTo(event.target.checked)} type="checkbox" />
        <span>Default ship-to{shippingRequired ? <small aria-hidden="true" className="field-help" id={helpId}>Select Shipping address first.</small> : null}</span>
      </label>
      <label className="checkbox-label">
        <input defaultChecked={defaultBillingAddress} name="is_billing_address" type="checkbox" />
        Billing address
      </label>
      <label className="checkbox-label">
        <input defaultChecked={defaultShowroom} name="is_showroom" onChange={(event) => setIsShowroom(event.target.checked)} type="checkbox" />
        Showroom location
      </label>
      {isShowroom ? (
        <label className="checkbox-label">
          <input defaultChecked={defaultPrimaryShowroom} name="is_primary_showroom" type="checkbox" />
          Primary Showroom
        </label>
      ) : null}
    </>
  );
}
