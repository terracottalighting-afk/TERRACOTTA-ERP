import Link from "next/link";
import { BrandNames } from "@/components/brand-names";
import { completedWarehouseReceivingLabel, containerScheduleSummary, warehouseReceiptDateLabel, type ContainerSchedule } from "@/lib/container-schedule";
import { containerExportDownload, type ContainerExportType } from "@/lib/container-export-download";
import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { dateLabel, label, money, numberFormatter } from "@/lib/formatters";
import { containerDetailHref, containerScheduleEditHref, withPurchasingReturn } from "@/lib/purchasing-navigation";
import { groupContainerPackingLines, packingForLine, packingVolumeLabel, vendorPackingTotals, type ContainerPackingLine, type VendorPackingGroup } from "@/lib/vendor-packing-list";
import { ContainerPackingTable } from "./container-packing-table";
import { ContainerLoadingSheetControls } from "./container-loading-sheet-controls";
import { reportMappingFor, type ReportFieldMapping } from "@/lib/report-settings";

type Container = ContainerSchedule & { id: string; container_number: string; booking_number: string | null; shipping_agency: string | null; vessel_name: string | null; etd: string | null; arrival_port: string | null; consolidation_loading_site: string | null; consolidation_loading_address: string | null; receiving_completed_at: string | null };
type Line = ContainerPackingLine & { packing_dimensions: string[]; unit_cbm: number | null; line_cbm: number | null; quantity_boxes: number; unit_cost: number };
type VendorGroup = VendorPackingGroup<Line>;

const cbm = (value: number | null) => value === null ? "Not set" : `${value.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 6 })} m³`;

export function ContainerLoadingSheetPage({ container, lines, reportMappings, selectedVendorId, exportType, purchasingOrigin, returnTab }: { container: Container | null; lines: Line[]; reportMappings: ReportFieldMapping[]; selectedVendorId?: string; exportType?: string; purchasingOrigin?: string; returnTab?: string }) {
  if (!container) return <section className="dashboard-panel"><div className="form-alert">Container was not found.</div><Link className="secondary-action secondary-action--light" href="/?module=purchasing">Back to Purchasing</Link></section>;
  const backHref = containerDetailHref(container.id, returnTab, purchasingOrigin);
  const backTab = new URLSearchParams(backHref.slice(2)).get("container_tab");
  const baseHref = withPurchasingReturn(`/?module=container-loading-sheets&container=${container.id}&container_tab=${backTab}`, purchasingOrigin);
  const vendors = groupContainerPackingLines(lines);
  const selectedVendor = selectedVendorId ? vendors.find((vendor) => vendor.id === selectedVendorId) ?? null : null;
  const booked = container.container_status === "booked";
  const requestedExport = exportType === "vendor_product_list" || exportType === "vendor_invoice" || exportType === "packing_list" ? exportType : null;

  if (selectedVendor && requestedExport === "vendor_product_list") return <PackingListDocument container={container} reportMappings={reportMappings} vendors={[selectedVendor]} booked={booked} purchasingOrigin={purchasingOrigin} />;
  if (booked) return <BookedLoadingSheet baseHref={baseHref} backHref={backHref} container={container} reportMappings={reportMappings} selectedVendor={selectedVendor} vendors={vendors} />;
  if (requestedExport === "packing_list") return <PackingListDocument exportIndexHref={baseHref} container={container} reportMappings={reportMappings} vendors={vendors} purchasingOrigin={purchasingOrigin} />;
  if (selectedVendor && requestedExport === "vendor_invoice") return <VendorInvoice baseHref={baseHref} container={container} vendor={selectedVendor} />;
  return <PostBookingExportIndex baseHref={baseHref} backHref={backHref} vendors={vendors} />;
}

function BookedLoadingSheet({ baseHref, backHref, container, reportMappings, selectedVendor, vendors }: { baseHref: string; backHref: string; container: Container; reportMappings: ReportFieldMapping[]; selectedVendor: VendorGroup | null; vendors: VendorGroup[] }) {
  if (selectedVendor) {
    const totals = totalsFor(selectedVendor.lines);
    return <section className="quote-document-page"><div className="quote-document-controls"><Link className="secondary-action" href={baseHref}>Back to Vendor Loading Sheets</Link><ContainerLoadingSheetControls containerNumber={container.container_number} recipientEmail={selectedVendor.email} vendorName={selectedVendor.name} /></div><article className="quote-document loading-sheet"><DocumentHeader container={container} subtitle={selectedVendor.name} title="Container Loading Sheet" /><LoadingSite container={container} /><ProductTable lines={selectedVendor.lines} reportMappings={reportMappings} /><Totals totals={totals} /></article></section>;
  }
  return <section className="dashboard-panel"><section className="form-header"><div><span className="eyebrow">Container Shipment</span><h2>Vendor Loading Sheets</h2><p>{container.container_number} · Select a vendor to download or email its product loading list.</p></div><Link className="secondary-action secondary-action--light" href={backHref}>Back to Container</Link></section><article className="data-section"><div className="section-title"><h3>Vendors in Container</h3><span>{vendors.length}</span></div><VendorTable vendors={vendors} renderActions={(vendor) => <Link className="text-action" href={`${baseHref}&loading_vendor=${vendor.id}`}>Export Loading Sheet</Link>} /></article></section>;
}

