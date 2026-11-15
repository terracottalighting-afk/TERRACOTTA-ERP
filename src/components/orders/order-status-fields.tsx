"use client";

import { useState } from "react";

export function OrderStatusFields({
  allowCancelled = false,
  disabled = false,
  initialReason = "",
  initialStatus = "open",
}: {
  allowCancelled?: boolean;
  disabled?: boolean;
  initialReason?: string;
  initialStatus?: string;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [reason, setReason] = useState(initialReason);
  const needsReason = status === "pending" || status === "hold";
  const reasonLabel = status === "pending" ? "Pending Reason" : "Hold Reason";

  return (
    <>
      <label>
        Order Status
        <select disabled={disabled} name="order_status" onChange={(event) => setStatus(event.target.value)} value={status}>
          <option value="open">Open</option>
          {initialStatus === "partially_shipped" ? <option value="partially_shipped">Partially Shipped</option> : null}
          <option value="pending">Pending</option>
          <option value="hold">Hold</option>
          {allowCancelled ? <option value="cancelled">Cancelled</option> : null}
        </select>
      </label>
      {needsReason ? (
        <label className="full-width-field">
          {reasonLabel}
          <textarea
            disabled={disabled}
            name="status_reason"
            onChange={(event) => setReason(event.target.value)}
            placeholder={`Explain why this order is ${status}.`}
            required
            rows={3}
            value={reason}
          />
        </label>
      ) : null}
    </>
  );
}
