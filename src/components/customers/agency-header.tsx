import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";

type AgencyReference = { id: string; name: string };

export function AgencyBreadcrumb({ agency, title, section }: {
  agency: AgencyReference;
  title?: string;
  section?: { href: string; label: string };
}) {
  return <ErpBreadcrumb>
    <li><Link href="/">ERP Dashboard</Link></li>
    <li><span aria-hidden="true">›</span><Link href="/?module=sales-rep-agencies">Sales Agencies</Link></li>
    <li><span aria-hidden="true">›</span>{title ? <Link href={`/?module=sales-rep-agency&agency=${agency.id}`}>{agency.name}</Link> : <span aria-current="page">{agency.name}</span>}</li>
    {section ? <li><span aria-hidden="true">›</span><Link href={section.href}>{section.label}</Link></li> : null}
    {title ? <li><span aria-hidden="true">›</span><span aria-current="page">{title}</span></li> : null}
  </ErpBreadcrumb>;
}

export function AgencyHeader({ agency, title }: { agency: AgencyReference; title?: string }) {
  return <header className="workspace-header module-dashboard-header">
    <div>
      <AgencyBreadcrumb agency={agency} title={title} />
      <h1>{title ?? agency.name}</h1>
    </div>
  </header>;
}
