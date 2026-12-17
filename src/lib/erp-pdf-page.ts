import "server-only";

import { cookies } from "next/headers";
import { isSupabaseSessionCookie } from "@/lib/supabase/session-cookies";
import type { Browser, ViewportSize } from "playwright-core";

export async function createErpPdfPage(browser: Browser, viewport?: ViewportSize) {
  const baseUrl = new URL(process.env.VERCEL ? "https://terracotta-erp.vercel.app" : process.env.ERP_BASE_URL || `http://127.0.0.1:${process.env.PORT || "3000"}`);
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) throw new Error("ERP sign-in is unavailable.");
  const sessionCookies = (await cookies()).getAll().filter(({ name }) => isSupabaseSessionCookie(name, supabaseUrl));

  const page = await browser.newPage({ viewport });
  // Give the isolated preview browser the caller's ERP session on the configured ERP host only.
  await page.context().addCookies(sessionCookies.map(({ name, value }) => ({
    name, value, url: baseUrl.origin, httpOnly: true, secure: baseUrl.protocol === "https:", sameSite: "Lax",
  })));
  return { page, baseUrl };
}
