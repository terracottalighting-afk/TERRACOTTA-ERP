"use client";

import { useId, useState } from "react";
import { pickupCarrier, pickupCarrierSelection, shipmentFreightTypeLabels, shippingTypeByFreightType } from "@/lib/order-shipping-policy";
import { ShipmentFreightFields, type ShipmentFreightFieldsProps } from "./shipment-freight-fields";

type Carrier = { carrier_name: string; freight_type: "small_parcel_ground" | "ltl" | "sea_freight"; id: string };
type ShippingType = "parcel" | "ltl" | "sea_freight";
type CustomerCarrier = { accountNumber: string | null; carrier: string; shippingType: ShippingType };

export function ShipmentCarrierFields({
  carriers, currentCarrier = "", currentCarrierAccountNumber = "", currentShippingType = "", customerCarriers = [], ...freight
}: ShipmentFreightFieldsProps & { carriers: Carrier[]; currentCarrier?: string; currentCarrierAccountNumber?: string; currentShippingType?: string; customerCarriers?: CustomerCarrier[] }) {
  const carrierLabelId = useId();
  const initialCarrier = carriers.find((carrier) => carrier.carrier_name === currentCarrier &&
    !currentCarrierAccountNumber && (!currentShippingType || shippingTypeByFreightType[carrier.freight_type] === currentShippingType));
  const initialCustomerCarrier = customerCarriers.find((carrier) => carrier.carrier === currentCarrier
    && (carrier.accountNumber ?? "") === currentCarrierAccountNumber
    && (!currentShippingType || carrier.shippingType === currentShippingType));
  const hasSavedCarrier = Boolean(currentCarrier && !initialCarrier && currentShippingType !== "will_call");
  const [carrierId, setCarrierId] = useState(
    currentShippingType === "will_call" ? pickupCarrierSelection : initialCarrier?.id ?? (hasSavedCarrier ? "saved_carrier" : ""),
  );
  const [useCustomerCarriers, setUseCustomerCarriers] = useState(
    Boolean(initialCustomerCarrier) || (!currentCarrier && !currentShippingType && customerCarriers.length > 0),
  );
  const [customerCarrierSelection, setCustomerCarrierSelection] = useState(initialCustomerCarrier ? JSON.stringify(initialCustomerCarrier) : "");
  const carrier = carriers.find((candidate) => candidate.id === carrierId);
  const customerCarrier = customerCarrierSelection ? JSON.parse(customerCarrierSelection) as CustomerCarrier : null;
  const effectiveType = useCustomerCarriers ? customerCarrier?.shippingType
    : carrierId === pickupCarrierSelection ? "will_call"
    : carrier ? shippingTypeByFreightType[carrier.freight_type]
    : carrierId === "saved_carrier" ? currentShippingType : "";
  const effectiveTypeLabel = shipmentFreightTypeLabels[effectiveType ?? ""] ?? "";
  return <>
    {customerCarriers.length ? <label className="setting-assignment-toggle full-width-field"><input checked={useCustomerCarriers} name="use_customer_carriers" onChange={(event) => setUseCustomerCarriers(event.target.checked)} type="checkbox" />Use Customer Carriers</label> : null}
    <label>
      <span id={carrierLabelId}>Carrier</span>
      {useCustomerCarriers ? (
        <select aria-labelledby={carrierLabelId} name="customer_carrier_selection" onChange={(event) => setCustomerCarrierSelection(event.target.value)} value={customerCarrierSelection}>
          <option value="">Select customer carrier</option>
          {customerCarriers.map((option) => (
            <option key={`${option.carrier}-${option.accountNumber ?? ""}-${option.shippingType}`} data-carrier-name={option.carrier} value={JSON.stringify(option)}>
              {option.carrier}{option.accountNumber ? ` | Account ${option.accountNumber}` : ""}
            </option>
          ))}
        </select>
      ) : (
        <select aria-labelledby={carrierLabelId} name="freight_carrier_id" onChange={(event) => setCarrierId(event.target.value)} value={carrierId}>
          <option value="">Select a carrier or pickup</option>
          <option data-carrier-name={pickupCarrier} value={pickupCarrierSelection}>{pickupCarrier}</option>
          {hasSavedCarrier && <option data-carrier-name={currentCarrier} value="saved_carrier">{currentCarrier} (saved)</option>}
          {carriers.map((option) => <option key={option.id} data-carrier-name={option.carrier_name} value={option.id}>{option.carrier_name}</option>)}
        </select>
      )}
    </label>
    <label>Freight Type<input data-shipment-freight-type={effectiveTypeLabel} data-shipping-type={effectiveType ?? ""} readOnly value={effectiveTypeLabel || "Select a carrier or pickup"} /></label>
    <ShipmentFreightFields {...freight} shippingType={effectiveType} />
  </>;
}
