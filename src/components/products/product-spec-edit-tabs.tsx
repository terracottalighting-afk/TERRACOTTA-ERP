"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

type SpecTab = { key: string; label: string };
type SavedControl = { name: string; occurrence: number; value: string; checked?: boolean };

const PENDING_SAVE_KEY = "product-spec-pending-save";

function draftKey(productId: string, section: string) {
  return `product-spec-draft:${productId}:${section}`;
}

function editableControls(form: HTMLFormElement) {
  return Array.from(form.elements).filter(
    (element): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
      (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) &&
      Boolean(element.name) &&
      !(element instanceof HTMLInputElement && ["hidden", "submit", "button"].includes(element.type)),
  );
}

function rememberDraft(form: HTMLFormElement, key: string) {
  const occurrences = new Map<string, number>();
  const controls: SavedControl[] = editableControls(form).map((element) => {
    const occurrence = occurrences.get(element.name) ?? 0;
    occurrences.set(element.name, occurrence + 1);
    return {
      name: element.name,
      occurrence,
      value: element.value,
      ...(element instanceof HTMLInputElement && ["checkbox", "radio"].includes(element.type)
        ? { checked: element.checked }
        : {}),
    };
  });
  window.sessionStorage.setItem(key, JSON.stringify(controls));
}

function restoreDraft(form: HTMLFormElement, key: string) {
  const saved = window.sessionStorage.getItem(key);
  if (!saved) return;
  let controls: SavedControl[];
  try {
    controls = JSON.parse(saved) as SavedControl[];
    if (!Array.isArray(controls)) return;
  } catch {
    return;
  }
  const byName = new Map<string, Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>>();
  for (const element of editableControls(form)) {
    byName.set(element.name, [...(byName.get(element.name) ?? []), element]);
  }
  for (const control of controls) {
    const element = byName.get(control.name)?.[control.occurrence];
    if (!element) continue;
    if (element instanceof HTMLInputElement && control.checked !== undefined) {
      element.checked = control.checked;
    } else {
      element.value = control.value;
    }
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

export function ProductSpecEditTabs({
  tabs,
  currentSection,
  productId,
  setupFlow,
}: {
  tabs: SpecTab[];
  currentSection: string;
  productId: string;
  setupFlow: boolean;
}) {
  const router = useRouter();
  const key = draftKey(productId, currentSection);

  useEffect(() => {
    const form = document.getElementById("product-spec-edit-form") as HTMLFormElement | null;
    if (!form) return;
    const pending = window.sessionStorage.getItem(PENDING_SAVE_KEY);
    if (pending) {
      try {
        const saved = JSON.parse(pending) as { key: string; productId: string };
        if (saved.productId === productId) {
          if (!new URLSearchParams(window.location.search).has("error")) {
            window.sessionStorage.removeItem(saved.key);
          }
          window.sessionStorage.removeItem(PENDING_SAVE_KEY);
        }
      } catch {
        window.sessionStorage.removeItem(PENDING_SAVE_KEY);
      }
    }
    restoreDraft(form, key);
    const remember = () => rememberDraft(form, key);
    const onSubmit = () => {
      remember();
      window.sessionStorage.setItem(PENDING_SAVE_KEY, JSON.stringify({ key, productId }));
    };
    form.addEventListener("input", remember);
    form.addEventListener("change", remember);
    form.addEventListener("submit", onSubmit);
    return () => {
      form.removeEventListener("input", remember);
      form.removeEventListener("change", remember);
      form.removeEventListener("submit", onSubmit);
    };
  }, [key, productId]);

  return (
    <nav className="tab-nav spec-edit-tabs" aria-label="Spec edit sections">
      {tabs.map((tab) => (
        <button
          aria-current={currentSection === tab.key ? "page" : undefined}
          form="product-spec-edit-form"
          key={tab.key}
          name="spec_next_section"
          onClick={(event) => {
            const form = document.getElementById("product-spec-edit-form") as HTMLFormElement | null;
            if (!form || form.checkValidity()) return;
            event.preventDefault();
            rememberDraft(form, key);
            router.push(`/?module=edit-product-specs&product=${encodeURIComponent(productId)}&spec_section=${tab.key}${setupFlow ? "&setup=product" : ""}`);
          }}
          type="submit"
          value={tab.key}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
