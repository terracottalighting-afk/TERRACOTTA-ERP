# Inventory allocation cutover

## Read-only baseline for December 1, 2026

The ERP database contained zero `inventory_allocation` rows and zero sales-order lines with a positive stored allocated quantity. These are the positive location-level allocations. All five are regular stock at Leander Warehouse One and use Box 1.

| SKU | Recorded allocated stock units | Outstanding order units for the same SKU |
| --- | ---: | ---: |
| H21123-11BR | 5 | 0 |
| H24107L-13 | 8 | 0 |
| H25113T-13 | 8 | 0 |
| H25120L-8 | 2 | 0 |
| H25122L-7 | 2 | 0 |
| **Total** | **25** | **0** |

The open and partially shipped order audit excluded quotes and subtracted shipped, cancelled, and cleared quantities. It found one remaining order line for two units on a different SKU. Leander Warehouse One was the only active warehouse. The order header has no fulfillment warehouse field.

Order `SO20260816-5065` has two units of `PT GLASS-92218` outstanding. Its draft packing list `PL20260820-2932` has no warehouse or box/bin picks. The SKU has zero stock at inactive Main Warehouse and no stock at Leander. Neither record supports a reservation.

Preserve the five balances as legacy holds for reconciliation. Their box and location references establish where the legacy quantities were recorded. They provide no evidence of a customer-order reservation. Never derive an order link from a matching SKU or quantity alone.

## Existing behavior

- **Product inventory editor** takes an editable SKU allocation total. The reconciliation code spreads that total across eligible box balances, preserves existing reservations, and writes the result through `save_product_inventory_locations`. Product detail calculates allocations from these balances and uses the largest required-box allocation count. Its available count is derived from available box balances.
- **Warehouse Dashboard** reads allocated and available quantities from each inventory balance. Its unavailable-stock explanation uses these location quantities alongside physical and condition data. Moves and putaway check the source balance to keep its existing allocation covered.
- **Customer orders and backorders** store ordered, shipped, cancelled, and cleared quantities. The backorder report separately reads any active or picked `inventory_allocation` rows and groups those records by box. The existing on-hand allocation constraint requires a balance or location.
- **Picking and shipping** record box and bin assignments on packing lines. Draft shipment creation and edits validate the requested box quantities against available location stock. Shipment release posts physical inventory movements from those locations and updates shipped quantities.

## Cutover invariants

- One active order reservation per order line and fulfillment warehouse, in complete SKU sets. It has a product and warehouse but no box, bin, or inventory-balance ID.
- Warehouse capacity uses the limiting quantity of required box types in that warehouse. An unboxed SKU uses eligible unboxed stock. Never combine cartons between warehouses to reserve a set.
- Preserve unresolved legacy holds separately from order reservations and continue excluding their quantities from available stock until reconciled.
- Keep picking location assignments on packing records. Validate the warehouse, entitlement, and actual required boxes at shipment release. Release or consume the corresponding reservation on shipment or cancellation.
- The migration must leave every physical on-hand balance unchanged. Audit existing reservation links again at deployment and stop if newly discovered rows cannot be converted without guessing.

## Reservation behavior

- New order lines use the sole active warehouse when there is one. With multiple active warehouses, staff assign the line from the order profile. A line can reserve fewer sets than are ordered when the warehouse runs short. The outstanding demand stays on the order.
- Open and partially shipped orders keep their reservations for outstanding quantities. This includes `Pending invoicing` and `Partial closed` when a previous shipment is awaiting or has completed invoicing. Quotes, closed orders, and cancelled quantities do not reserve stock.
- Replenishment and released capacity can fill waiting lines assigned to the same warehouse, in order-date order. Existing reservations keep their priority. Picking assigns specific boxes and locations on the packing list. Confirming a shipment consumes the picked physical boxes and updates the reservation to cover the remaining quantity.
- The current schema represents one required carton per distinct active required box record. The limiting required box quantity determines complete sets, with unboxed products using confirmed unboxed stock.
- The existing legacy allocated quantity remains on the original balance for compatibility with stock-movement protection. The reconciliation table records each of those holds with its original source and quantity. Product and warehouse order allocation totals come from the reservation rows, while legacy holds reduce the capacity available to reserve.

