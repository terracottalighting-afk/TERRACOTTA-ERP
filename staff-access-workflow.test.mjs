import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const nativeRequire = createRequire(import.meta.url);

function load(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (id) => Object.hasOwn(dependencies, id) ? dependencies[id] : nativeRequire(id),
    result, result.exports,
  );
  return result.exports;
}

test("only MFA-verified admins can invite and grant access, and deactivation blocks an existing session", async (t) => {
  t.mock.method(Date, "now", () => 1796587200000);
  const previous = Object.fromEntries(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "ERP_BASE_URL"].map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "https://db.example.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
    ERP_BASE_URL: "https://erp.example.invalid",
  });
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const adminId = "00000000-0000-4000-8000-000000000001";
  const staffId = "00000000-0000-4000-8000-000000000002";
  const viewerRole = "00000000-0000-4000-8000-000000000003";
  const people = new Map([["admin-auth", { id: adminId, is_active: true, mfa_required: true }]]);
  const roles = new Map([[adminId, [{ role_code: "system_admin" }]]]);
  let currentUser = "admin-auth";
  let assurance = "aal1";
  let invitations = 0;

  const auth = {
    auth: {
      async getUser() { return { data: { user: { id: currentUser } }, error: null }; },
      async verifyOtp() { currentUser = "staff-auth"; assurance = "aal1"; return { error: null }; },
      async updateUser() { return { error: null }; },
      async signInWithPassword() { currentUser = "staff-auth"; assurance = "aal1"; return { error: null }; },
      async signOut() {},
      mfa: {
        async getAuthenticatorAssuranceLevel() { return { data: { currentLevel: assurance }, error: null }; },
        async challengeAndVerify() { assurance = "aal2"; return { error: null }; },
      },
    },
  };
  const db = {
    from(table) {
      const filters = new Map();
      let update;
      const chain = {
        select: () => chain,
        order: () => chain,
        update: (fields) => { update = fields; return chain; },
        eq: (key, value) => { filters.set(key, value); return chain; },
        async maybeSingle() { return { data: people.get(filters.get("auth_user_id")) ?? null, error: null }; },
        then(resolve) {
          if (table === "user_account" && update) {
            const staff = [...people.values()].find(({ id }) => id === filters.get("id"));
            Object.assign(staff, update);
          }
          return Promise.resolve({ data: roles.get(filters.get("user_role.user_id")) ?? [], error: null }).then(resolve);
        },
      };
      return chain;
    },
    auth: { admin: { async inviteUserByEmail(email, options) {
      invitations++;
      assert.equal(email, "viewer@example.invalid");
      assert.equal(options.redirectTo, "https://erp.example.invalid/staff/accept");
      return { data: { user: { id: "staff-auth" } }, error: null };
    } } },
    async rpc(_name, input) {
      if (input.p_operation === "invite") people.set(input.p_auth_user, { id: staffId, is_active: true, mfa_required: true, last_login_at: null });
      if (input.p_operation === "assign") roles.set(input.p_target, [{ role_code: "reports_viewer" }]);
      if (input.p_operation === "deactivate") people.get("staff-auth").is_active = false;
      return { error: null };
    },
  };
  const dependencies = {
    "server-only": {},
    "@/lib/staff-password-recovery": { sendStaffPasswordResetAsAdmin: async (actor, target) => {
      assert.equal(actor, adminId);
      assert.equal(target, staffId);
      return { notice: "Password reset email sent." };
    } },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => db, createSupabaseUntypedAdminClient: () => db },
    "@/lib/supabase/server": { createSupabaseServerClient: async () => auth },
    "@/lib/internal-approval-access": { internalErpUserHasPermission: async (_db, id) => roles.has(id) },
    "next/cache": { revalidatePath() {} },
  };
  const access = load("./src/lib/staff-access.ts", dependencies);
  dependencies["@/lib/staff-access"] = access;
  const sessions = load("./src/app/staff/actions.ts", dependencies);
  const { manageStaff } = load("./src/components/admin/staff-management-actions.ts", dependencies);
  const form = (values) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  };
  const invite = form({ operation: "invite", name: "Test Staff", email: "viewer@example.invalid" });
  const reset = form({ operation: "send-password-reset", target: staffId });
  assert.match((await manageStaff({}, reset)).error, /verified MFA/);
  assert.match((await manageStaff({}, invite)).error, /verified MFA/);
  assert.equal(invitations, 0);
  assurance = "aal2";
  assert.match((await manageStaff({}, invite)).notice, /Invitation sent/);
  assert.equal(invitations, 1);
  assert.equal(await sessions.acceptStaffInvite(form({ token_hash: "a".repeat(64) })), "/staff/password");
  assert.equal(await sessions.setInitialStaffPassword(form({ password: "test-password-1", confirmation: "test-password-1" })), "/staff/security");
  assert.equal(await sessions.signInStaff(form({ email: "viewer@example.invalid", password: "test-password-1" })), "/staff/security");
  assert.equal(await sessions.verifyStaffMfa(form({ code: "123456", factor_id: "fixture-factor" })), "/");
  assert.equal(await access.canViewStaffReport(staffId), false);
  assert.match((await manageStaff({}, form({ operation: "assign", target: staffId, role: viewerRole }))).error, /System Admin/);
  assert.match((await manageStaff({}, reset)).error, /System Admin/);
  currentUser = "admin-auth";
  assurance = "aal2";
  assert.equal((await manageStaff({}, reset)).notice, "Password reset email sent.");
  assert.equal((await manageStaff({}, form({ operation: "assign", target: staffId, role: viewerRole }))).notice, "Role assigned.");
  currentUser = "staff-auth";
  assert.equal((await access.loadStaffIdentity()).roles[0].role_code, "reports_viewer");
  assert.equal(await access.canViewStaffReport(staffId), true);
  currentUser = "admin-auth";
  assert.equal((await manageStaff({}, form({ operation: "deactivate", target: staffId, reason: "Test complete" }))).notice, "Staff access deactivated.");
  currentUser = "staff-auth";
  assert.equal((await access.loadStaffIdentity()).state, "blocked");
});
