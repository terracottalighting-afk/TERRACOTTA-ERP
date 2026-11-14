"use client";

import { useEffect, useRef } from "react";
import { adminTabs } from "./admin-tab-config";

export function AdminTabs({ activeTab }: { activeTab: string }) {
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = tabsRef.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !selected) return;
    const left = strip.scrollLeft + selected.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - selected.clientWidth) / 2;
    strip.scrollTo({ left, behavior: "auto" });
  }, [activeTab]);
  return <nav aria-label="Administration sections" className="tab-strip" ref={tabsRef}>{adminTabs.map((tab) => <a aria-current={activeTab === tab.id ? "page" : undefined} href={`/?module=admin&admin_tab=${tab.id}`} key={tab.id}>{tab.label}</a>)}</nav>;
}
