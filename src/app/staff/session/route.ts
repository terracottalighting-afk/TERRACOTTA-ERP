import { NextRequest, NextResponse } from "next/server";
import { beginStaffPasswordReset, completeStaffPasswordReset, requestStaffPasswordReset, staffRecoveryCookie, staffRecoveryMaxAge, staffRecoveryPath } from "@/lib/staff-password-recovery";
import { isSupabaseSessionCookie } from "@/lib/supabase/session-cookies";
import { acceptStaffInvite, enrollStaffMfa, setInitialStaffPassword, signInStaff, signOutStaff, verifyStaffMfa } from "../actions";

const headers = { "Cache-Control": "private, no-store" };
const recoveryCookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/staff" };

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return new NextResponse("Invalid origin.", { status: 403, headers });
  }
  try {
    const form = await request.formData();
    const intent = form.get("intent");
    if (intent === "enroll") return NextResponse.json(await enrollStaffMfa(), { headers });
    if (intent === "verify") {
      const result = await verifyStaffMfa(form);
      return NextResponse.json(result.startsWith("/") ? { destination: result } : { error: result }, { headers });
    }
    if (intent === "begin-reset") {
      const result = await beginStaffPasswordReset(form);
      if (!("cookie" in result) || !result.cookie) return NextResponse.json(result, { headers });
      const response = NextResponse.json({ destination: staffRecoveryPath }, { headers });
      response.cookies.set(staffRecoveryCookie, result.cookie, { ...recoveryCookieOptions, maxAge: staffRecoveryMaxAge });
      return response;
    }
    if (intent === "complete-reset") {
      const result = await completeStaffPasswordReset(form, request.cookies.get(staffRecoveryCookie)?.value);
      const response = NextResponse.json(result, { headers });
      if ("destination" in result || ("requestNewLink" in result && result.requestNewLink)) {
        response.cookies.set(staffRecoveryCookie, "", { ...recoveryCookieOptions, maxAge: 0 });
      }
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if ("destination" in result && supabaseUrl) {
        for (const { name } of request.cookies.getAll()) {
          if (isSupabaseSessionCookie(name, supabaseUrl)) response.cookies.delete(name);
        }
      }
      return response;
    }
    const path = intent === "login" ? await signInStaff(form)
      : intent === "logout" ? await signOutStaff()
      : intent === "accept" ? await acceptStaffInvite(form)
      : intent === "password" ? await setInitialStaffPassword(form)
      : intent === "request-reset" ? await requestStaffPasswordReset(form)
      : "/sign-in";
    return NextResponse.redirect(new URL(path, request.url), { status: 303, headers });
  } catch {
    return NextResponse.json({ error: "Staff sign-in is temporarily unavailable." }, { status: 503, headers });
  }
}
