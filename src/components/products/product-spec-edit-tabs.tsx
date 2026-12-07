"use client";

import { useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import { productEditHref, type ProductEditReturn } from "@/lib/product-navigation";
import type { ProductSpecStatus } from "@/lib/product-spec-status";
import type { ProductSpecSectionKey } from "@/lib/product-spec-workflow";

type SpecTab = { key: ProductSpecSectionKey; label: string; optional?: boolean };
type SpecNavigationContext = {
  currentSection: ProductSpecSectionKey;
  productId: string;
  returnContext: ProductEditReturn;
  setupFlow: boolean;
};

function formValues(form: HTMLFormElement) {
  return JSON.stringify([...new FormData(form)].filter(([name]) => !name.startsWith("$ACTION_")));
}

function useSpecSectionNavigation({ currentSection, productId, returnContext, setupFlow }: SpecNavigationContext) {
  const router = useRouter();
  const baseline = useRef<string | null>(null);

  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>("#product-spec-edit-form");
    baseline.current = form ? formValues(form) : null;
  }, [productId, currentSection]);

  return (target: ProductSpecSectionKey, form: HTMLFormElement | null, skip = false) => {
    if (target === currentSection || form?.querySelector('button[aria-busy="true"]')) return;
    const dirty = form && (baseline.current !== formValues(form) || Array.from(form.elements).some((field) => field instanceof HTMLInputElement && field.validity.badInput));
    const switchSubmitter = form?.querySelector<HTMLButtonElement>("[name=spec_next_section]");
    if (dirty && !skip && switchSubmitter && form.checkValidity()) {
      if (window.confirm("Save changes to this section and switch sections?")) {
        switchSubmitter.value = target;
        form.requestSubmit(switchSubmitter);
      }
      return;
    }
    if (dirty && !window.confirm(skip ? "Skip this section and discard unsaved changes?" : "Leave this section and discard unsaved changes?")) return;
    router.push(productEditHref("edit-product-specs", productId, returnContext, {
      spec_section: target,
      ...(setupFlow ? { setup: "product" } : {}),
    }));
  };
}

export function ProductSpecEditTabs({ tabs, statuses, ...context }: SpecNavigationContext & {
  tabs: readonly SpecTab[];
  statuses: Record<ProductSpecSectionKey, ProductSpecStatus>;
}) {
  const statusId = useId();
  const navigate = useSpecSectionNavigation(context);

  return (
    <nav className="tab-nav spec-edit-tabs product-spec-progress-tabs" aria-label="Spec edit sections">
      {tabs.map((tab) => (
        <button
          aria-current={context.currentSection === tab.key ? "page" : undefined}
          aria-label={tab.label}
          aria-describedby={`${statusId}-${tab.key}`}
          form="product-spec-edit-form"
          key={tab.key}
          onClick={(event) => navigate(tab.key, event.currentTarget.form)}
          type="button"
        >
          <span>{tab.label}</span>
          <small className="product-spec-tab-status" data-status={statuses[tab.key]} id={`${statusId}-${tab.key}`}>
            {statuses[tab.key]}{tab.optional ? " · Optional" : null}
            {context.currentSection === tab.key ? " · Current" : null}
          </small>
        </button>
      ))}
    </nav>
  );
}

export function ProductSpecSectionActions({ previous, skipTo, ...context }: SpecNavigationContext & {
  previous?: SpecTab;
  skipTo?: SpecTab;
}) {
  const navigate = useSpecSectionNavigation(context);

  return (
    <>
      {previous ? (
        <button aria-label={`Previous: ${previous.label}`} className="secondary-action secondary-action--light"
          onClick={(event) => navigate(previous.key, event.currentTarget.form)} type="button">Previous</button>
      ) : null}
      {skipTo ? (
        <button className="secondary-action secondary-action--light"
          onClick={(event) => navigate(skipTo.key, event.currentTarget.form, true)} type="button">Skip to {skipTo.label}</button>
      ) : null}
    </>
  );
}
