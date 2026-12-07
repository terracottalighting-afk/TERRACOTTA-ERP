import { adminAreaGroups, type AdminArea } from "./admin-tab-config";

function AdminAreaLinks({ activeArea }: { activeArea: AdminArea }) {
  return <nav aria-label="Admin areas" className="admin-area-nav">
    {adminAreaGroups.map((group) => <div key={group.label}>
      <p>{group.label}</p>
      <ul aria-label={group.label} role="list">
        {group.areas.map((area) => <li key={area.id}>
          <a aria-current={activeArea.id === area.id ? "page" : undefined} href={`/?module=admin&admin_tab=${area.id}`}>
            {area.label}
            {activeArea.id === area.id ? <span aria-hidden="true">✓</span> : null}
          </a>
        </li>)}
      </ul>
    </div>)}
  </nav>;
}

export function AdminTabs({ activeArea }: { activeArea: AdminArea }) {
  return <div className="admin-area-picker">
    <div className="admin-area-desktop"><AdminAreaLinks activeArea={activeArea} /></div>
    <details className="admin-area-mobile">
      <summary><span>Admin area</span><strong>{activeArea.label}</strong></summary>
      <AdminAreaLinks activeArea={activeArea} />
    </details>
  </div>;
}
