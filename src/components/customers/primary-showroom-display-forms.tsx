import Link from "next/link";

import { EmptyState, ModulePlaceholder, StatusBadge } from "@/components/ui";
import { dateLabel } from "@/lib/formatters";
import { PrimaryShowroomBreadcrumb } from "@/components/customers/primary-showroom-breadcrumb";
import { primaryShowroomDashboardUrl } from "@/lib/primary-showroom-navigation";
import { AddPrimaryShowroomDisplayFields } from "@/components/customers/add-primary-showroom-display-fields";
import type { AddShowroomDisplayState, ShowroomDisplayOrder } from "@/lib/primary-showroom-display-types";

type ShowroomContext = {
  location: {
    address: string;
    location_name: string;
  };
};

type ImportLine = {
  alreadyImported: boolean;
  discountPercent: number;
  id: string;
  name: string;
  quantityShipped: number;
  sku: string;
};

type ImportOrder = {
  customerPoNumber: string;
  orderDate: string | null;
  salesOrderNumber: string;
  shipDate: string | null;
  lines: ImportLine[];
};

type ImportPoOption = {
  isShowroomLocation: boolean;
  locationName: string;
  poNumber: string;
  salesOrderNumber: string;
  shipDate: string | null;
};

function DashboardLink({ customerId, enrollmentId }: { customerId: string; enrollmentId: string }) {
  return <Link className="secondary-action secondary-action--light" href={primaryShowroomDashboardUrl(customerId, enrollmentId, "displays")}>Back to Displays</Link>;
}

export async function AddPrimaryShowroomDisplayForm({
  customerId,
  enrollmentId,
  error,
  loadCustomer,
  loadShowroom,
  getOrders,
  saveAction,
}: {
  customerId?: string;
  enrollmentId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<{ name: string }>;
  loadShowroom: (customerId: string, enrollmentId: string) => Promise<ShowroomContext>;
  getOrders: (customerId: string, enrollmentId: string, productId: string) => Promise<ShowroomDisplayOrder[]>;
  saveAction: (customerId: string, enrollmentId: string, previous: AddShowroomDisplayState, formData: FormData) => Promise<AddShowroomDisplayState>;
}) {
  if (!customerId || !enrollmentId) return <ModulePlaceholder moduleName="Adding a display requires a selected primary showroom" />;
  const [customer, showroom] = await Promise.all([loadCustomer(customerId), loadShowroom(customerId, enrollmentId)]);
  const dashboardHref = primaryShowroomDashboardUrl(customerId, enrollmentId, "displays");

  return <>
    <PrimaryShowroomBreadcrumb customerId={customerId} customerName={customer.name} showroomName={showroom.location.location_name} editor={{ title: "Add Display", returnHref: dashboardHref }} />
    <section className="dashboard-panel customer-account-editor">
    <header className="record-hero customer-account-editor-header">
      <div><h1>Add Display</h1><p>{[showroom.location.location_name, showroom.location.address].filter(Boolean).join(" · ")}</p></div>
    </header>
    {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}
    <AddPrimaryShowroomDisplayFields cancelHref={dashboardHref} getOrders={getOrders.bind(null, customerId, enrollmentId)} saveAction={saveAction.bind(null, customerId, enrollmentId)} />
  </section></>;
}

export async function ImportPrimaryShowroomDisplaysForm({
  customerId,
  enrollmentId,
  error,
  poNumber,
  importAction,
  loadImportOptions,
  loadImportOrder,
}: {
  customerId?: string;
  enrollmentId?: string;
  error?: string;
  poNumber?: string;
  importAction: (formData: FormData) => void | Promise<void>;
  loadImportOptions: (customerId: string, enrollmentId: string) => Promise<{ periodMonths: number; pos: ImportPoOption[] }>;
  loadImportOrder: (customerId: string, enrollmentId: string, poNumber: string) => Promise<{ error?: string; order: ImportOrder | null }>;
}) {
  if (!customerId || !enrollmentId) return <ModulePlaceholder moduleName="Importing displays requires a selected primary showroom" />;
  const [options, result] = await Promise.all([
    loadImportOptions(customerId, enrollmentId),
    poNumber ? loadImportOrder(customerId, enrollmentId, poNumber) : Promise.resolve({ error: undefined, order: null }),
  ]);

  return <section className="dashboard-panel">
    <section className="form-header">
      <div><span className="eyebrow">Primary Showroom</span><h2>Import Displays from PO</h2><p>Only shipped items sent to this showroom location can be imported.</p></div>
      <DashboardLink customerId={customerId} enrollmentId={enrollmentId} />
    </section>
    {error || result.error ? <div className="form-alert">{decodeURIComponent(error ?? result.error ?? "")}</div> : null}
    <article className="data-section">
      <div className="section-title"><div><h3>Shipped POs From the Last {options.periodMonths} Months</h3><p>Choose a PO shipped to this primary showroom to review its items.</p></div><span>{options.pos.length}</span></div>
      {options.pos.length === 0 ? <EmptyState text="No shipped POs are available for this account in the selected period." /> : <div className="table-wrap"><table><thead><tr><th>Customer PO</th><th>Order</th><th>Shipped Date</th><th>Ship-to Location</th><th>Action</th></tr></thead><tbody>{options.pos.map((po) => <tr key={`${po.salesOrderNumber}:${po.poNumber}`}><td>{po.poNumber}</td><td>{po.salesOrderNumber}</td><td>{dateLabel(po.shipDate)}</td><td>{po.locationName}</td><td>{po.isShowroomLocation ? <Link className="text-action" href={`/?module=primary-showroom-display-import&customer=${customerId}&primary_showroom=${enrollmentId}&primary_showroom_po=${encodeURIComponent(po.poNumber)}`}>Select PO</Link> : <span className="muted-text">Different ship-to</span>}</td></tr>)}</tbody></table></div>}
    </article>
    {result.order ? <form action={importAction} className="customer-form">
      <input name="customer_id" type="hidden" value={customerId} /><input name="enrollment_id" type="hidden" value={enrollmentId} /><input name="customer_po_number" type="hidden" value={result.order.customerPoNumber} />
      <fieldset><legend>Shipped Display Items</legend>
        <p>Order {result.order.salesOrderNumber} · PO {result.order.customerPoNumber} · Shipped {dateLabel(result.order.shipDate)}. Select the items to add as active floor displays.</p>
        {result.order.lines.length === 0 ? <EmptyState text="This PO has no shipped items available to import." /> : <div className="table-wrap"><table><thead><tr><th>Import</th><th>SKU</th><th>Name</th><th>Shipped Qty</th><th>Discount</th><th>Status</th></tr></thead><tbody>{result.order.lines.map((line) => <tr key={line.id}><td><input defaultChecked={!line.alreadyImported} disabled={line.alreadyImported} name="sales_order_line_id" type="checkbox" value={line.id} /></td><td>{line.sku}</td><td>{line.name}</td><td>{line.quantityShipped}</td><td>{line.discountPercent}%</td><td>{line.alreadyImported ? <StatusBadge tone="neutral" value="Already imported" /> : <StatusBadge tone="good" value="Ready" />}</td></tr>)}</tbody></table></div>}
      </fieldset>
      <div className="form-actions"><button className="primary-action" type="submit">Import Selected Displays</button><DashboardLink customerId={customerId} enrollmentId={enrollmentId} /></div>
    </form> : null}
  </section>;
}
