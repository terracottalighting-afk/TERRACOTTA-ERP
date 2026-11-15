export type ReadyShippingOrder = {
  created_at: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  shipping_priority: string;
};

export type ReadyShippingCustomerGroup<T extends ReadyShippingOrder> = {
  customerAccountId: string;
  customerName: string;
  highestPriorityCount: number;
  oldestOrderDate: string;
  orders: T[];
};

export function groupReadyShippingOrders<T extends ReadyShippingOrder>(orders: T[]) {
  const grouped = new Map<string, T[]>();
  for (const order of orders) {
    const customerOrders = grouped.get(order.customer_account_id) ?? [];
    customerOrders.push(order);
    grouped.set(order.customer_account_id, customerOrders);
  }

  return [...grouped.entries()]
    .map(([customerAccountId, customerOrders]): ReadyShippingCustomerGroup<T> => {
      const sortedOrders = [...customerOrders].sort((left, right) => {
        const priorityDifference = Number(right.shipping_priority === "highest") - Number(left.shipping_priority === "highest");
        return priorityDifference || left.created_at.localeCompare(right.created_at);
      });
      return {
        customerAccountId,
        customerName: sortedOrders[0]?.customer_name_snapshot ?? "Unknown customer",
        highestPriorityCount: sortedOrders.filter((order) => order.shipping_priority === "highest").length,
        oldestOrderDate: sortedOrders.reduce(
          (oldest, order) => !oldest || order.created_at < oldest ? order.created_at : oldest,
          "",
        ),
        orders: sortedOrders,
      };
    })
    .sort((left, right) =>
      right.highestPriorityCount - left.highestPriorityCount
      || left.oldestOrderDate.localeCompare(right.oldestOrderDate)
      || left.customerName.localeCompare(right.customerName),
    );
}
