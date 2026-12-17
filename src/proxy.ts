import { pilotScope, permittedView, requestAllowed, testTarget } from "@/lib/pilot-policy";
import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";
import { canOpenErpRoute } from "@/lib/erp-workspace-access";
import { browserSessionCookieOptions, isSupabaseSessionCookie } from "@/lib/supabase/session-cookies";
import type { Database } from "@/types/supabase";

const publicAuthPaths = new Set(["/sign-in", "/staff/accept", "/staff/password", "/staff/security", "/staff/forgot-password", "/staff/reset-password"]);
const staffSessionPath = "/staff/session";
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const pathname = request.nextUrl.pathname;
  if (!testTarget()) return new NextResponse("Testing database unavailable.", {status:503, headers:privateHeaders});
  if (!requestAllowed(pathname,request.method) || request.headers.has("next-action")) return new NextResponse("This action is unavailable during employee testing.",{status:403,headers:privateHeaders});
  const readRequest = request.method === "GET" || request.method === "HEAD";
  if (publicAuthPaths.has(pathname) && !readRequest) return new NextResponse(null, { status: 405, headers: privateHeaders });
  const hasSessionCookie = url && request.cookies.getAll().some(({ name }) => isSupabaseSessionCookie(name, url));
  let response = NextResponse.next({ request });
  const withSessionCookies = (next: NextResponse) => {
    if (next !== response) for (const cookie of response.cookies.getAll()) next.cookies.set(cookie);
    next.headers.set("Cache-Control", privateHeaders["Cache-Control"]);
    return next;
  };
  const forward = (destination: string) => withSessionCookies(NextResponse.redirect(new URL(destination, request.url), 303));
  const serverRequest = !readRequest || pathname.startsWith("/api/") || pathname.endsWith("/pdf");
  const requiresSignIn = !publicAuthPaths.has(pathname) && pathname !== staffSessionPath;
  const deny = (message: string, status: number) => withSessionCookies(new NextResponse(message, { status }));

  if (!url || !key) {
    return requiresSignIn ? deny("ERP sign-in is unavailable.", 503) : withSessionCookies(response);
  }
  if (!hasSessionCookie) {
    if (!requiresSignIn) return withSessionCookies(response);
    return serverRequest ? deny("ERP sign-in is required.", 401) : forward("/sign-in");
  }

  const auth = createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies) {
        for (const { name, value } of cookies) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookies) response.cookies.set(name, value, browserSessionCookieOptions(options));
      },
    },
  });

  if (!requiresSignIn) {
    await auth.auth.getClaims();
    return withSessionCookies(response);
  }

  const identity = await loadStaffIdentity(auth);
  if (identity.state !== "active") {
    if (identity.state === "unavailable") return deny("ERP sign-in is unavailable.", 503);
    if (serverRequest) {
      return deny("Active ERP staff access is required.", identity.state === "blocked" ? 403 : 401);
    }
    return forward(identity.state === "blocked" ? "/sign-in?status=inactive" : "/sign-in");
  }
  const destination = staffSignInDestination(identity);
  if (destination !== "/") {
    return serverRequest ? deny("Complete ERP sign-in first.", 403) : forward(destination);
  }
  if (pathname === "/staff/reports" && !pilotScope(identity)) return deny("Access denied.",403);
  if (pathname === "/" && !permittedView(identity, request.nextUrl.searchParams)) return deny("This view is unavailable during employee testing. Return to the ERP Dashboard.",403);
  if (pathname === "/staff/test-products" || pathname === "/staff/test-operations") return pilotScope(identity) ? withSessionCookies(response) : deny("Access denied.",403);
  if (!await canOpenErpRoute(identity, new URL(request.url), readRequest)) {
    return serverRequest ? deny("Access denied.", 403) : forward("/?access=denied");
  }
  return withSessionCookies(response);
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image$|favicon\\.ico$|order-entry-parts\\.js$).*)"],
};
