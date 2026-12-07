import { NextRequest, NextResponse } from "next/server";
import { acceptStaffInvite, enrollStaffMfa, setInitialStaffPassword, signInStaff, signOutStaff, verifyStaffMfa } from "../actions";

const headers = { "Cache-Control": "private, no-store" };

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
    const path = intent === "login" ? await signInStaff(form)
      : intent === "logout" ? await signOutStaff()
      : intent === "accept" ? await acceptStaffInvite(form)
      : intent === "password" ? await setInitialStaffPassword(form)
      : "/sign-in";
    return NextResponse.redirect(new URL(path, request.url), { status: 303, headers });
  } catch {
    return NextResponse.json({ error: "Staff sign-in is temporarily unavailable." }, { status: 503, headers });
  }
}
