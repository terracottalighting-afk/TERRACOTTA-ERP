import {DecisionForm,type Decision} from "./purchase-order-review-decision";
type Dates={expected_ready_date:string|null;expected_ship_date:string|null;expected_available_date:string|null;expected_arrival_date:string|null};
export function VendorConfirmationForm({action,cancelHref,order,today}:{action:Decision;cancelHref:string;order:Dates;today:string}){
  return <article className="po-block"><h3>Record Vendor Confirmation</h3>
    <DecisionForm action={action}>
      <div className="po-dates">
        <label>Confirmation Date<input required type="date" name="confirmation_date" defaultValue={today} max={today}/></label>
        <label>Vendor Reference No.<input name="vendor_reference" placeholder="Optional"/></label>
        <label>Confirmed Ready Date<input required type="date" name="expected_ready_date" defaultValue={order.expected_ready_date??""}/></label>
        <label>Confirmed Ship Date<input required type="date" name="expected_ship_date" defaultValue={order.expected_ship_date??""}/></label>
        <label>Expected Available Date<input required type="date" name="expected_available_date" defaultValue={order.expected_available_date??order.expected_arrival_date??""}/></label>
      </div>
      <label>Confirmation Notes<textarea name="notes" rows={2}/></label>
      <p>Check the suggested dates against the vendor’s acceptance. Availability updates the forecast. Line-specific dates stay unchanged.</p>
      <div className="form-actions"><button className="primary-action" type="submit" value="confirm">Confirm Vendor Acceptance</button>
        <a href={cancelHref} className="secondary-action secondary-action--light">Cancel</a></div>
    </DecisionForm>
  </article>;
}
