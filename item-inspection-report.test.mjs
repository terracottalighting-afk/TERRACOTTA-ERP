import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as purchasing from "./src/lib/purchasing.ts";
import * as requirements from "./src/lib/inspection-requirements.ts";

const { outputText } = ts.transpileModule(readFileSync(new URL("./src/lib/inspection-report.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

test("item report issues reflect saved corrections, round-specific evidence and unresolved retests", async () => {
  const initial = { id: "first", round_number: 1, inspection_point_id: "point", checkpoint_name: "Carton Drop Test", pass_fail_status: "fail", actual_result: "Carton split" };
  const retest = { ...initial, id: "retest", round_number: 2, pass_fail_status: "na", actual_result: null };
  const rounds = [initial];
  let evidence = [];
  const tables = {
    vendor_purchase_order: [{ vendor_po_number: "PO", vendor_name_snapshot: "Vendor" }],
    vendor_purchase_order_line: [{ product_sku_snapshot: "SKU", quantity_ordered: 2 }],
    factory_inspection: [{ id: "inspection" }],
    factory_inspection_product: [{ id: "sample", sampled_quantity: null }],
    factory_inspection_area_setting: [{ id: "area", area_name: "Packing Condition", is_active: true }],
    factory_inspection_point_setting: [{ id: "point", area_id: "area", is_active: true }],
  };
  const modules = {
    "node:crypto": await import("node:crypto"),
    "@/lib/purchasing": purchasing,
    "@/lib/inspection-requirements": requirements,
    "@/lib/factory-inspection-rounds": {
      readFactoryInspectionRounds: async () => ({ data: rounds }),
      readFactoryInspectionEvidence: async (ids) => evidence.filter((image) => ids.includes(image.factory_inspection_line_id)),
    },
    "@/lib/inspection-sku-data": {
      inspectionPointsWithAreas: (points) => points,
      readInspectionPlans: async () => ({ line: { point: { status: "required" } } }),
      readInspectionProducts: async () => ({ data: [] }),
    },
    "@/lib/supabase/admin": {
      createSupabaseUntypedAdminClient: () => ({
        from(table) {
          const data = tables[table];
          const query = {
            select: () => query, eq: () => query, order: () => query, limit: () => query,
            maybeSingle: () => ({ data: data[0] }),
            then: (resolve) => resolve({ data }),
          };
          return query;
        },
      }),
    },
  };
  const exports = {};
  new Function("exports", "require", outputText)(exports, (id) => modules[id]);
  const reload = () => exports.getInspectionReport("order", "line");

  const original = await reload();
  assert.equal(original.sampledQuantity, null);
  assert.equal(original.issues.length, 1);
  assert.equal(original.issues[0].area, "Packing Condition");
  assert.equal(original.issues[0].observation, "Carton split");
  assert.equal(original.issues[0].retestStatus, "No retest recorded");
  assert.equal(original.issues[0].evidence[0].missingRequired, true);
  assert.equal(original.areas[0].initialRecorded, 1);
  assert.equal(original.areas[0].summary.failed, 1);
  assert.equal(original.areas[0].retestsPassed, 0);

  rounds.push(retest);
  Object.assign(tables.factory_inspection_product[0], { sampled_quantity: 1, inspection_date: "2026-11-29" });
  retest.corrective_action = "Reinforce carton";
  retest.responsible_person = "QA lead";
  evidence = ["first", "retest"].map((id) => ({
    factory_inspection_line_id: id, display_name: id === "first" ? "Original damage" : "Reinforced carton",
    attachment: { original_file_name: id + ".jpg" },
  }));
  const corrected = await reload();
  assert.equal(corrected.sampledQuantity, 1);
  assert.equal(corrected.inspectionDate, "2026-11-29");
  assert.equal(corrected.issues[0].retestStatus, "Retest pending · Round 2");
  assert.equal(corrected.areas[0].initialRecorded, 1);
  assert.equal(corrected.areas[0].summary.failed, 1);
  assert.equal(corrected.areas[0].retestsPassed, 0);
  assert.equal(corrected.issues[0].correctiveAction, "Reinforce carton");
  assert.equal(corrected.issues[0].responsiblePerson, "QA lead");
  assert.deepEqual(corrected.issues[0].evidence.map(({ round, files, missingRequired }) => ({ round, files, missingRequired })), [
    { round: 1, files: ["Original damage"], missingRequired: false },
    { round: 2, files: ["Reinforced carton"], missingRequired: false },
  ]);
  assert.notEqual(exports.inspectionReportRevision(original), exports.inspectionReportRevision(corrected));

  retest.pass_fail_status = "pass";
  const resolved = await reload();
  assert.deepEqual(resolved.issues, []);
  assert.equal(resolved.areas[0].initialRecorded, 1);
  assert.equal(resolved.areas[0].summary.failed, 0);
  assert.equal(resolved.areas[0].retestsPassed, 1);
  assert.equal(resolved.areas[0].points[0].status, "FAIL");
  assert.equal(resolved.areas[0].points[1].status, "PASS");
});