## Verification

Rollback-only database tests used fixtures for duplicate prevention, oversubscription, warehouse and bin boundaries, an invalid draft edit, partial shipment, cancellation, and replenishment. The multi-box fixture had 10 main boxes across two Leander bins, six matching boxes at Leander, and four at a second warehouse. Leander reserved six sets and the second warehouse had no set capacity. Replenishing two matching boxes at Leander raised the reservation to eight.

The test fixture bypassed an existing warehouse reactivation trigger inside the rolled-back transaction. That trigger's legacy unspecified-pick helper refers to a unique key that is absent from the current location schema. This cutover does not change warehouse activation.

The linked ERP cutover committed with five legacy holds totaling 25 stock units and zero active order reservations. Before committing, it compared the count, total, and per-balance fingerprint of every physical on-hand quantity under lock. All three matched.

## Available to sell and location moves

Available to sell is the eligible complete-set capacity in each fulfillment warehouse minus active or picked order reservations, floored at zero. Eligibility excludes held and quarantine stock, stock outside active pickable locations, and boxes missing a required assignment. Legacy holds reduce eligible capacity separately. The product inventory tab shows the warehouse breakdown and links to contributing orders.

H21123-11BR has 22 pickable sets at Leander Warehouse One, five unreconciled legacy holds, zero order reservations, and 17 available sets. A rollback-only test with 22 eligible sets and an actual five-set order reservation also produced 17 available sets. Held, quarantine, and unidentified stock were excluded. Moving all 22 identified sets to another bin kept both the five-set order reservation and the 17-set availability intact.

## Reservation reconciliation and physical picking

Warehouse Dashboard shows the old location-level allocated units, preserved legacy holds, outstanding order sets, and active reserved sets for each SKU and warehouse. It flags legacy holds, open demand without a matching reservation, reservations beyond matching open demand, and recorded draft picks that exceed the current reservation. Legacy stock units and complete-set reservations retain their own units of measure, including for multi-box products.

The live reconciliation found six Leander Warehouse One entries requiring review. The five legacy balances listed above still total 25 stock units and match the preserved snapshot. Those SKUs have zero open order sets and zero order reservations. The sixth entry is `PT GLASS-92218` on `SO20260816-5065`, with two open units, zero reserved, and no eligible stock.

Order changes recalculate warehouse reservations. Draft picks record actual box and bin quantities and can be saved before all required boxes have been picked. Picking does not assign a fulfillment warehouse or create a reservation. After a reduction or cancellation, any conflicting draft picks stay visible for staff to return or adjust. Shipment confirmation requires every required box for every set, posts only the recorded picks, and rejects a second confirmation of the same shipment.

Rollback tests covered a move between bins, a partial multi-box pick, a rejected pick from another warehouse, a rejected attempt to ship incomplete picks, shipment posting and retry, an order quantity reduction, and cancellation.

## Manual release of reserved sets

On an open order, Manage reservation can release any whole quantity up to a line's active reservation. The remaining reserved amount becomes the line's automatic allocation ceiling. A zero ceiling holds the whole line. Order edits and replenishment respect that ceiling, and shipment consumes it along with the reservation. Resume automatic allocation clears the ceiling and recalculates using eligible stock in the line's fulfillment warehouse.

Awaiting allocation is outstanding demand after shipped, cancelled, and cleared quantities, minus active reserved sets. A manual release increases awaiting allocation while leaving ordered and shipped quantities and all physical balances intact. Released sets can fill other waiting orders in the same warehouse. Order totals and warehouse quantities use the same reservation records.

A release requires a reason and a verified ERP staff session. The release or resume and its history entry commit in one transaction. Reservation history records the actor, time, affected sets, warehouse, and resulting line quantities. Existing reservations do not get retroactive history entries. Staff sign in from the order using a Supabase Auth email link sent to the email on their active staff record.
