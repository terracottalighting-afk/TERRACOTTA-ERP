import { NextRequest, NextResponse } from "next/server";
import { signInStaff, signOutStaff, verifyStaffMfa } from "../actions";
const headers = { "Cache-Control": "private, no-store" };


export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return new NextResponse("Invalid origin.", { status: 403, headers });
  }
  try {
    const form = await request.formData();
    const intent = form.get("intent");

    if (intent === "verify") {
      const result = await verifyStaffMfa(form);
      return NextResponse.json(result.startsWith("/") ? { destination: result } : { error: result }, { headers });
    }
    if (intent !== "login" && intent !== "logout") return new NextResponse(null,{status:403,headers});
    const path = intent === "login" ? await signInStaff(form) : await signOutStaff();
    return NextResponse.redirect(new URL(path, request.url), { status: 303, headers });
  } catch {
    return NextResponse.json({ error: "Staff sign-in is temporarily unavailable." }, { status: 503, headers });
  }
}
