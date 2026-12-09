import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as crypto from "node:crypto";
import test from "node:test";
import ts from "typescript";

function setup() {
  const staff = { id: "staff-record", auth_user_id: "auth-user", email: "staff@example.invalid", last_login_at: "2026-12-08", is_active: true, user_type: "internal" };
  const user = { id: staff.auth_user_id, email: staff.email };
  const event = { sendError: null, auditError: null, updateError: null };
  const audits = [];
  const sends = [];
  const sessions = [];
  const updated = [];
  const revocations = [];
  const factors = [];
  const validToken = "a".repeat(64);
  const liveTokens = new Set([validToken]);
  const db = {
    auth: { admin: { async getUserById(id) {
      assert.equal(id, staff.auth_user_id);
      return { data: { user } };
    } } },
    from(table) {
      if (table === "audit_log") return { async insert(row) { audits.push(row); return { error: event.auditError }; } };
      assert.equal(table, "user_account");
      const filters = [];
      const query = {
        select: () => query,
        eq(key, value) { filters.push([key, value]); return query; },
        async maybeSingle() { return { data: filters.every(([key, value]) => staff[key] === value) ? staff : null }; },
      };
      return query;
    },
  };
  const mocks = {
    "server-only": {},
    "node:crypto": crypto,
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => db },
    "@supabase/supabase-js": { createClient(_url, _key, options) {
      assert.equal(options.auth.persistSession, false);
      assert.equal(options.auth.autoRefreshToken, false);
      return { auth: {
        async resetPasswordForEmail(email, options) {
          sends.push([email, options]);
          return { error: event.sendError };
        },
        async verifyOtp({ token_hash, type }) {
          assert.equal(type, "recovery");
          if (!liveTokens.delete(token_hash)) return { data: {}, error: new Error("expired or used") };
          sessions.push(user.id);
          return { data: { user, session: { access_token: "access-fixture", refresh_token: "refresh-fixture" } } };
        },
        async setSession({ access_token, refresh_token }) {
          assert.equal(access_token, "access-fixture");
          assert.equal(refresh_token, "refresh-fixture");
          return { data: { user: revocations.length ? null : user } };
        },
        mfa: {
          async listFactors() { return { data: { all: factors, totp: factors }, error: null }; },
          async challengeAndVerify({ factorId, code }) {
            assert.equal(factorId, "test-factor");
            return { error: code === "123456" ? null : new Error("bad code") };
          },
        },
        async updateUser(args) { updated.push(args); return { error: event.updateError }; },
        async signOut({ scope }) { revocations.push(scope); },
      } };
    } },
  };
  const file = new URL("./src/lib/staff-password-recovery.ts", import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const recovery = {};
  new Function("require", "exports", "process", outputText)((id) => mocks[id], recovery, { env: {
    ERP_BASE_URL: "https://erp.example.invalid",
    NEXT_PUBLIC_SUPABASE_URL: "https://db.example.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
    SUPABASE_SERVICE_ROLE_KEY: "fixture-secret",
  } });
  return { recovery, staff, user, event, validToken, sends, audits, sessions, updated, revocations, factors };
}

function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

test("recovery requests have the same response for active, absent, inactive, and rate-limited accounts", async () => {
  const { recovery, staff, sends, event } = setup();
  const request = (email) => recovery.requestStaffPasswordReset(form({ email }));
  const expected = await request(" STAFF@example.invalid ");
  assert.equal(expected, "/staff/forgot-password?status=requested");
  assert.deepEqual(sends, [[staff.email, { redirectTo: "https://erp.example.invalid/staff/reset-password" }]]);
  assert.equal(await request("absent@example.invalid"), expected);
  staff.is_active = false;
  assert.equal(await request(staff.email), expected);
  assert.equal(sends.length, 1);
  staff.is_active = true;
  event.sendError = { status: 429 };
  assert.equal(await request(staff.email), expected);
});

test("admin-assisted requests audit the selected record and outcome and require an audit before sending", async () => {
  const { recovery, staff, event, sends, audits } = setup();
  const request = () => recovery.sendStaffPasswordResetAsAdmin("admin-record", staff.id);
  assert.deepEqual(await request(), { notice: "Password reset email sent." });
  assert.equal(sends[0][0], staff.email);
  assert.deepEqual(audits.map((row) => [row.changed_by_user_id, row.entity_id, row.action, row.new_values_json]), [
    ["admin-record", staff.id, "staff_password_reset_email", { outcome: "requested" }],
    ["admin-record", staff.id, "staff_password_reset_email", { outcome: "sent" }],
  ]);
  event.sendError = { status: 429 };
  assert.match((await request()).error, /could not be sent/);
  assert.deepEqual(audits.at(-1).new_values_json, { outcome: "failed" });
  event.auditError = new Error("audit unavailable");
  assert.match((await request()).error, /could not be recorded/);
  assert.equal(sends.length, 2);
});

test("a reset consumes the email link once and uses an isolated session to save the password", async () => {
  const { recovery, validToken, updated, revocations } = setup();
  const begin = (token) => recovery.beginStaffPasswordReset(form({ token_hash: token }));
  assert.equal((await begin("b".repeat(64))).requestNewLink, true);
  const { cookie } = await begin(validToken);
  assert.equal((await begin(validToken)).requestNewLink, true);
  assert.deepEqual(recovery.staffRecoveryState(cookie), { requiresMfa: false });
  assert.equal(recovery.staffRecoveryState("broken" + cookie), null);
  const reset = (password, confirmation = password) => recovery.completeStaffPasswordReset(form({ password, confirmation }), cookie);
  assert.match((await reset("short")).error, /matching passwords/);
  assert.match((await reset("correct-length", "different-password")).error, /matching passwords/);
  assert.deepEqual(await reset("valid-password"), { destination: "/sign-in?status=password-reset" });
  assert.equal((await reset("replacement-password")).requestNewLink, true);
  assert.deepEqual(updated, [{ password: "valid-password" }]);
  assert.deepEqual(revocations, ["global"]);
});

test("an outstanding link cannot change the password after staff deactivation", async () => {
  const { recovery, staff, validToken, updated, revocations } = setup();
  const { cookie } = await recovery.beginStaffPasswordReset(form({ token_hash: validToken }));
  staff.is_active = false;
  const result = await recovery.completeStaffPasswordReset(form({ password: "valid-password", confirmation: "valid-password" }), cookie);
  assert.equal(result.requestNewLink, true);
  assert.deepEqual(updated, []);
  assert.deepEqual(revocations, ["local"]);
});

test("MFA-enrolled staff can retry the authenticator before saving a password", async () => {
  const { recovery, validToken, updated, revocations, factors } = setup();
  factors.push({ id: "test-factor", factor_type: "totp", status: "verified" });
  const { cookie } = await recovery.beginStaffPasswordReset(form({ token_hash: validToken }));
  assert.deepEqual(recovery.staffRecoveryState(cookie), { requiresMfa: true });
  const reset = (code) => recovery.completeStaffPasswordReset(form({ password: "valid-password", confirmation: "valid-password", code }), cookie);
  assert.match((await reset("")).error, /six-digit/);
  assert.match((await reset("999999")).error, /could not be verified/);
  assert.deepEqual(updated, []);
  assert.deepEqual(revocations, []);
  assert.deepEqual(await reset("123456"), { destination: "/sign-in?status=password-reset" });
  assert.deepEqual(updated, [{ password: "valid-password" }]);
});