function PostBookingExportIndex({ baseHref, backHref, vendors }: { baseHref: string; backHref: string; vendors: VendorGroup[] }) {
  return (
    <section className="dashboard-panel container-export-panel">
      <div className="container-export-toolbar">
        <p>View the complete packing list for all vendors before downloading it. Each vendor row also has its own loaded product list and a separate invoice based on purchase order costs.</p>
        <div className="container-export-actions">
          <Link className="secondary-action secondary-action--light" href={backHref}>Back to Container</Link>
          <Link className="primary-action" href={`${baseHref}&export_type=packing_list`}>View Complete Packing List</Link>
        </div>
      </div>
      <article className="data-section">
        <div className="section-title"><h2>Vendor Export Data</h2><span>{vendors.length}</span></div>
        <VendorTable showTotals vendors={vendors} renderActions={(vendor) => (
          <div className="container-export-row-actions">
            <Link className="table-link" href={`${baseHref}&loading_vendor=${vendor.id}&export_type=vendor_product_list`}>Loaded Product List</Link>
            <Link className="table-link" href={`${baseHref}&loading_vendor=${vendor.id}&export_type=vendor_invoice`}>Vendor Invoice</Link>
          </div>
        )} />
      </article>
    </section>
  );
}

function LoadingSite({ container }: { container: Container }) {
  return <section className="loading-site-callout"><span>Send Products To</span><strong>{container.consolidation_loading_site || "Loading site not set"}</strong><p className="preserve-lines">{container.consolidation_loading_address || "Please contact the purchasing team for loading instructions."}</p></section>;
}

function PackingListDocument({ exportIndexHref, container, reportMappings, vendors, booked, purchasingOrigin }: {
  exportIndexHref?: string; container: Container; reportMappings: ReportFieldMapping[];
  vendors: VendorGroup[]; booked?: boolean; purchasingOrigin?: string;
}) {
  const vendorName = exportIndexHref ? undefined : vendors[0]?.name;
  const type: ContainerExportType = exportIndexHref ? "packing_list" : "vendor_product_list";
  const title = exportIndexHref ? "Complete Container Packing List" : "Vendor Load Packing List";
  const hsLabel = reportMappingFor(reportMappings, "container_packing_list", "hs_code")?.display_label ?? "HS";
  const schedule = containerScheduleSummary(container);

  return (
    <section className="quote-document-page vendor-packing-page">
      {exportIndexHref ? (
        <div className="quote-document-controls">
          <Link className="secondary-action secondary-action--light" href={exportIndexHref}>Back to Export Loading Data</Link>
          <PdfDownloadButton {...containerExportDownload("packing_list", container)} label="Download PDF" />
        </div>
      ) : null}
      {schedule.warnings.length ? (
        <aside className="vendor-packing-date-review print-hidden" aria-label="Internal shipment date review">
          <details>
            <summary>Review Dates</summary>
            <ul>{schedule.warnings.map(({ message }) => <li key={message}>{message}</li>)}</ul>
            {schedule.receiptBeforeDeparture ? (
              <p>Check <Link className="text-action" href={containerScheduleEditHref(container.id, purchasingOrigin)}>Actual Vessel Departure in Schedule</Link> against the carrier record.
                If the carrier confirms that date, reconcile the posted receipt using the <Link className="text-action" href={containerDetailHref(container.id, "delivery_report", purchasingOrigin)}>Delivery Report</Link>.
              </p>
            ) : (
              <p>Compare the dates in <Link className="text-action" href={containerScheduleEditHref(container.id, purchasingOrigin)}>Container Schedule</Link> with the carrier’s records.
                {container.warehouse_delivery_date || container.receiving_completed_at ? <> Check receiving records in the <Link className="text-action" href={containerDetailHref(container.id, "delivery_report", purchasingOrigin)}>Delivery Report</Link>.</> : null}
              </p>
            )}
          </details>
          <Link className="text-action" href={containerDetailHref(container.id, "profile", purchasingOrigin)}>Open container {container.container_number}</Link>
        </aside>
      ) : null}
      <article className="quote-document vendor-packing-document" data-container-export={type} data-container-number={container.container_number} data-vendor-name={vendorName}>
        <VendorPackingHeader container={container} subtitle={vendorName ?? "All vendors"} title={title} historicalEta={schedule.historicalEta} />
        {booked ? <LoadingSite container={container} /> : null}
        <section className="loading-sheet-products">
          <h3>{booked ? "Products to Load" : "Packed Products"}</h3>
          <ContainerPackingTable vendors={vendors} hsLabel={hsLabel} showVendorHeadings={Boolean(exportIndexHref)} />
        </section>
      </article>
    </section>
  );
}

