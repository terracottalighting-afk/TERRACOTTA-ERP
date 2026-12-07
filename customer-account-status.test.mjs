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
const statusControl = readFileSync(
  new URL("src/components/customers/customer-status-control.tsx", import.meta.url),
  "utf8",
);

test("customer detail exposes account status and opens a focused status dialog", () => {
  assert.match(router, /<dt>Account Status<\/dt>/);
  assert.match(router, /label\(dashboard\.customer\.status\)/);
  assert.match(router, /<CustomerStatusControl/);
  assert.match(statusControl, /aria-haspopup="dialog"/);
  assert.match(statusControl, /<dialog\b/);
  assert.match(statusControl, /useState\(status\)/);
  assert.match(statusControl, /options\.map/);
});

test("status changes validate configured choices and update only the account status", () => {
  const updateStatus = router.slice(
    router.indexOf("async function updateCustomerStatusAction"),
    router.indexOf("async function updateAccountProfileAction"),
  );
  assert.match(updateStatus, /from\("customer_status_setting"\)/);
  assert.match(updateStatus, /\.eq\("status_code", status\)/);
  assert.match(updateStatus, /\.eq\("is_active", true\)/);
  assert.match(updateStatus, /\.update\(\{ status \}\)\.eq\("id", customerId\)\.eq\("status", savedStatus\)/);
  assert.match(updateStatus, /revalidatePath\("\/"\)/);
  assert.doesNotMatch(editor, /name="status"/);
});
