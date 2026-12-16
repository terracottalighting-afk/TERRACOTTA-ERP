import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import type { ReactNode } from "react";

export function customerProfileBillingHref(customerId: string) {
  return `/?customer=${encodeURIComponent(customerId)}&tab=overview&overview_section=profile`;
}

export function customerFreightTermsHref(customerId: string, notice?: "account_freight_saved" | "dropship_settings_saved") {
  return `/?customer=${encodeURIComponent(customerId)}&tab=overview&overview_section=freight${notice ? `&notice=${notice}` : ""}#freight`;
}

export function CustomerBreadcrumb({ account, accountHref, accountsHref = "/?module=customers", current, previousStep }: {
  account?: { id: string; name: string };
  accountHref?: string;
  accountsHref?: string;
  current?: string;
  previousStep?: ReactNode;
}) {
  return <ErpBreadcrumb>
    <li><Link href="/">ERP Dashboard</Link></li>
    <li><span aria-hidden="true">›</span><Link href={accountsHref}>Customers</Link></li>
    <li><span aria-hidden="true">›</span>{account || current ? <Link href={accountsHref + "#accounts"}>Accounts Dashboard</Link> : <Link aria-current="page" href="#accounts">Accounts Dashboard</Link>}</li>
    {account ? <li>
      <span aria-hidden="true">›</span>
      {current ? <Link href={accountHref ?? `/?customer=${encodeURIComponent(account.id)}`}>{account.name}</Link> : <span aria-current="page">{account.name}</span>}
    </li> : null}
    {previousStep ? <li><span aria-hidden="true">›</span>{previousStep}</li> : null}
    {current ? <li><span aria-hidden="true">›</span><span aria-current="page">{current}</span></li> : null}
  </ErpBreadcrumb>;
}
