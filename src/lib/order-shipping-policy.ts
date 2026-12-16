export type ShippingPolicyLine = {
  id: string;
  productId: string | null;
  quantityCancelled?: number | null;
  quantityCleared?: number | null;
  quantityOrdered: number;
  quantityShipped: number;
};

export type ShippingPolicySummary = {
  allRemainingItemsReady: boolean;
  backorderedQuantity: number;
  canShip: boolean;
  readyByLineId: Map<string, number>;
  readyQuantity: number;
  remainingQuantity: number;
};

export const pickupCarrier = "Customer Pickup";
export const pickupCarrierSelection = "customer_pickup";

export const shippingTypeByFreightType = { small_parcel_ground: "parcel", ltl: "ltl", sea_freight: "sea_freight" } as const;
export const truckFreightLabel = "Truck Freight / LTL";
export const truckReferenceReminder = "Enter a PRO number, tracking number, or bill of lading number to confirm this shipment.";

export const shipmentFreightTypeLabels: Readonly<Record<string, string>> = {
  parcel: "Small Parcel / Ground",
  ltl: truckFreightLabel,
  truck_freight: truckFreightLabel,
  sea_freight: "Sea Freight",
  will_call: "Customer Pickup",
  drop_ship: "Drop Ship",
};

const trackingLabels = {
  master_tracking_number: "Master Tracking No.",
  pro_number: "PRO No.",
  bol_number: "Bill of Lading No.",
} as const;
type TrackingField = keyof typeof trackingLabels;

// Carrier settings create ltl. Keep both shipment codes readable without rewriting saved records.
const truckReferences: readonly TrackingField[] = ["pro_number", "master_tracking_number", "bol_number"];
const trackingByMethod: Readonly<Record<string, readonly TrackingField[]>> = {
  parcel: ["master_tracking_number"],
  ltl: truckReferences,
  truck_freight: truckReferences,
  sea_freight: ["master_tracking_number", "bol_number"],
  will_call: [],
  drop_ship: ["master_tracking_number"],
};

export function shipmentTrackingFields(shippingType?: string | null) {
  const fields = shippingType && Object.hasOwn(trackingByMethod, shippingType)
    ? trackingByMethod[shippingType] : trackingByMethod.parcel;
  return fields.map((key) => ({ key, label: trackingLabels[key] }));
}

type ShipmentTrackingDetails = Partial<Record<TrackingField, string | null>> & { shipping_type?: string | null };

export function shipmentTrackingReference(shipment: ShipmentTrackingDetails) {
  for (const field of shipmentTrackingFields(shipment.shipping_type)) {
    const value = shipment[field.key]?.trim();
    if (value) return { label: field.label, value };
  }
  return null;
}

export function missingShipmentConfirmationDetails(shipment: ShipmentTrackingDetails & { carrier: string | null }) {
  const missing = shipment.carrier?.trim() || shipment.shipping_type === "will_call" ? [] : ["Carrier"];
  if (!shipment.shipping_type || !Object.hasOwn(trackingByMethod, shipment.shipping_type)) {
    missing.push("Freight Type");
    return missing;
  }
  const trackingFields = shipmentTrackingFields(shipment.shipping_type);
  if (trackingFields.length && !shipmentTrackingReference(shipment)) {
    missing.push(trackingFields.map((field) => field.label).join(" or "));
  }
  return missing;
}

export function shipmentConfirmationReminders(shipment: ShipmentTrackingDetails & { carrier: string | null }) {
  return missingShipmentConfirmationDetails(shipment).map((field) => {
    if (field === "Carrier") return "Select a carrier.";
    if (field === "Freight Type") return "Select a recognized freight type.";
    if (shipment.shipping_type === "ltl" || shipment.shipping_type === "truck_freight") return truckReferenceReminder;
    return "Enter " + field + " to confirm this shipment.";
  });
}

export function configuredCustomerShipmentCarriers(order: {
  ground_freight_terms_snapshot: string | null;
  ground_carrier_snapshot: string | null;
  ground_carrier_account_number_snapshot: string | null;
  ltl_carrier_snapshot: string | null;
  ltl_carrier_account_number_snapshot: string | null;
}) {
  if (order.ground_freight_terms_snapshot !== "collect") return [];
  return [
    order.ground_carrier_snapshot ? { accountNumber: order.ground_carrier_account_number_snapshot, carrier: order.ground_carrier_snapshot, shippingType: "parcel" as const } : null,
    order.ltl_carrier_snapshot ? { accountNumber: order.ltl_carrier_account_number_snapshot, carrier: order.ltl_carrier_snapshot, shippingType: "ltl" as const } : null,
  ].filter((carrier) => carrier !== null);
}

export function summarizeShippingPolicy(
  lines: ShippingPolicyLine[],
  availableByProduct: ReadonlyMap<string | null, number>,
  allowPartialShipping: boolean,
): ShippingPolicySummary {
  const remainingByLine = lines.map((line) => ({
    ...line,
    remaining: Math.max(
      0,
      Number(line.quantityOrdered) -
        Number(line.quantityShipped) -
        Number(line.quantityCancelled ?? 0) -
        Number(line.quantityCleared ?? 0),
    ),
  }));
  const requiredByProduct = new Map<string | null, number>();
  for (const line of remainingByLine) {
    requiredByProduct.set(
      line.productId,
      (requiredByProduct.get(line.productId) ?? 0) + line.remaining,
    );
  }

  const remainingQuantity = remainingByLine.reduce(
    (sum, line) => sum + line.remaining,
    0,
  );
  const fullyAvailableByProduct = [...requiredByProduct].every(
    ([productId, required]) =>
      Math.max(0, Number(availableByProduct.get(productId) ?? 0)) >= required,
  );
  const allRemainingItemsReady =
    remainingQuantity > 0 && fullyAvailableByProduct;
  const availableRemainingByProduct = new Map(
    [...requiredByProduct].map(([productId]) => [
      productId,
      Math.max(0, Number(availableByProduct.get(productId) ?? 0)),
    ]),
  );
  const readyByLineId = new Map<string, number>();
  for (const line of remainingByLine) {
    const available = availableRemainingByProduct.get(line.productId) ?? 0;
    const ready = Math.min(line.remaining, available);
    readyByLineId.set(line.id, ready);
    availableRemainingByProduct.set(line.productId, available - ready);
  }
  const physicallyReadyQuantity = [...readyByLineId.values()].reduce(
    (sum, quantity) => sum + quantity,
    0,
  );
  const readyQuantity =
    allowPartialShipping || allRemainingItemsReady
      ? physicallyReadyQuantity
      : 0;

  return {
    allRemainingItemsReady,
    backorderedQuantity: Math.max(0, remainingQuantity - physicallyReadyQuantity),
    canShip:
      remainingQuantity > 0 &&
      (allowPartialShipping
        ? physicallyReadyQuantity > 0
        : allRemainingItemsReady),
    readyByLineId,
    readyQuantity,
    remainingQuantity,
  };
}
