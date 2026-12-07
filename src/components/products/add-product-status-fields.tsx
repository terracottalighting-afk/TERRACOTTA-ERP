"use client";

import { useId, useState } from "react";
import { label } from "@/lib/formatters";
import { PRODUCT_SELLABILITY_CHOICES } from "@/lib/product-lifecycle";
import { useNewProductField } from "./add-product-form-fields";

export function AddProductStatusFields() {
  const id = useId();
  const [showroom, setShowroom] = useState("");
  const [exclusionReason, setExclusionReason] = useState("");
  const showroomField = useNewProductField("counts_toward_primary_showroom_default", `${id}-showroom`);
  const reasonField = useNewProductField("primary_showroom_exclusion_reason", `${id}-reason`);

  return (
    <fieldset data-product-status-eligibility>
      <legend>Status / Eligibility</legend>
      <div className="form-grid">
        <div className="add-product-showroom-field">
          <label>
            <span>Count Toward Primary Showroom <span aria-hidden="true">*</span></span>
            <select {...showroomField.props} name="counts_toward_primary_showroom_default" onChange={(event) => setShowroom(event.target.value)} required value={showroom}>
              <option value="">Choose Included or Excluded</option>
              <option value="yes">Included</option>
              <option value="no">Excluded</option>
            </select>
          </label>
          {showroomField.feedback}
          <p className="field-help" id={`${id}-showroom`}>Choose whether this product counts toward Primary Showroom requirements.</p>
        </div>
        {showroom === "no" ? (
          <div className="add-product-showroom-field">
            <label>
              <span>Exclusion Reason <span aria-hidden="true">*</span></span>
              <input {...reasonField.props} name="primary_showroom_exclusion_reason" onChange={(event) => setExclusionReason(event.target.value)} pattern=".*\S.*" required value={exclusionReason} />
            </label>
            {reasonField.feedback}
            <p className="field-help" id={`${id}-reason`}>Enter why the product should be excluded.</p>
          </div>
        ) : null}
        <details className="add-product-settings full-width-field">
          <summary>Lifecycle, sellability, and customer eligibility</summary>
          <div className="form-grid">
            <div>
              <label>
                Lifecycle Status
                <select aria-describedby={`${id}-status`} defaultValue="pending" name="status">
                  <option value="pending">Pending</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="discontinued">Discontinued</option>
                  <option value="deleted">Deleted</option>
                </select>
              </label>
              <p className="field-help" id={`${id}-status`}>Use Pending while product setup is in progress.</p>
            </div>
            <div>
              <label>
                Sellability
                <select aria-describedby={`${id}-sellability`} defaultValue="hidden" name="sellability_status">
                  {PRODUCT_SELLABILITY_CHOICES.map((choice) => <option key={choice} value={choice}>{label(choice)}</option>)}
                </select>
              </label>
              <p className="field-help" id={`${id}-sellability`}>Keep Hidden until the product is ready to offer for sale.</p>
            </div>
            <div>
              <label>
                Customer Eligibility
                <select aria-describedby={`${id}-eligibility`} defaultValue="all" name="customer_eligibility_tag">
                  <option value="all">All</option>
                  <option value="ecommerce_only">Ecommerce Only</option>
                  <option value="non_ecommerce_only">Non-ecommerce Only</option>
                  <option value="exclusive">Exclusive</option>
                </select>
              </label>
              <p className="field-help" id={`${id}-eligibility`}>All applies no customer eligibility restriction.</p>
            </div>
          </div>
        </details>
      </div>
    </fieldset>
  );
}
