import { purchasingReturnState, withPurchasingReturn } from "@/lib/purchasing-navigation";
import { validQaId } from "@/lib/vendor-qa-report-data";

export function vendorQaContext(path: string, origin?: string, line?: string) {
  const params = new URLSearchParams();
  const savedOrigin = purchasingReturnState(origin);
  if (savedOrigin) params.set("purchasing_return", savedOrigin);
  if (line && validQaId(line)) params.set("qa_line", line);
  return params.size ? `${path}?${params}` : path;
}

export function vendorQaReturnLinks(poId: string, origin?: string, line?: string) {
  const order = `/?module=vendor-purchase-order&purchase_order=${encodeURIComponent(poId)}`;
  const qaLine = line && validQaId(line) ? `&qa_line=${encodeURIComponent(line)}` : "";
  return { order: withPurchasingReturn(order, origin), qa: withPurchasingReturn(`${order}&po_tab=ex_factory_qa${qaLine}`, origin) };
}
