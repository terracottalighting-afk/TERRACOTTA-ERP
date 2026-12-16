const moduleGroups = [
  {
    title: "Sales",
    modules: [
      { id: "customers", title: "Customers", description: "Find customer accounts by name." },
      { id: "sales-rep-agencies", title: "Sales Agencies", description: "Browse agency names and codes." },
      { id: "orders", title: "Orders", description: "Check order and quote status.", accessibleName: "Order & Quote Dashboard" },
      { id: "rga", title: "RGA", description: "Track return authorizations and resolutions." },
    ],
  },
  {
    title: "Products & Fulfillment",
    modules: [
      { id: "products", title: "Products", description: "Look up product names by SKU." },
      { id: "purchasing", title: "Purchasing", description: "Manage vendors and purchase orders." },
      { id: "warehouse", title: "Warehouse", description: "Receive stock and manage warehouse locations." },
      { id: "shipping", title: "Shipments", description: "Prepare shipments and review backorders." },
    ],
  },
  {
    title: "Business & Administration",
    modules: [
      { id: "invoices", title: "Financial", description: "Review invoices, payments, and bills." },
      { id: "reports", title: "Reports", description: "Review record counts across your listings." },
      { id: "data-export", title: "Data Export", description: "Export ERP data with saved mappings." },
      { id: "admin", title: "Admin", description: "Review roles and configured permissions." },
    ],
  },
];

const moduleIconPaths: Record<string, string> = {
  customers: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10 10v-2a4 4 0 0 0-3-4m0-12a4 4 0 0 1 0 8",
  "sales-rep-agencies": "M9 3h6v5H9zM3 16h6v5H3zm12 0h6v5h-6zM12 8v4m-6 4v-4h12v4",
  orders: "M6 5H4v16h16V5h-2m-9-2h6v5H9zM8 12h8m-8 4h8",
  rga: "M9 5 4 10l5 5m-5-5h10a5 5 0 0 1 0 10h-2",
  products: "m12 3 9 5v9l-9 5-9-5V8l9-5Zm-9 5 9 5 9-5m-9 5v9M7.5 5.5l9 5",
  purchasing: "M3 4h2l3 11h10l3-7H6m4 12h.01m7 0h.01M10 19a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm7 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
  warehouse: "M3 21V8l9-5 9 5v13H3zm5 0v-9h8v9m-8-5h8",
  shipping: "M3 5h12v12H3zm12 4h4l3 4v4h-7M9 17a2 2 0 1 1-4 0m15 0a2 2 0 1 1-4 0",
  invoices: "M4 6h16v12H4zM8 12h.01m8 0h.01m-4 2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  reports: "M4 3v17h17M8 16v-4m5 4V7m5 9v-6",
  "data-export": "M12 3v12m-4-4 4 4 4-4M4 15v6h16v-6",
  admin: "M4 7h7m4 0h5M4 17h4m4 0h8M11 4v6m-3 4v6",
};

export const erpModuleIds = moduleGroups.flatMap(({ modules }) => modules.map(({ id }) => id));

export function ModuleNav({ links }: { links: Record<string, string | null> }) {
  return (
    <nav aria-label="ERP modules" className="erp-home-navigation">
      {moduleGroups.filter(group => group.modules.some(m => links[m.id])).map((group, index) => (
        <section aria-labelledby={`erp-module-group-${index}`} className="erp-home-group" key={group.title}>
          <h2 id={`erp-module-group-${index}`}>{group.title}</h2>
          <div className="erp-home-modules">
            {group.modules.filter(m => links[m.id]).map(({ id, title, description, accessibleName }) => {
              const href = links[id];
              const descriptionId = `erp-module-description-${id}`;
              const content = <>
                <span className="erp-module-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" focusable="false">
                    <path d={moduleIconPaths[id]} />
                  </svg>
                </span>
                <span className="erp-module-copy">
                  <strong>{title}</strong>
                  <span id={descriptionId}>{href ? description : "You do not have access"}</span>
                </span>
                {href ? <svg className="erp-module-arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <path d="M3 8h9M8 4l4 4-4 4" />
                </svg> : null}
              </>;
              return href ? (
                <a className="erp-module-card" aria-label={accessibleName ?? title} aria-describedby={descriptionId} href={href} key={id}>{content}</a>
              ) : (
                <div className="erp-module-card" role="link" aria-disabled="true" aria-label={accessibleName ?? title} aria-describedby={descriptionId} key={id}>{content}</div>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );
}
