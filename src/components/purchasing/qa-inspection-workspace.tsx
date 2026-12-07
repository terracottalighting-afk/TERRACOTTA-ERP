"use client";

import { useEffect, useRef, type ReactNode } from "react";

function isEdited(form: HTMLFormElement) {
  return Array.from(form.elements).some((field) => {
    if (field instanceof HTMLTextAreaElement) return field.value !== field.defaultValue;
    if (field instanceof HTMLSelectElement) {
      const initial = Array.from(field.options).find((option) => option.defaultSelected) ?? field.options[0];
      return field.value !== (initial?.value ?? "");
    }
    if (!(field instanceof HTMLInputElement) || field.type === "hidden") return false;
    return field.type === "file" ? Boolean(field.files?.length) : field.validity.badInput || field.value !== field.defaultValue;
  });
}

export function QaInspectionWorkspace({ draftScope, children }: { draftScope: string; children: ReactNode }) {
  const workspace = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = workspace.current;
    if (!root) return;
    const storageKey = `erp.qa.observations.${draftScope}`;
    type Draft = { observation: string; result: string };
    let drafts: Record<string, Draft> = {};
    try { drafts = JSON.parse(sessionStorage.getItem(storageKey) ?? "{}") ?? {}; } catch {}

    const forms = () => Array.from(root.querySelectorAll<HTMLFormElement>("form[data-qa-draft]"));
    const update = (form: HTMLFormElement) => {
      const marker = document.getElementById(`${form.id}-state`);
      if (marker) {
        const dirty = isEdited(form);
        marker.textContent = dirty ? "Unsaved changes" : "Not saved";
        marker.dataset.dirty = String(dirty);
      }
    };
    const store = () => {
      try {
        if (Object.keys(drafts).length) sessionStorage.setItem(storageKey, JSON.stringify(drafts));
        else sessionStorage.removeItem(storageKey);
      } catch {}
    };
    for (const id of Object.keys(drafts)) {
      const form = forms().find((candidate) => candidate.id === id);
      if (!form) {
        delete drafts[id]; // A completed round no longer has an observation editor.
        continue;
      }
      const observation = form.elements.namedItem("actual_result");
      const result = form.elements.namedItem("pass_fail_status");
      if (observation instanceof HTMLTextAreaElement && result instanceof HTMLSelectElement) {
        observation.value = drafts[id].observation;
        result.value = drafts[id].result;
        update(form);
      }
    }
    store();

    const change = (event: Event) => {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)) return;
      const form = field.form;
      if (!form?.matches("[data-qa-draft]")) return;
      update(form);
      const observation = form.elements.namedItem("actual_result");
      const result = form.elements.namedItem("pass_fail_status");
      if (observation instanceof HTMLTextAreaElement && result instanceof HTMLSelectElement) {
        if (isEdited(form)) drafts[form.id] = { observation: observation.value, result: result.value };
        else delete drafts[form.id];
        store();
      }
    };
    const revealPoint = (hash: string) => {
      const point = hash.startsWith("#qa-point-") ? document.getElementById(hash.slice(1)) : null;
      if (!point || !root.contains(point)) return null;
      const area = point.closest<HTMLDetailsElement>(".qa-inspection-area");
      if (area) area.open = true;
      const editor = point.closest<HTMLDetailsElement>(".qa-correction-editor");
      if (editor) editor.open = true;
      return point;
    };
    const syncHash = () => revealPoint(location.hash)?.scrollIntoView({ block: "start" });
    if (location.hash) requestAnimationFrame(syncHash);

    const confirmNavigation = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const next = new URL(link.href);
      if (next.origin === location.origin && next.pathname === location.pathname && next.search === location.search && next.hash) {
        const point = revealPoint(next.hash);
        if (point) {
          event.preventDefault();
          // Keep the router's history state so Back can restore this workspace.
          history.replaceState(history.state, "", next.href);
          point.focus({ preventScroll: true });
          point.scrollIntoView({ block: "start" });
        }
        return;
      }
      if (forms().some(isEdited) && !window.confirm("Leave this inspection with unsaved changes?")) event.preventDefault();
    };
    const confirmOtherDrafts = (event: SubmitEvent) => {
      if (forms().some((form) => form !== event.target && isEdited(form)) &&
          !window.confirm("Continue with unsaved changes in another inspection form?")) event.preventDefault();
    };
    const confirmUnload = (event: BeforeUnloadEvent) => {
      if (!forms().some(isEdited)) return;
      event.preventDefault();
      event.returnValue = "";
    };
    root.addEventListener("input", change);
    root.addEventListener("change", change);
    document.addEventListener("click", confirmNavigation, true);
    document.addEventListener("submit", confirmOtherDrafts, true);
    window.addEventListener("beforeunload", confirmUnload);
    window.addEventListener("hashchange", syncHash);
    return () => {
      root.removeEventListener("input", change);
      root.removeEventListener("change", change);
      document.removeEventListener("click", confirmNavigation, true);
      document.removeEventListener("submit", confirmOtherDrafts, true);
      window.removeEventListener("beforeunload", confirmUnload);
      window.removeEventListener("hashchange", syncHash);
    };
  }, [draftScope, children]);

  return <section className="qa-inspection-workspace" ref={workspace} role="tabpanel">{children}</section>;
}
