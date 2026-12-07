import { numberFormatter } from "@/lib/formatters";
import { packingForLine, packingVolumeLabel, vendorPackingTotals, type VendorPackingGroup } from "@/lib/vendor-packing-list";

export function ContainerPackingTable({ vendors, hsLabel, showVendorHeadings }: {
  vendors: VendorPackingGroup[];
  hsLabel: string;
  showVendorHeadings: boolean;
}) {
  const rows = vendors.flatMap((vendor) => vendor.lines.map((line, index) => ({
    line,
    packing: packingForLine(line),
    vendorHeading: showVendorHeadings && index === 0 ? vendor.name : undefined,
  })));
  const totals = vendorPackingTotals(rows.map((row) => row.packing));
  const boxCountLabel = (value: number | null) => value === null ? "Not set" : numberFormatter.format(value);

  return (
    <div className="table-wrap">
      <table className="quote-document-table vendor-packing-table">
        <thead><tr><th scope="col">PO Number</th><th scope="col">SKU</th><th scope="col">{hsLabel}</th><th scope="col">Product</th><th scope="col">Units</th><th scope="col">Boxes per Unit</th><th scope="col">Total Boxes</th><th scope="col">Line CBM</th></tr></thead>
        {rows.map(({ line, packing, vendorHeading }) => (
          <tbody key={line.id} className="vendor-packing-product">
            {vendorHeading ? (
              <tr className="container-packing-vendor-heading"><th colSpan={8}><h4>{vendorHeading}</h4></th></tr>
            ) : null}
            <tr className="vendor-packing-main-row">
              <td className="vendor-packing-reference">{line.po_number}</td><td className="vendor-packing-reference">{line.sku}</td>
              <td>{line.hs_code || "Not set"}</td>
              <td>{line.name}</td>
              <td>{numberFormatter.format(packing.units)}</td>
              <td>{boxCountLabel(packing.boxesPerUnit)}</td><td>{boxCountLabel(packing.boxes)}</td><td>{packingVolumeLabel(packing.volume)}</td>
            </tr>
            <tr className="vendor-packing-box-section">
              <td colSpan={8}>
                {packing.boxTypes.length ? (
                  <table aria-label={`Box details for ${line.sku}`} className="vendor-packing-box-table">
                    <thead><tr>
                      <th scope="col">Box Type</th>
                      <th scope="col">Dimensions (W × D × H, in)</th>
                      <th scope="col">CBM per Box</th>
                    </tr></thead>
                    <tbody>
                      {packing.boxTypes.map((box, index) => (
                        <tr key={index}>
                          <td>{box.label}</td>
                          <td>{box.cbm === null ? "Not set" : `${box.width} × ${box.depth} × ${box.height}`}</td>
                          <td>{packingVolumeLabel(box.cbm)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p>No packing box records</p>}
                {packing.unmatchedCount ? <p>The saved carton count differs from the packing setup. Review the box counts before calculating volume.</p> : null}
              </td>
            </tr>
          </tbody>
        ))}
        <tfoot>
          <tr><th colSpan={4} scope="row">Totals</th><td>{numberFormatter.format(totals.units)}</td><td>—</td><td>{boxCountLabel(totals.boxes)}</td><td>{packingVolumeLabel(totals.volume)}</td></tr>
          <tr className="vendor-packing-rounding-note"><td colSpan={8}>CBM totals are calculated from unrounded measurements.</td></tr>
        </tfoot>
      </table>
    </div>
  );
}
