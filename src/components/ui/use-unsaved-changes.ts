"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

// Multiple managers may be mounted on one settings page. Confirm a link only once.
const approved = new WeakSet<Event>();

// Snapshot only mounted fields. Reverting a change restores a clean form.
export function useUnsavedChanges(
  source: RefObject<HTMLFormElement | null> | HTMLFormElement | null,
  locked: RefObject<boolean>,
  message = "Discard unsaved changes?",
) {
  const baseline = useRef("");
  useEffect(() => {
    const current = source instanceof HTMLFormElement ? source : source?.current;
    if (!current) return;
    const form = current;
    const snapshot = () => JSON.stringify([...new FormData(form)]);
    baseline.current = snapshot();
    const dirty = () => !locked.current && !form.closest(".tab-panel-hidden") && snapshot() !== baseline.current;
    let leaving = false;
    function check(event: Event) {
      if (event.defaultPrevented || leaving || !dirty()) return;
      if (!approved.has(event) && !window.confirm(message)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      // A full-page link may also fire beforeunload in this turn.
      approved.add(event);
      leaving = true;
      window.setTimeout(() => { leaving = false; }, 0);
    }
    function click(event: MouseEvent) {
      if (!(event.target instanceof Element) || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const switcher = event.target.closest("[data-replaces-editor]");
      if (switcher && switcher.closest(".product-settings-manager")?.contains(form)) {
        if (locked.current) { event.preventDefault(); event.stopImmediatePropagation(); }
        else check(event);
        return;
      }
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (link && !link.hasAttribute("download") && (!link.target || link.target === "_self") && !link.getAttribute("href")?.startsWith("#")) {
        if (locked.current) event.preventDefault();
        else check(event);
      }
    }
    function unload(event: BeforeUnloadEvent) {
      if (!leaving && dirty()) event.preventDefault();
    }
    function traverse(event: Event) {
      if (event.cancelable && "navigationType" in event && event.navigationType === "traverse" &&
          "destination" in event && (event.destination as { sameDocument: boolean }).sameDocument) check(event);
    }
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    document.addEventListener("click", click, true);
    window.addEventListener("beforeunload", unload);
    navigation?.addEventListener("navigate", traverse);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("beforeunload", unload);
      navigation?.removeEventListener("navigate", traverse);
    };
  }, [source, locked, message]);

  function canDiscard() {
    const form = source instanceof HTMLFormElement ? source : source?.current;
    return !locked.current && (!form || JSON.stringify([...new FormData(form)]) === baseline.current || window.confirm(message));
  }
  const markSaved = useCallback((form: HTMLFormElement) => {
    baseline.current = JSON.stringify([...new FormData(form)]);
  }, []);
  return { canDiscard, markSaved };
}
