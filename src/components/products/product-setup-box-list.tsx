import Link from "next/link";
import { numberFormatter } from "@/lib/formatters";
import { productEditHref, type ProductEditReturn } from "@/lib/product-navigation";
import { DeleteProductBoxButton } from "./delete-product-box-button";
import { ProductEditReturnFields } from "./product-edit-header";

type SavedBox = {
  id: string;
  box_sequence: number;
  box_label: string | null;
  box_width: number | null;
  box_length: number | null;
  box_height: number | null;
  gross_weight: number | null;
  is_required_for_sale: boolean;
};

export function ProductSetupBoxList({ boxes, productId, context, noBoxNeeded, deleteBoxAction }: {
  boxes: SavedBox[];
  productId: string;
  context: ProductEditReturn;
  noBoxNeeded: boolean;
  deleteBoxAction: (data: FormData) => Promise<void>;
}) {
  const boxWeight = (value: number | null) => value === null ? "Not set" : `${numberFormatter.format(value)} lb`;
  const boxDimensions = (box: SavedBox) => {
    const values = [box.box_width, box.box_length, box.box_height];
    return values.every((value) => value === null) ? "Not set" : `${values.map((value) =>
      value === null ? "—" : numberFormatter.format(value)).join(" × ")} in`;
  };

  return (
    <section aria-labelledby="saved-product-boxes" className="product-setup-boxes">
      <div className="panel-title-row">
        <h3 id="saved-product-boxes">Saved Boxes</h3>
        <Link className="text-action" href={productEditHref("edit-product-boxes", productId, context, { packing_only: "1", setup: "product" })}>
          Edit Packing Settings
        </Link>
      </div>
      <p className="field-help">
        {noBoxNeeded
          ? "This product is marked No box needed. Clear that setting in Packing Settings to count required boxes for complete sets."
          : "A complete set needs one of each required box in the same warehouse."}
      </p>
      {boxes.length === 0 ? <p className="fieldset-note">No boxes have been saved yet.</p> : (
        <ul className="product-setup-box-list">
          {boxes.map((box) => (
            <li key={box.id}>
              <div className="product-setup-box-identity">
                <strong>Box {box.box_sequence}</strong>
                <span>{box.box_label || "No label"}</span>
                <small>{box.is_required_for_sale ? "Required Box" : "Optional Box"}</small>
              </div>
              <dl className="product-setup-box-measurements">
                <div><dt>W × D × H</dt><dd>{boxDimensions(box)}</dd></div>
                <div><dt>Gross Weight</dt><dd>{boxWeight(box.gross_weight)}</dd></div>
              </dl>
              <div className="product-setup-box-actions">
                <Link aria-label={`Edit Box ${box.box_sequence}`} className="secondary-action secondary-action--light" href={productEditHref("edit-product-boxes", productId, context, { box_id: box.id, setup: "product" })}>Edit</Link>
                <form action={deleteBoxAction}>
                  <ProductEditReturnFields context={context} />
                  <input name="product_id" type="hidden" value={productId} />
                  <input name="setup_flow" type="hidden" value="product" />
                  <input name="target_box_id" type="hidden" value={box.id} />
                  <input name="box_ids" type="hidden" value={box.id} />
                  <input name="delete_box_ids" type="hidden" value={box.id} />
                  <input name="box_action" type="hidden" value="delete" />
                  <DeleteProductBoxButton sequence={box.box_sequence} />
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
