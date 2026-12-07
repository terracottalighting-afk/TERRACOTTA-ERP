import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { browserSessionCookieOptions } from "@/lib/supabase/session-cookies";
import type { Database } from "@/types/supabase";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, browserSessionCookieOptions(options));
            });
          } catch {
            // Server Components cannot set cookies. Route handlers/actions can.
          }
        }
      }
    }
  );
}
