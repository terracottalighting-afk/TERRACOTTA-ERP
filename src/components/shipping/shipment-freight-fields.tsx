import { useId } from "react";
import { shipmentTrackingFields } from "@/lib/order-shipping-policy";

export type ShipmentFreightFieldsProps = {
  actualCost?: number | "";
  masterTrackingNumber?: string;
  proNumber?: string;
  bolNumber?: string;
};

export function ShipmentFreightFields({
  actualCost = 0, masterTrackingNumber = "", proNumber = "", bolNumber = "", shippingType,
}: ShipmentFreightFieldsProps & { shippingType?: string }) {
  const helpId = useId();
  const applicable = shipmentTrackingFields(shippingType);
  const saved = { master_tracking_number: masterTrackingNumber, pro_number: proNumber, bol_number: bolNumber };
  const fields = shipmentTrackingFields("truck_freight");
  return <div className="shipment-freight-fields">
    <p className="fieldset-note full-width-field" id={helpId}>
      {!shippingType ? "Tracking requirements depend on the freight method."
        : !applicable.length ? "No tracking is required for customer pickup."
        : `Before confirming, enter ${applicable.map((field) => field.label).join(" or ")}.`}
    </p>
    {fields.map(({ key, label }) => {
      const visible = applicable.some((field) => field.key === key);
      return <label key={key} hidden={!visible}>
        {label}<input aria-describedby={helpId} defaultValue={saved[key]} name={key} />
      </label>;
    })}
    <label>Actual Freight Cost (Internal)<input defaultValue={actualCost} min="0" name="freight_cost" step="0.01" type="number" /></label>
  </div>;
}
