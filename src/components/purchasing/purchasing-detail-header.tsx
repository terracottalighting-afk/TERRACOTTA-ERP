import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import type { ReactNode } from "react";

export function PurchasingDetailHeader({ title, breadcrumbLabel = title, purchasingHref = "/?module=purchasing", section, parent, back, actions }: {
  title: string;
  breadcrumbLabel?: string;
  purchasingHref?: string;
  section?: { href: string; label: string };
  parent?: { href: string; label: string };
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <header className="workspace-header module-dashboard-header purchasing-detail-header print-hidden">
      <div>
        <ErpBreadcrumb>
          <li><Link href="/">ERP Dashboard</Link></li>
          <li><span aria-hidden="true">›</span><Link href={purchasingHref}>Purchasing</Link></li>
          {section ? <li><span aria-hidden="true">›</span><Link href={section.href}>{section.label}</Link></li> : null}
          {parent ? <li><span aria-hidden="true">›</span><Link href={parent.href}>{parent.label}</Link></li> : null}
          <li><span aria-hidden="true">›</span><span aria-current="page">{breadcrumbLabel}</span></li>
        </ErpBreadcrumb>
        {actions ? <div className="purchasing-detail-heading-row"><h1>{title}</h1>{actions}</div> : <h1>{title}</h1>}
        {back ? <Link className="context-parent-link" href={back.href}>{back.label}</Link> : null}
      </div>
    </header>
  );
}
