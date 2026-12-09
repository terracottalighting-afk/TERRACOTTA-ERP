import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { NextRequest } from "next/server.js";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const origin = "http://localhost:3000";
const cookieName = "sb-fixture-auth-token";

function serverFixture() {
  const staff = {
    admin: { id: "admin", display_name: "Admin fixture", is_active: true, mfa_required: true, last_login_at: "2026-12-06" },
    viewer: { id: "viewer", display_name: "Viewer fixture", is_active: true, mfa_required: true, last_login_at: "2026-12-06" },
    invited: { id: "invited", display_name: "Invited fixture", is_active: true, mfa_required: true, last_login_at: null },
  };
  let session = "";
  let viewerAllowed = true;

  function authClient(getSession, setSession) {
    const auth = {
      getClaims: async () => ({ data: null, error: null }),
      getUser: async () => {
        const id = getSession().split(":")[0];
        return staff[id]
          ? { data: { user: { id } }, error: null }
          : { data: { user: null }, error: { code: "session_expired" } };
      },
      signInWithPassword: async ({ email, password }) => {
        const id = email.split("@")[0];
        if (!staff[id] || password !== "fixture-only") return { error: true };
        setSession(id + ":aal1");
        return { error: null };
      },
      signOut: async () => { setSession(""); return { error: null }; },
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: getSession().split(":")[1] }, error: null }),
        challengeAndVerify: async ({ code }) => {
          if (code !== "012345") return { error: true };
          setSession(getSession().split(":")[0] + ":aal2");
          return { error: null };
        },
      },
    };
    return { auth };
  }

  function db() {
    return {
      from(table) {
        let id;
        let changes;
        return {
          select() { return this; },
          order() { return this; },
          update(values) { changes = values; return this; },
          eq(field, value) {
            if (["id", "auth_user_id", "user_role.user_id"].includes(field)) id = value;
            return this;
          },
          async maybeSingle() { return { data: staff[id] ?? null, error: null }; },
          then(resolve) {
            if (changes) Object.assign(staff[id], changes);
            const data = table === "role" && id === "admin" ? [{ role_code: "system_admin" }] : [];
            return Promise.resolve({ data, error: null }).then(resolve);
          },
        };
      },
    };
  }

  const modules = new Map();
  const files = {
    "@/lib/staff-access": "src/lib/staff-access.ts",
    "@/lib/erp-workspace-access": "src/lib/erp-workspace-access.ts",
    "@/lib/supabase/session-cookies": "src/lib/supabase/session-cookies.ts",
    "./module-nav": "src/app/module-nav.tsx",
    "./erp-header": "src/app/erp-header.tsx",
    "../actions": "src/app/staff/actions.ts",
  };
  const mocks = {
    "server-only": {},
    "@/lib/staff-password-recovery": {
      requestStaffPasswordReset: async () => "/staff/forgot-password?status=requested",
      beginStaffPasswordReset: async () => ({ cookie: "sealed-fixture" }),
      completeStaffPasswordReset: async () => ({ destination: "/sign-in?status=password-reset" }),
      staffRecoveryCookie: "erp-staff-password-recovery",
      staffRecoveryMaxAge: 600,
      staffRecoveryPath: "/staff/reset-password",
    },
    "@supabase/ssr": {
      createServerClient: (_url, _key, { cookies }) => authClient(
        () => cookies.getAll().find(({ name }) => name === cookieName)?.value ?? "",
        () => {},
      ),
    },
    "@/lib/supabase/server": { createSupabaseServerClient: async () => authClient(() => session, (value) => { session = value; }) },
    "@/lib/supabase/admin": { createSupabaseAdminClient: db },
    "@/lib/internal-approval-access": { internalErpUserHasPermission: async (_db, id) => id === "admin" || (id === "viewer" && viewerAllowed) },
    "@/lib/erp-identity": { getErpMarketLogos: async () => [] },
    "./erp-router": { ErpRouter: () => "Admin Dashboard fixture" },
  };
  const env = { NEXT_PUBLIC_SUPABASE_URL: "http://fixture.invalid", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture-key" };
  function load(file) {
    if (modules.has(file)) return modules.get(file);
    const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
      fileName: file,
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    const exports = {};
    const imports = (id) => mocks[id] ?? (files[id] ? load(files[id]) : require(id));
    new Function("require", "exports", "process", outputText)(imports, exports, { env });
    modules.set(file, exports);
    return exports;
  }

  const { proxy } = load("src/proxy.ts");
  const { POST } = load("src/app/staff/session/route.ts");
  const Home = load("src/app/page.tsx").default;
  const request = (path, method = "GET") => new NextRequest(new URL(path, origin), {
    method,
    headers: session ? { cookie: cookieName + "=" + session } : {},
  });
  const submit = (fields, headers = { origin }) => POST(new NextRequest(origin + "/staff/session", {
    method: "POST",
    headers,
    body: new URLSearchParams(fields),
  }));
  const dashboard = async () => renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
  return {
    request, proxy, submit, dashboard, load,
    setSession(value) { session = value; },
    denyViewer() { viewerAllowed = false; },
  };
}

