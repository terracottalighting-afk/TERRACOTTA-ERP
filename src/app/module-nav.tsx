export function ModuleNav({ activeModule }: { activeModule: string }) {
  const isCustomerModule = ["customers", "add-customer", "obsolete-customers"].includes(activeModule);
  const isProductModule = ["products", "product-parts", "discontinued-products", "add-product"].includes(activeModule) || activeModule.startsWith("edit-product-");
  const isOrderModule = ["orders", "quotes", "new-order"].includes(activeModule);
  const isRgaModule = ["rga", "create-rga"].includes(activeModule);

  return (
    <nav className="module-nav" aria-label="ERP modules">
      <a className={isCustomerModule ? "nav-link--active" : undefined} href="/?module=customers">Customers</a>
      <a className={["sales-rep-agencies", "sales-rep-agency", "sales-rep-agency-edit"].includes(activeModule) ? "nav-link--active" : undefined} href="/?module=sales-rep-agencies">Sales Agencies</a>
      <a className={isProductModule ? "nav-link--active" : undefined} href="/?module=products">Products</a>
      <a aria-label="Order & Quote Dashboard" className={isOrderModule ? "nav-link--active" : undefined} href="/?module=orders">Orders</a>
      <a className={activeModule === "shipping" ? "nav-link--active" : undefined} href="/?module=shipping">Shipments</a>
      <a className={activeModule === "invoices" ? "nav-link--active" : undefined} href="/?module=invoices">Financial</a>
      <a className={activeModule === "ar" ? "nav-link--active" : undefined} href="/?module=ar">Payments / AR</a>
      <a className={isRgaModule ? "nav-link--active" : undefined} href="/?module=rga">RGA</a>
      <a className={["warehouse", "inventory"].includes(activeModule) ? "nav-link--active" : undefined} href="/?module=warehouse">Warehouse</a>
      <a className={activeModule === "purchasing" ? "nav-link--active" : undefined} href="/?module=purchasing">Purchasing</a>
      <a className={activeModule === "reports" ? "nav-link--active" : undefined} href="/?module=reports">Reports</a>
      <a className={activeModule === "data-export" ? "nav-link--active" : undefined} href="/?module=data-export">Data Export</a>
      <a className={activeModule === "admin" ? "nav-link--active" : undefined} href="/?module=admin">Admin</a>
    </nav>
  );
}
