"use client";

import { createContext, useContext, type ReactNode } from "react";

const ErpAccountContext = createContext<ReactNode>(null);

export function ErpHeaderProvider({ account, children }: { account: ReactNode; children: ReactNode }) {
  return <ErpAccountContext.Provider value={account}>{children}</ErpAccountContext.Provider>;
}

export function ErpHeaderAccount({ fallback = false }: { fallback?: boolean }) {
  const account = useContext(ErpAccountContext);
  return account ? (
    <nav aria-label="ERP account" className={`erp-account-nav print-hidden${fallback ? " erp-account-nav--fallback" : ""}`}>
      {account}
    </nav>
  ) : null;
}

export function ErpHeaderRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className ? `erp-header-row ${className}` : "erp-header-row"}>
      {children}
      <ErpHeaderAccount />
    </div>
  );
}

export function ErpBreadcrumb({ children, className, showAccount = true }: {
  children: ReactNode;
  className?: string;
  showAccount?: boolean;
}) {
  const breadcrumb = (
    <nav aria-label="Breadcrumb" className={className && !showAccount ? `module-dashboard-breadcrumb ${className}` : "module-dashboard-breadcrumb"}>
      <ol>{children}</ol>
    </nav>
  );
  return showAccount ? <ErpHeaderRow className={className}>{breadcrumb}</ErpHeaderRow> : breadcrumb;
}
