"use client";

import { useMemo, useState } from "react";

export type OrderStatusReasonOption = {
  id: string;
  isOther: boolean;
  name: string;
  orderStatus: "pending" | "hold";
};

export function OrderStatusFields({
  allowCancelled = false,
  disabled = false,
  initialReason = "",
  initialReasonSettingId = "",
  initialStatus = "open",
  reasons,
}: {
  allowCancelled?: boolean;
  disabled?: boolean;
  initialReason?: string;
  initialReasonSettingId?: string;
  initialStatus?: string;
  reasons: OrderStatusReasonOption[];
}) {
  const [status, setStatus] = useState(initialStatus);
  const [reasonSettingId, setReasonSettingId] = useState(initialReasonSettingId);
  const [otherReason, setOtherReason] = useState(initialReason);
  const needsReason = status === "pending" || status === "hold";
  const reasonLabel = status === "pending" ? "Pending Reason" : "Hold Reason";
  const availableReasons = useMemo(() => reasons.filter((reason) => reason.orderStatus === status), [reasons, status]);
  const selectedReason = availableReasons.find((reason) => reason.id === reasonSettingId);
  const standardStatuses = ["open", "partially_shipped", "pending", "hold", "cancelled"];
  const initialStatusLabel = initialStatus
    .split("_")
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");

  return (
    <>
      <label>
        Order Status
        <select disabled={disabled} name="order_status" onChange={(event) => { setStatus(event.target.value); setReasonSettingId(""); setOtherReason(""); }} value={status}>
          <option value="open">Open</option>
          {initialStatus === "partially_shipped" ? <option value="partially_shipped">Partially Shipped</option> : null}
          {!standardStatuses.includes(initialStatus) ? <option value={initialStatus}>{initialStatusLabel}</option> : null}
          <option value="pending">Pending</option>
          <option value="hold">Hold</option>
          {allowCancelled ? <option value="cancelled">Cancelled</option> : null}
        </select>
      </label>
      {needsReason ? (
        <>
          <label className="full-width-field">
            {reasonLabel}
            <select disabled={disabled} name="status_reason_setting_id" onChange={(event) => { setReasonSettingId(event.target.value); setOtherReason(""); }} required value={reasonSettingId}>
              <option value="">Select {reasonLabel.toLowerCase()}</option>
              {availableReasons.map((reason) => <option key={reason.id} value={reason.id}>{reason.name}</option>)}
            </select>
          </label>
          {selectedReason?.isOther ? <label className="full-width-field">Other {reasonLabel}<textarea disabled={disabled} name="status_reason_other" onChange={(event) => setOtherReason(event.target.value)} placeholder={`Explain why this order is ${status}.`} required rows={3} value={otherReason} /></label> : null}
          {!reasonSettingId && initialReason ? <p className="fieldset-note full-width-field">Previously recorded reason: {initialReason}. Select one of the current admin-defined reasons before saving.</p> : null}
        </>
      ) : null}
    </>
  );
}
