import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const router = readFileSync(
  new URL("src/app/erp-router.tsx", import.meta.url),
  "utf8",
);
const editor = readFileSync(
  new URL("src/components/customers/edit-account-profile-form.tsx", import.meta.url),
  "utf8",
);

test("customer detail exposes account status and a direct change-status link", () => {
  assert.match(router, /<dt>Account Status<\/dt>/);
  assert.match(router, /label\(dashboard\.customer\.status\)/);
  assert.match(router, />\s*Change Status\s*<\/Link>/);
  assert.match(router, /#account-status/);
});

test("account status editor uses active Admin Customer Settings options", () => {
  const updateAccountProfileAction = router.slice(
    router.indexOf("async function updateAccountProfileAction"),
    router.indexOf("async function validateProductClassification"),
  );
  assert.match(editor, /Account Status/);
  assert.match(editor, /id="account-status"/);
  assert.match(editor, /statusOptions\.map/);
  assert.match(updateAccountProfileAction, /createSupabaseUntypedAdminClient/);
  assert.match(updateAccountProfileAction, /from\("customer_status_setting"\)/);
  assert.match(updateAccountProfileAction, /\.eq\("status_code", status\)/);
  assert.match(updateAccountProfileAction, /\.eq\("is_active", true\)/);
  assert.doesNotMatch(
    updateAccountProfileAction,
    /const status = \[\s*"pending",\s*"active",\s*"inactive"/,
  );
});
