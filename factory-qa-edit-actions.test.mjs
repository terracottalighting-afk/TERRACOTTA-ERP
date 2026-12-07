import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const actions = [
  "logFactoryQaEdit", "saveFactoryInspectionProductDetailsAction",
  "saveFactoryInspectionResultAction", "uploadFactoryInspectionImageAction",
];
const source = ts.createSourceFile("erp-router.tsx",
  readFileSync(new URL("./src/app/erp-router.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const { outputText } = ts.transpileModule(source.statements.filter((node) =>
  ts.isFunctionDeclaration(node) && actions.includes(node.name?.text),
).map((node) => node.getText(source)).join("\n"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
});

test("QA save actions persist ordinary edits and conditionally attribute edits to the ERP actor", async () => {
  let access = { allowed: true, actor: null };
  const sample = { id: "sample" };
  const retest = { id: "retest", pass_fail_status: "na" };
  const audit = [];
  const photos = [];
  const objects = [];
  const supabase = {
    from(table) {
      let values;
      const data = () => {
        if (table === "vendor_purchase_order_line") return { quantity_ordered: 2 };
        if (table === "factory_inspection_product") return Object.assign(sample, values);
        if (table === "factory_inspection_line") return values ? Object.assign(retest, values) : retest;
        if (table === "attachment") { photos.push(values); return { id: "photo" }; }
        if (table === "factory_inspection_line_image") { photos.push(values); return null; }
        assert.fail(table);
      };
      const query = {
        select: () => query, eq: () => query, order: () => query,
        update: (delta) => { values = delta; return query; },
        insert: (delta) => { values = delta; return query; },
        maybeSingle: () => ({ data: data() }),
        single: () => ({ data: data() }),
        limit: () => ({ data: [{ id: "inspection" }] }),
        then: (resolve) => resolve({ data: data() }),
      };
      return query;
    },
    async rpc(name, payload) {
      if (name === "log_factory_qa_edit") audit.push(payload);
      else if (name === "save_factory_inspection_round") {
        Object.assign(retest, { pass_fail_status: payload.p_status, actual_result: payload.p_actual_result });
      } else assert.fail(name);
      return {};
    },
    storage: { from: () => ({ upload: async (path, bytes) => { objects.push({ path, bytes }); return {}; } }) },
  };
  const deps = {
    textValue: (form, key) => String(form.get(key) ?? "").trim(),
    withPurchasingReturn: (href) => href,
    redirect: (url) => { throw new Error(url); },
    getFactoryQaEditAccess: async () => access,
    createSupabaseUntypedAdminClient: () => supabase,
    ensureFactoryInspectionResultLine: async (_po, _line, _point, roundNumber) => ({ inspectionId: "inspection", resultLineId: "retest", roundNumber }),
    refreshFactoryInspectionStatus: async () => {},
    revalidatePath: () => {},
  };
  const api = new Function(...Object.keys(deps), outputText + "\nreturn {" + actions.join(",") + "};")(...Object.values(deps));
  const form = (values) => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ purchase_order_id: "po", purchase_order_line_id: "line",
      inspection_point_id: "carton", round_number: "2", ...values })) data.set(key, value);
    return data;
  };
  await assert.rejects(api.saveFactoryInspectionProductDetailsAction(undefined, form({ sampled_quantity: "1", inspection_date: "2026-11-29" })), /po_tab=ex_factory_qa&qa_line=line$/);
  assert.deepEqual(sample, { id: "sample", sampled_quantity: 1, inspection_date: "2026-11-29" });
  assert.equal(audit[0].p_actor, null);

  await assert.rejects(api.saveFactoryInspectionResultAction(undefined, form({
    intent: "correction", corrective_action: "Reinforced carton", responsible_person: "QA lead",
  })), /#qa-point-carton-round-2$/);
  assert.equal(retest.corrective_action, "Reinforced carton");
  assert.equal(retest.pass_fail_status, "na");

  access = { allowed: true, actor: "staff" };
  await assert.rejects(api.saveFactoryInspectionResultAction(undefined, form({ pass_fail_status: "pass", actual_result: "Carton stayed closed" })), /#qa-point-carton-round-2$/);
  assert.equal(retest.pass_fail_status, "pass");
  assert.equal(retest.actual_result, "Carton stayed closed");
  assert.equal(audit.at(-1).p_actor, "staff");

  const png = new File([Uint8Array.from([137, 80, 78, 71])], "carton.png", { type: "image/png" });
  await assert.rejects(api.uploadFactoryInspectionImageAction(undefined, form({ inspection_image: png })), /#qa-point-carton-round-2$/);
  assert.match(objects[0].path, /^factory-inspections\/inspection\/retest\/.*-carton\.png$/);
  assert.deepEqual(objects[0].bytes, new Uint8Array(await png.arrayBuffer()));
  assert.equal(photos[0].uploaded_by_user_id, "staff");
  assert.equal(photos[1].file_id, "photo");

  access = { allowed: false, actor: null };
  await assert.rejects(api.saveFactoryInspectionProductDetailsAction(undefined, form({ sampled_quantity: "2", inspection_date: "2026-11-29" })),
    /Edit%20Factory%20QA%20permission/);
  assert.equal(sample.sampled_quantity, 1);
});
