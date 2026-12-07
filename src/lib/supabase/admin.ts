import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";

const REQUEST_TIMEOUT_MS = 10_000;
const FIRST_READ_TIMEOUT_MS = 4_000;

async function fetchWithDeadline(input: RequestInfo | URL, init?: RequestInit) {
  const deadline = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (method !== "GET" && method !== "HEAD") return fetch(input, { ...init, signal });

  const firstAttempt = AbortSignal.any([signal, AbortSignal.timeout(FIRST_READ_TIMEOUT_MS)]);
  try {
    return await fetch(input, { ...init, signal: firstAttempt });
  } catch (error) {
    // A second read has only the time left on the original deadline.
    if (signal.aborted) throw error;
    if (firstAttempt.aborted && process.env.NODE_ENV === "development") {
      const url = input instanceof Request ? input.url : String(input);
      const resource = /\/rest\/v1\/([a-z_]+)(?:\?|$)/i.exec(url)?.[1] ?? "Supabase resource";
      console.warn(`Slow Supabase read for ${resource}. Retrying within the request deadline.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
    signal.throwIfAborted();
    return fetch(input, { ...init, signal });
  }
}

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error("Missing Supabase admin environment variables.");
  }

  return createClient<Database>(url, serviceRoleKey, {
    db: { retry: false },
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    global: { fetch: fetchWithDeadline }
  });
}

// Temporary untyped access for newly migrated tables until database types are regenerated.
export function createSupabaseUntypedAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error("Missing Supabase admin environment variables.");
  }

  return createClient(url, serviceRoleKey, {
    db: { retry: false },
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: fetchWithDeadline },
  });
}
