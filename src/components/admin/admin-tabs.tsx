"use client";

import { useEffect, useRef } from "react";

const tabs = [
  { id: "users", label: "Users and Roles" },
  { id: "brands", label: "Brands" },
  { id: "products", label: "Product Settings" },
  { id: "warehouse", label: "Warehouse Settings" },
  { id: "territory", label: "Territory Settings" },
  { id: "customers", label: "Customer Settings" },
  { id: "freight", label: "Freight Settings" },
  { id: "purchasing", label: "Purchasing" },
  { id: "ex_factory_qa", label: "Ex-Factory QA" },
  { id: "reports", label: "Report Settings" },
  { id: "data_export", label: "Data Export" },
];

export function AdminTabs({ activeTab }: { activeTab: string }) {
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = tabsRef.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !selected) return;
    const left = strip.scrollLeft + selected.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - selected.clientWidth) / 2;
    strip.scrollTo({ left, behavior: "auto" });
  }, [activeTab]);
  return <nav aria-label="Administration sections" className="tab-strip" ref={tabsRef}>{tabs.map((tab) => <a aria-current={activeTab === tab.id ? "page" : undefined} href={`/?module=admin&admin_tab=${tab.id}`} key={tab.id}>{tab.label}</a>)}</nav>;
}
