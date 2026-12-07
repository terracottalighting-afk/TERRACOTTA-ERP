import { rgaDashboardState } from "./rga-navigation";
import { orderDetailHref, orderListState, withOrderNavigation } from "./order-navigation";


const workflowKeys = ["rga_return", "from_order", "from_order_tab", "order_list", "return_customer"] as const;
export type RgaWorkflowContext = Partial<Record<(typeof workflowKeys)[number], string>>;

export function rgaWorkflowContext(input: RgaWorkflowContext): RgaWorkflowContext {
  const uuid = (value?: string) => value && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) ? value : undefined;
  return {
    rga_return: rgaDashboardState(input.rga_return),
    from_order: uuid(input.from_order),
    from_order_tab: input.from_order_tab && ["profile", "shipments", "rga"].includes(input.from_order_tab) ? input.from_order_tab : undefined,
    order_list: orderListState(input.order_list),
    return_customer: uuid(input.return_customer),
  };
}

export function rgaWorkflowFormContext(form: FormData) {
  return rgaWorkflowContext(Object.fromEntries(workflowKeys.map((key) => [key, String(form.get(key) ?? "")])));
}

export function rgaWorkflowHref(module: string, rga: string | undefined, context: RgaWorkflowContext) {
  return withOrderNavigation("/?", { module, rga, ...context });
}

export function rgaWorkflowOrderHref(orderId: string, context: RgaWorkflowContext) {
  return orderId === context.from_order
    ? orderDetailHref(orderId, context.order_list, context.from_order_tab, context.return_customer)
    : orderDetailHref(orderId);
}
