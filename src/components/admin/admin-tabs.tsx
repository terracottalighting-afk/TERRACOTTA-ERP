import { adminTabs } from "./admin-tab-config";

export function AdminTabs({ activeTab }: { activeTab: string }) {
  return <nav aria-label="Administration sections" className="admin-box-tabs">{adminTabs.map((tab) => <a aria-current={activeTab === tab.id ? "page" : undefined} className="admin-box-tab" href={`/?module=admin&admin_tab=${tab.id}`} key={tab.id}>{tab.label}</a>)}</nav>;
}
