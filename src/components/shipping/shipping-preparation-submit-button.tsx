"use client";

import type { MouseEvent } from "react";

export function ShippingPreparationSubmitButton() {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const form = event.currentTarget.form;
    const hasAllocatedItem = Array.from(
      form?.querySelectorAll<HTMLInputElement>(
        'input[name^="shipment_balance_"]',
      ) ?? [],
    ).some((input) => Number(input.value) > 0);

    if (hasAllocatedItem) return;

    event.preventDefault();
    window.alert(
      "Allocate a quantity and warehouse location for at least one item before downloading the Shipping Preparation List.",
    );
  };

  return (
    <button
      className="text-action text-action--button shipping-prepare-list-link"
      name="shipment_creation_destination"
      onClick={handleClick}
      type="submit"
      value="preparation_list"
    >
      Download Shipping Prepare List
    </button>
  );
}
