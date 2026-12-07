import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { customerPrimaryShowroomsHref } from "@/lib/primary-showroom-navigation";

export function PrimaryShowroomBreadcrumb({ customerId, customerName, showroomName, editor }: {
  customerId: string;
  customerName: string;
  showroomName: string;
  editor?: { title: string; returnHref: string };
}) {
  return <ErpBreadcrumb className="primary-showroom-breadcrumb">
    <li><Link href="/">ERP Dashboard</Link></li>
    <li><span aria-hidden="true">›</span><Link href="/?module=customers">Customers</Link></li>
    <li><span aria-hidden="true">›</span><Link href={`/?customer=${encodeURIComponent(customerId)}`}>{customerName}</Link></li>
    <li><span aria-hidden="true">›</span><Link href={customerPrimaryShowroomsHref(customerId)}>Primary Showrooms</Link></li>
    <li><span aria-hidden="true">›</span>{editor ? <Link href={editor.returnHref}>{showroomName}</Link> : <span aria-current="page">{showroomName}</span>}</li>
    {editor ? <li><span aria-hidden="true">›</span><span aria-current="page">{editor.title}</span></li> : null}
  </ErpBreadcrumb>;
}
