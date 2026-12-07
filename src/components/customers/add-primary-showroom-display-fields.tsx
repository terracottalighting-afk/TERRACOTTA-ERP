"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { dateLabel } from "@/lib/formatters";
import { showroomDisplayStatuses, type AddShowroomDisplayState, type ShowroomDisplayOrder, type ShowroomDisplayProduct } from "@/lib/primary-showroom-display-types";

export function AddPrimaryShowroomDisplayFields({ cancelHref, getOrders, saveAction }: {
  cancelHref: string;
  getOrders: (productId: string) => Promise<ShowroomDisplayOrder[]>;
  saveAction: (previous: AddShowroomDisplayState, formData: FormData) => Promise<AddShowroomDisplayState>;
}) {
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState<ShowroomDisplayProduct | null>(null);
  const [matches, setMatches] = useState<{ query: string; items: ShowroomDisplayProduct[] | null }>();
  const [orderResult, setOrderResult] = useState<{ productId: string; items: ShowroomDisplayOrder[] | null }>();
  const [lineId, setLineId] = useState("");
  const [shipmentId, setShipmentId] = useState("");
  const [discount, setDiscount] = useState("");
  const [shippedDate, setShippedDate] = useState("");
  const [matureDate, setMatureDate] = useState("");
  const [offFloorDate, setOffFloorDate] = useState("");
  const [status, setStatus] = useState("active");
  const [countsToward, setCountsToward] = useState(true);
  const [replacementRequired, setReplacementRequired] = useState(false);
  const [result, submit, pending] = useActionState(saveAction, null);

  const term = query.trim();
  const products = matches?.query === term ? matches.items : undefined;
  const orders = orderResult?.productId === product?.id ? orderResult?.items : undefined;
  const order = orders?.find((item) => item.lineId === lineId);
  const shipment = order?.shipments.length === 1 ? order.shipments[0] : order?.shipments.find((item) => item.id === shipmentId);

  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/reports/product-suggestions?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { products } = await response.json() as { products: ShowroomDisplayProduct[] };
        if (!controller.signal.aborted) setMatches({ query: term, items: products });
      } catch {
        if (!controller.signal.aborted) setMatches({ query: term, items: null });
      }
    }, 225);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term]);

  const productId = product?.id;
  useEffect(() => {
    if (!productId) return;
    let current = true;
    getOrders(productId).then(
      (items) => { if (current) setOrderResult({ productId, items }); },
      () => { if (current) setOrderResult({ productId, items: null }); },
    );
    return () => { current = false; };
  }, [getOrders, productId]);

  function selectProduct(item: ShowroomDisplayProduct) {
    if (product?.id !== item.id) {
      setLineId("");
      setShipmentId("");
      setDiscount("");
      setShippedDate("");
      setMatureDate("");
    }
    setProduct(item);
    setQuery("");
  }

  return <form action={submit} className="customer-form customer-account-editor-form showroom-add-display-form">
    <input name="product_id" type="hidden" value={productId ?? ""} />
    <input name="packing_list_id" type="hidden" value={shipment?.id ?? ""} />
    <fieldset disabled={pending}>
      <legend>Product</legend>
      <div className="form-grid">
        <label className="full-width-field">Search products<input autoComplete="off" onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (products?.length === 1) selectProduct(products[0]);
        }} placeholder="Enter a SKU or product name" type="search" value={query} /></label>
        {term.length >= 2 ? <div className="full-width-field showroom-product-results">
          {products === undefined ? <p className="field-help" role="status">Searching products…</p>
            : products === null ? <p className="form-alert" role="alert">Product search failed. Try again.</p>
              : products.length === 0 ? <p className="field-help" role="status">No matching products.</p>
                : <ul>{products.map((item) => <li key={item.id}><button className="text-action text-action--button" onClick={() => selectProduct(item)} type="button"><strong>{item.sku}</strong> · {item.name}</button></li>)}</ul>}
        </div> : null}
        <label>Selected SKU<input readOnly value={product?.sku ?? ""} /></label>
        <label>Product Name<input readOnly value={product?.name ?? ""} /></label>
      </div>
    </fieldset>
    <fieldset disabled={pending}>
      <legend>Order source</legend>
      <div className="form-grid">
        <label>Original PO<select disabled={!orders?.length} name="sales_order_line_id" onChange={(event) => { setLineId(event.target.value); setShipmentId(""); }} value={lineId}>
          <option value="">No linked PO</option>
          {orders?.map((item) => <option key={item.lineId} value={item.lineId}>{item.poNumber} · {item.orderNumber} · Line {item.lineNumber} · {dateLabel(item.orderDate)}</option>)}
        </select></label>
        <label>Discount (%)<input min="0" name="discount_percent" onChange={(event) => setDiscount(event.target.value)} readOnly={Boolean(order)} step="0.01" type="number" value={order ? shipment?.discountPercent ?? order.discountPercent : discount} /></label>
        <p className="field-help full-width-field" role="status">
          {!product ? "Select a product to find its POs for this showroom." : orders === undefined ? "Looking up showroom POs…" : orders === null ? "Could not load POs. You can still add a display without a linked PO." : orders.length === 0 ? "No matching POs for this product and showroom. You can add it without a linked PO." : "Choose a PO for this showroom or leave No linked PO selected."}
        </p>
        {order && order.shipments.length > 1 ? <label className="full-width-field">Shipment<select onChange={(event) => setShipmentId(event.target.value)} value={shipmentId}>
          <option value="">Shipment not known</option>
          {order.shipments.map((item) => <option key={item.id} value={item.id}>{item.number} · {dateLabel(item.date)}</option>)}
        </select></label> : null}
      </div>
    </fieldset>
    <fieldset disabled={pending}>
      <legend>Display status and dates</legend>
      <div className="form-grid">
        <label>Status<select name="status" onChange={(event) => setStatus(event.target.value)} value={status}>{showroomDisplayStatuses.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <label>Shipped Date<input name="shipped_date" onChange={(event) => setShippedDate(event.target.value)} readOnly={Boolean(order)} type="date" value={order ? shipment?.date ?? "" : shippedDate} />
          {order ? <small className="field-help">{shipment ? `Verified from packing list ${shipment.number}.` : order.shipments.length ? "Choose the shipment to fill this date." : "No confirmed shipment date is available for this order line."}</small> : null}
        </label>
        <label>Mature Date<input name="mature_date" onChange={(event) => setMatureDate(event.target.value)} type="date" value={matureDate} /><small className="field-help">Leave blank to use one year after the shipped date when available.</small></label>
        <label>Sold / Off Date<input name="off_floor_date" onChange={(event) => setOffFloorDate(event.target.value)} type="date" value={offFloorDate} /></label>
      </div>
      <div className="checkbox-grid showroom-display-options">
        <label><input checked={countsToward} name="counts_toward_primary_showroom" onChange={(event) => setCountsToward(event.target.checked)} type="checkbox" /><span>Count toward Primary Showroom<small className="field-help">Includes eligible products in the showroom’s display count while they are on the floor. Marketing materials are excluded.</small></span></label>
        <label><input checked={replacementRequired} name="replacement_required" onChange={(event) => setReplacementRequired(event.target.checked)} type="checkbox" /><span>Replacement Required<small className="field-help">Flags the display for staff to arrange a replacement.</small></span></label>
      </div>
    </fieldset>
    {result?.error ? <div className="form-alert" role="alert">{result.error}</div> : null}
    <div className="form-actions"><button className="primary-action" disabled={pending || !productId} type="submit">{pending ? "Adding Display…" : "Add Display"}</button><Link className="secondary-action secondary-action--light" href={cancelHref}>Cancel</Link></div>
  </form>;
}
