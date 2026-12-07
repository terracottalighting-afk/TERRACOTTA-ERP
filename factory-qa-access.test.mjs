import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function load(path, dependencies, env = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("exports", "require", "process", outputText)(exports, (id) => dependencies[id], {
    env: { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-key", ...env },
  });
  return exports;
}

const send = "purchasing.factory_qa.report.send";
const edit = "purchasing.factory_qa.edit";

function access({ user = { id: "authenticated-user" }, staffType = "internal", grants = {}, overrides = {}, enforceRoles = true } = {}) {
  const admin = {
    from(table) {
      const filters = {};
      const query = {
        select() { return query; },
        eq(column, value) { filters[column] = value; return query; },
        maybeSingle() {
          assert.equal(table, "user_account");
          assert.equal(filters.auth_user_id, user.id);
          assert.equal(filters.is_active, true);
          return { data: staffType === filters.user_type ? { id: "erp-staff" } : null, error: null };
        },
        then(resolve) {
          const permission = filters["permission.permission_code"];
          if (table === "role_permission") {
            assert.equal(filters["role.is_active"], true);
            assert.equal(filters["role.user_role.is_active"], true);
            assert.equal(filters["role.user_role.user_id"], "erp-staff");
            resolve({ data: grants[permission] ?? [], error: null });
          } else {
            assert.equal(table, "user_permission_override");
            assert.equal(filters.user_id, "erp-staff");
            assert.equal(filters.status, "active");
            resolve({ data: overrides[permission] ?? [], error: null });
          }
        },
      };
      return query;
    },
  };
  const shared = load("./src/lib/internal-approval-access.ts", {
    "@/lib/supabase/server": { createSupabaseServerClient: () => ({ auth: { getUser: () => ({ data: { user }, error: null }) } }) },
  });
  return load("./src/lib/factory-qa-access.ts", {
    "@/lib/internal-approval-access": shared,
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => admin },
  }, { ERP_ENFORCE_FACTORY_QA_PERMISSION: enforceRoles ? "true" : undefined });
}

test("editing and sending can be granted independently to a signed-in ERP staff member", async () => {
  const editor = access({ grants: { [edit]: [{ permission_level: "edit" }] } });
  assert.deepEqual(await editor.getFactoryQaEditAccess(), { allowed: true, actor: "erp-staff" });
  assert.equal(await editor.getFactoryQaReportSender(), null);

  const sender = access({ grants: { [send]: [{ permission_level: "approve_post" }] } });
  assert.deepEqual(await sender.getFactoryQaEditAccess(), { allowed: false, actor: null });
  assert.equal(await sender.getFactoryQaReportSender(), "erp-staff");
});

test("before role enforcement, QA uses the current edit policy and retains a real actor when available", async () => {
  const unidentified = access({ user: null, enforceRoles: false });
  assert.deepEqual(await unidentified.getFactoryQaEditAccess(), { allowed: true, actor: null });
  assert.equal(await unidentified.getFactoryQaReportSender(), null);

  const identified = access({ enforceRoles: false });
  assert.deepEqual(await identified.getFactoryQaEditAccess(), { allowed: true, actor: "erp-staff" });
  assert.equal(await identified.getFactoryQaReportSender(), null);

  const enforced = access({ user: null, enforceRoles: true });
  assert.deepEqual(await enforced.getFactoryQaEditAccess(), { allowed: false, actor: null });
});

test("send authorization requires an active staff session and an effective send grant", async () => {
  const grants = { [send]: [{ permission_level: "approve_post" }] };
  for (const options of [
    { user: null, grants },
    { staffType: "customer_portal", grants },
    { grants: { [send]: [{ permission_level: "view" }] } },
    { grants, overrides: { [send]: [{ override_type: "deny", permission_level: "none" }] } },
    { grants, overrides: { [send]: [{ override_type: "restrict", permission_level: "view" }] } },
  ]) {
    assert.equal(await access(options).getFactoryQaReportSender(), null);
  }
});