function VendorPackingHeader({ container, subtitle, title, historicalEta }: { container: Container; subtitle: string; title: string; historicalEta: boolean }) {
  const delivered = Boolean(container.warehouse_delivery_date) || ["delivered", "delivered_with_exceptions"].includes(container.container_status);
  const details = [
    ["Shipping Agency", container.shipping_agency || "Not set"],
    ["Vessel", container.vessel_name || "Not set"],
    ["Arrival Port", container.arrival_port || "Not set"],
    ["Status", completedWarehouseReceivingLabel(container.container_status, container.receiving_completed_at) ?? (container.container_status === "loaded" ? "Loaded / Factory Exited" : label(container.container_status))],
    ...(delivered ? [[warehouseReceiptDateLabel, dateLabel(container.warehouse_delivery_date)]] : []),
    ...(delivered || container.actual_vessel_departure_date ? [["Actual Vessel Departure", dateLabel(container.actual_vessel_departure_date)]] : []),
    ...(delivered || container.arrival_date ? [["Actual Port Arrival", dateLabel(container.arrival_date)]] : []),
    [delivered || container.actual_vessel_departure_date ? "Historical Departure Estimate" : "Expected Departure", dateLabel(container.etd)],
    [historicalEta || delivered || container.arrival_date ? "Historical Arrival Estimate" : "Expected Arrival", dateLabel(container.eta)],
  ];
  return (
    <header className="vendor-packing-header">
      <div className="vendor-packing-title-row">
        <div><span className="eyebrow"><BrandNames /></span><h2>{title}</h2><p>{subtitle}</p></div>
        <dl className="vendor-packing-identifiers">
          <div><dt>Container</dt><dd>{container.container_number}</dd></div>
          <div><dt>Booking Number</dt><dd>{container.booking_number || "Not set"}</dd></div>
        </dl>
      </div>
      <dl className="vendor-packing-details">
        {details.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
    </header>
  );
}

function VendorInvoice({ baseHref, container, vendor }: { baseHref: string; container: Container; vendor: VendorGroup }) {
  const total = vendor.lines.reduce((sum, line) => sum + line.quantity_packed * line.unit_cost, 0);
  return (
    <section className="quote-document-page vendor-packing-page">
      <div className="quote-document-controls">
        <Link className="secondary-action secondary-action--light" href={baseHref}>Back to Export Loading Data</Link>
        <PdfDownloadButton {...containerExportDownload("vendor_invoice", container, vendor)} label="Download Vendor Invoice PDF" />
      </div>
      <article className="quote-document vendor-packing-document vendor-invoice-export-document" data-container-export="vendor_invoice" data-container-number={container.container_number} data-vendor-name={vendor.name}>
        <VendorPackingHeader container={container} subtitle={vendor.name} title="Vendor Invoice" historicalEta={containerScheduleSummary(container).historicalEta} />
        <section className="loading-sheet-products">
          <h3>Packed Products</h3>
          <div className="table-wrap">
            <table className="quote-document-table vendor-invoice-export-table">
              <thead><tr><th scope="col">PO Number</th><th scope="col">SKU</th><th scope="col">Product</th><th scope="col">Units</th><th scope="col">Unit Cost</th><th scope="col">Line Total</th></tr></thead>
              <tbody>
                {vendor.lines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.po_number}</td><td>{line.sku}</td><td>{line.name}</td><td>{numberFormatter.format(line.quantity_packed)}</td>
                    <td>{money(line.unit_cost)}</td><td>{money(line.quantity_packed * line.unit_cost)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th colSpan={5} scope="row">Invoice Total</th><td>{money(total)}</td></tr></tfoot>
            </table>
          </div>
        </section>
      </article>
    </section>
  );
}

function DocumentHeader({ container, subtitle, title }: { container: Container; subtitle?: string; title: string }) {
  return (
    <header className="quote-document-header loading-sheet-header">
      <div><span className="eyebrow"><BrandNames /></span><h2>{title}</h2>{subtitle ? <p>{subtitle}</p> : null}</div>
      <dl className="loading-sheet-metadata">
        <div><dt>Container</dt><dd>{container.container_number}</dd></div>
        <div><dt>Booking Number</dt><dd>{container.booking_number || "Not set"}</dd></div>
        <div><dt>Shipping Agency</dt><dd>{container.shipping_agency || "Not set"}</dd></div>
        <div><dt>Vessel</dt><dd>{container.vessel_name || "Not set"}</dd></div>
        <div><dt>Expected Departure</dt><dd>{dateLabel(container.etd)}</dd></div>
        <div><dt>Expected Arrival</dt><dd>{dateLabel(container.eta)}</dd></div>
        <div><dt>Arrival Port</dt><dd>{container.arrival_port || "Not set"}</dd></div>
      </dl>
    </header>
  );
}

function ProductTable({ lines, reportMappings }: { lines: Line[]; reportMappings: ReportFieldMapping[] }) { const hsLabel = reportMappingFor(reportMappings, "container_packing_list", "hs_code")?.display_label ?? "HS"; return <section className="loading-sheet-products"><h3>Products to Load</h3><table className="quote-document-table"><thead><tr><th>PO #</th><th>SKU</th><th>{hsLabel}</th><th>Product</th><th>Qty</th><th>Pcs/Ctn</th><th>Packing W × D × H</th><th>Unit CBM</th><th>Line CBM</th></tr></thead><tbody>{lines.map((line) => <tr key={line.id}><td>{line.po_number}</td><td>{line.sku}</td><td>{line.hs_code || "Not set"}</td><td>{line.name}</td><td>{numberFormatter.format(line.quantity_packed)}</td><td>{numberFormatter.format(line.pieces_per_carton)}</td><td>{dimensions(line)}</td><td>{cbm(line.unit_cbm)}</td><td>{cbm(line.line_cbm)}</td></tr>)}</tbody></table></section>; }
function VendorTable({ renderActions, showTotals = false, vendors }: { renderActions: (vendor: VendorGroup) => React.ReactNode; showTotals?: boolean; vendors: VendorGroup[] }) {
  if (!vendors.length) return <p className="fieldset-note">No vendor products have been loaded into this container.</p>;
  const rows = vendors.map((vendor) => ({ vendor, totals: showTotals ? vendorPackingTotals(vendor.lines.map(packingForLine)) : null }));
  const totals = showTotals ? vendorPackingTotals(rows.flatMap((row) => row.totals ? [row.totals] : [])) : null;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th scope="col">Vendor</th><th scope="col">Contact Email</th><th scope="col">Product Lines</th><th scope="col">Packed Units</th><th scope="col">CBM</th><th scope="col">Actions</th></tr></thead>
        <tbody>
          {rows.map(({ vendor, totals: packing }) => {
            const quantity = packing?.units ?? vendor.lines.reduce((sum, line) => sum + line.quantity_packed, 0);
            const volume = packing ? packingVolumeLabel(packing.volume) : cbm(vendor.lines.reduce((sum, line) => sum + (line.line_cbm ?? 0), 0));
            return (
              <tr key={vendor.id}>
                <td>{vendor.name}</td><td>{vendor.email || "Not set"}</td><td>{numberFormatter.format(vendor.lines.length)}</td>
                <td>{numberFormatter.format(quantity)}</td><td>{volume}</td><td>{renderActions(vendor)}</td>
              </tr>
            );
          })}
        </tbody>
        {totals ? (
          <tfoot><tr>
            <th colSpan={2} scope="row">Container Totals</th>
            <td>{numberFormatter.format(vendors.reduce((sum, vendor) => sum + vendor.lines.length, 0))}</td>
            <td>{numberFormatter.format(totals.units)}</td><td>{packingVolumeLabel(totals.volume)}</td><td />
          </tr></tfoot>
        ) : null}
      </table>
    </div>
  );
}
function Totals({ totals }: { totals: { boxes: number; cbm: number; quantity: number } }) { return <><div className="quote-document-total"><span>Total Qty to Load</span><strong>{numberFormatter.format(totals.quantity)}</strong></div><div className="quote-document-total"><span>Total Qty of Boxes</span><strong>{numberFormatter.format(totals.boxes)}</strong></div><div className="quote-document-total"><span>Total CBM</span><strong>{cbm(totals.cbm)}</strong></div></>; }
function dimensions(line: Line) { return line.packing_dimensions.length ? line.packing_dimensions.map((dimension) => <div key={dimension}>{dimension}</div>) : "Not set"; }
function totalsFor(lines: Line[]) { return { boxes: lines.reduce((sum, line) => sum + line.quantity_boxes, 0), cbm: lines.reduce((sum, line) => sum + (line.line_cbm ?? 0), 0), quantity: lines.reduce((sum, line) => sum + line.quantity_packed, 0) }; }
