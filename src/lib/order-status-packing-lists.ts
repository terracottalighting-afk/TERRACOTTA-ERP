export type OrderStatusPackingList = {
  id: string;
  packingListNumber: string;
  shipDate: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  items: { id: string; sku: string; name: string; shippedQuantity: number }[];
};

export function orderStatusPackingLists(
  packingLists: { id: string; packing_list_number: string; freight_shipment_id: string | null; ship_date: string | null; carrier_snapshot: string | null; tracking_number: string | null }[],
  packingLines: { id: string; sales_order_line_id: string; packing_list_id: string; quantity_shipped: number }[],
  orderLines: { id: string; product_sku_snapshot: string; product_name_snapshot: string }[],
  shipments: { id: string; carrier: string | null; trackingReference?: string; master_tracking_number: string | null }[],
): OrderStatusPackingList[] {
  const orderLinesById = new Map(orderLines.map((line) => [line.id, line]));
  const shipmentsById = new Map(shipments.map((shipment) => [shipment.id, shipment]));
  const itemsByPackingList = new Map<string, OrderStatusPackingList["items"]>();

  for (const packingLine of packingLines) {
    const orderLine = orderLinesById.get(packingLine.sales_order_line_id);
    const shippedQuantity = Number(packingLine.quantity_shipped ?? 0);
    if (!orderLine || shippedQuantity <= 0) continue;
    const items = itemsByPackingList.get(packingLine.packing_list_id) ?? [];
    items.push({
      id: packingLine.id,
      sku: orderLine.product_sku_snapshot,
      name: orderLine.product_name_snapshot,
      shippedQuantity,
    });
    itemsByPackingList.set(packingLine.packing_list_id, items);
  }

  return packingLists.flatMap((packingList) => {
    const items = itemsByPackingList.get(packingList.id);
    if (!items?.length) return [];
    const shipment = packingList.freight_shipment_id ? shipmentsById.get(packingList.freight_shipment_id) : undefined;
    return [{
      id: packingList.id,
      packingListNumber: packingList.packing_list_number,
      shipDate: packingList.ship_date,
      carrier: shipment?.carrier?.trim() || packingList.carrier_snapshot?.trim() || null,
      trackingNumber: shipment?.trackingReference || shipment?.master_tracking_number?.trim() || packingList.tracking_number?.trim() || null,
      items,
    }];
  });
}
