"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const permissionChannel = "erp-staff-permissions";

export function notifyPermissionsChanged() {
  if (typeof BroadcastChannel !== "function") return;
  const channel = new BroadcastChannel(permissionChannel);
  channel.postMessage("changed");
  channel.close();
}

export function PermissionRefresh() {
  const router = useRouter();
  useEffect(() => {
    if (typeof BroadcastChannel !== "function") return;
    const channel = new BroadcastChannel(permissionChannel);
    channel.onmessage = () => router.refresh();
    return () => channel.close();
  }, [router]);
  return null;
}
