import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";

export function OrderBreadcrumb({ listHref, orderNumber, destination, showAccount }: {
  listHref: string;
  orderNumber: string;
  destination?: { orderHref: string; title: string; orderLinkLabel?: string };
  showAccount?: boolean;
}) {
  return (
    <ErpBreadcrumb showAccount={showAccount}>
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href={listHref}>Orders &amp; Quotes</Link></li>
      <li><span aria-hidden="true">›</span>{destination
        ? destination.orderLinkLabel
          ? <Link href={destination.orderHref}>{destination.orderLinkLabel}</Link>
          : <OrderReturnLink href={destination.orderHref} number={orderNumber} />
        : <span aria-current="page">{orderNumber}</span>}</li>
      {destination ? <li><span aria-hidden="true">›</span><span aria-current="page">{destination.title}</span></li> : null}
    </ErpBreadcrumb>
  );
}

export function OrderReturnLink({ href, number }: { href: string; number: string }) {
  return <Link className="context-parent-link" href={href}>Back to Order {number}</Link>;
}