test("staff sign in, verify MFA, land on the same dashboard, and retain their session on refresh", async () => {
  for (const account of ["admin", "viewer"]) {
    const erp = serverFixture();
    assert.equal((await erp.proxy(erp.request("/"))).headers.get("location"), origin + "/sign-in");
    assert.equal((await erp.proxy(erp.request("/api/packing-list/pdf"))).status, 401);

    const login = await erp.submit({ intent: "login", email: account + "@example.com", password: "fixture-only" });
    assert.equal(login.headers.get("location"), origin + "/staff/security");
    assert.equal((await erp.proxy(erp.request("/?module=admin"))).headers.get("location"), origin + "/staff/security");
    assert.equal((await erp.proxy(erp.request("/api/packing-list/pdf"))).status, 403);
    assert.equal((await erp.proxy(erp.request("/staff/security"))).status, 200);
    assert.equal((await erp.proxy(erp.request("/staff/security"))).status, 200);
    const rejectedCode = await erp.submit({ intent: "verify", code: "999999", factor_id: "fixture-factor" });
    assert.match((await rejectedCode.json()).error, /could not be verified/);
    assert.equal((await erp.proxy(erp.request("/"))).headers.get("location"), origin + "/staff/security");
    const verification = await erp.submit({ intent: "verify", code: "012345", factor_id: "fixture-factor" });
    assert.deepEqual(await verification.json(), { destination: "/" });
    assert.equal((await erp.proxy(erp.request("/"))).status, 200);
    assert.equal((await erp.proxy(erp.request("/"))).status, 200);
    const dashboard = await erp.dashboard();
    assert.match(dashboard, /ERP Dashboard/);
    assert.equal((dashboard.match(/erp-module-card/g) ?? []).length, 12);

    if (account === "admin") {
      assert.equal((dashboard.match(/aria-disabled="true"/g) ?? []).length, 0);
      assert.match(dashboard, /href="\/\?module=admin"/);
      assert.equal((await erp.proxy(erp.request("/?module=admin"))).status, 200);
    } else {
      assert.equal((dashboard.match(/aria-disabled="true"/g) ?? []).length, 11);
      assert.match(dashboard, /href="\/staff\/reports"/);
      assert.doesNotMatch(dashboard, /href="\/\?module=admin"|Configure brands|tabindex=/i);
      assert.equal((await erp.proxy(erp.request("/?module=admin"))).headers.get("location"), origin + "/?access=denied");
      assert.equal((await erp.proxy(erp.request("/?module=reports"))).headers.get("location"), origin + "/?access=denied");
      assert.equal((await erp.proxy(erp.request("/staff/reports"))).status, 200);
      assert.equal((await erp.proxy(erp.request("/staff/reports", "POST"))).status, 403);
      assert.equal((await erp.proxy(erp.request("/?module=home&module=admin"))).headers.get("location"), origin + "/?access=denied");
      assert.equal((await erp.proxy(erp.request("/?customer=id"))).headers.get("location"), origin + "/?access=denied");
      erp.denyViewer();
      assert.equal((await erp.proxy(erp.request("/staff/reports"))).headers.get("location"), origin + "/?access=denied");
      assert.equal(((await erp.dashboard()).match(/aria-disabled="true"/g) ?? []).length, 12);
    }

    assert.equal((await erp.submit({ intent: "logout" })).headers.get("location"), origin + "/sign-in");
    assert.equal((await erp.proxy(erp.request("/"))).headers.get("location"), origin + "/sign-in");
  }
});

test("expired sessions require sign-in and new invitees must set a password before ERP access", async () => {
  const erp = serverFixture();
  erp.setSession("expired");
  assert.equal((await erp.proxy(erp.request("/"))).headers.get("location"), origin + "/sign-in");
  erp.setSession("invited:aal1");
  assert.equal((await erp.proxy(erp.request("/"))).headers.get("location"), origin + "/staff/password");
  assert.deepEqual(await (await erp.submit({ intent: "verify", code: "012345", factor_id: "fixture-factor" })).json(), { destination: "/staff/password" });
});

test("the staff cookie lasts only for the browser session and can still be removed", () => {
  const erp = serverFixture();
  const { browserSessionCookieOptions, isSupabaseSessionCookie } = erp.load("src/lib/supabase/session-cookies.ts");
  const options = browserSessionCookieOptions({ path: "/", maxAge: 34560000 });
  assert.equal(options.path, "/");
  assert.equal(options.maxAge, undefined);
  assert.equal(browserSessionCookieOptions({ path: "/", maxAge: 0 }).maxAge, 0);
  assert.equal(isSupabaseSessionCookie(cookieName + ".0", "http://fixture.invalid"), true);
  assert.equal(isSupabaseSessionCookie("sb-other-auth-token", "http://fixture.invalid"), false);
});

test("recovery pages are reachable while signed out and a reset clears ERP session cookies", async () => {
  const erp = serverFixture();
  for (const path of ["/staff/forgot-password", "/staff/reset-password"]) {
    assert.equal((await erp.proxy(erp.request(path))).status, 200);
    assert.equal((await erp.proxy(erp.request(path, "POST"))).status, 405);
  }
  const sent = await erp.submit({ intent: "request-reset" });
  assert.equal(sent.headers.get("location"), origin + "/staff/forgot-password?status=requested");
  const denied = await erp.submit({ intent: "complete-reset" }, { origin: "https://cross-origin.invalid" });
  assert.equal(denied.status, 403);
  const begun = await erp.submit({ intent: "begin-reset" });
  assert.deepEqual(await begun.json(), { destination: "/staff/reset-password" });
  assert.match(begun.headers.get("set-cookie"), /erp-staff-password-recovery=sealed-fixture;.*Path=\/staff;.*HttpOnly/i);
  const reset = await erp.submit({ intent: "complete-reset" }, { origin, cookie: `${cookieName}.0=fixture; other=value` });
  assert.deepEqual(await reset.json(), { destination: "/sign-in?status=password-reset" });
  assert.match(reset.headers.get("set-cookie"), new RegExp(cookieName + "\\.0=;"));
  assert.doesNotMatch(reset.headers.get("set-cookie"), /other=/);
  assert.equal((await erp.proxy(erp.request("/"))).headers.get("location"), origin + "/sign-in");
});
