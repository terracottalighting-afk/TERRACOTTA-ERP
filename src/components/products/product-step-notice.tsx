"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";

let historyTraversal = 0;
let listening = false;
const subscribers = new Set<() => void>();

function subscribeToHistory(callback: () => void) {
  if (!listening) {
    window.addEventListener("popstate", () => {
      historyTraversal += 1;
      for (const notify of subscribers) notify();
    }, true);
    listening = true;
  }
  subscribers.add(callback);
  return () => { subscribers.delete(callback); };
}

const currentTraversal = () => historyTraversal;
const initialTraversal = () => 0;

export function ProductStepNotice({ queryKey }: {
  queryKey: "spec_notice" | "box_notice";
}) {
  const params = useSearchParams();
  const message = params.get(queryKey);
  const id = params.get("editor_notice_id");
  const [visible, setVisible] = useState<{ id: string; traversal: number }>();
  const traversal = useSyncExternalStore(subscribeToHistory, currentTraversal, initialTraversal);

  useEffect(() => {
    if (!id || !message) return;
    const frame = requestAnimationFrame(() => {
      try {
        const key = `erp:product-notice:${id}`;
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "shown");
      } catch {
        // The active URL and history traversal still scope the notice.
      }
      setVisible({ id, traversal: currentTraversal() });
    });
    return () => cancelAnimationFrame(frame);
  }, [id, message]);

  return message && id && visible?.id === id && visible.traversal === traversal
    ? <p className="product-editor-notice" role="status">{message}</p> : null;
}
