import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Pending and Hold orders use separate admin-managed reason lists", () => {
  const fields = read("src/components/orders/order-status-fields.tsx");
  const entry = read("src/components/orders/order-entry-form.tsx");
  const editor = read("src/components/orders/edit-order-page.tsx");
  const detail = read("src/components/orders/order-detail-page.tsx");
  const router = read("src/app/erp-router.tsx");
  const admin = read("src/components/admin/order-settings-manager.tsx");
  const tabs = read("src/components/admin/admin-tab-config.ts");
  const migration = read("supabase/migrations/202611150003_admin_order_status_reasons.sql");
  const permissions = read("supabase/migrations/202611150004_order_status_reason_permissions.sql");

  assert.match(fields, /status === "pending" \|\| status === "hold"/);
  assert.match(fields, /status === "pending" \? "Pending Reason" : "Hold Reason"/);
  assert.match(fields, /name="status_reason_setting_id"[\s\S]*?required/);
  assert.match(fields, /selectedReason\?\.isOther[\s\S]*?name="status_reason_other"/);
  assert.match(entry, /<OrderStatusFields reasons=\{reasons\} \/>/);
  assert.match(editor, /<OrderStatusFields allowCancelled/);
  assert.match(detail, /order\.status_reason \? <div><dt>\{order\.status === "pending" \? "Pending Reason" : "Hold Reason"\}<\/dt><dd>\{order\.status_reason\}<\/dd><\/div>/);
  assert.match(router, /resolveOrderStatusReasonSelection\(orderStatus, statusReasonSettingId, statusReasonOther\)/);
  assert.match(router, /resolveOrderStatusReasonSelection\(requestedStatus, statusReasonSettingId, statusReasonOther\)/);
  assert.match(router, /setting\.order_status !== orderStatus/);
  assert.match(router, /setting\.is_other && !otherReason/);
  assert.match(tabs, /\{ id: "orders", label: "Order Settings" \}/);
  assert.match(admin, /Pending Reasons/);
  assert.match(admin, /Hold Reasons/);
  assert.match(migration, /create table if not exists public\.order_status_reason_setting/);
  assert.match(migration, /order_status_reason_setting_one_other_per_status/);
  assert.match(migration, /status_reason_setting_id uuid/);
  assert.match(permissions, /grant select, insert, update, delete[\s\S]*?public\.order_status_reason_setting[\s\S]*?service_role/);
});
