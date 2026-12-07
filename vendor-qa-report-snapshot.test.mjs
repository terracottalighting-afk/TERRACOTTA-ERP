import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("./src/lib/vendor-qa-report-snapshot.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
);

function snapshotStore() {
  const objects = new Map();
  const bucket = {
    async download(path) {
      return objects.has(path) ? { data: new Blob([objects.get(path)]) } :
        { error: { statusCode: "404", message: "Object not found" } };
    },
    async upload(path, data, { upsert }) {
      assert.equal(upsert, false);
      if (objects.has(path)) return { error: { message: "Object already exists" } };
      objects.set(path, Buffer.from(data));
      return { error: null };
    },
  };
  const exports = {};
  const dependencies = {
    "node:crypto": { createHash },
    "@/lib/supabase/admin": { createSupabaseUntypedAdminClient: () => ({ storage: { from: () => bucket } }) },
    "@/lib/vendor-qa-report-data": { validQaId: () => true },
  };
  new Function("exports", "require", outputText)(exports, (id) => dependencies[id]);
  return exports;
}

test("new correction and retest versions leave the preceding snapshot and reviewed PDF unchanged", async () => {
  const store = snapshotStore();
  const data = {
    purchaseOrderId: "po", vendorId: "vendor", poNumber: "VPO-20261002", vendorName: "Vendor",
    stage: "Preliminary", status: "Failed · Inspection incomplete",
    products: [{
      unresolved: ["Carton Drop Test"],
      requirements: { missingSample: true, pending: 20, unconfirmed: 0, missingPhotos: [] },
      areas: [{ points: [
        { round: 1, result: "Fail", observation: "Carton split", evidence: [] },
        { round: 2, result: "Pending", correctiveAction: "Reinforce carton", responsiblePerson: "Inspector A", evidence: [] },
      ] }],
    }],
  };
  const first = await store.saveVendorQaSnapshot(data);
  const firstPdf = Buffer.from("%PDF-1.4\nFailed · Inspection incomplete\n%%EOF\n");
  await store.saveVendorQaPdf(first, firstPdf);
  assert.deepEqual(await store.saveVendorQaSnapshot(data), first);

  const newOwner = structuredClone(data);
  newOwner.products[0].areas[0].points[1].responsiblePerson = "Inspector B";
  const corrected = await store.saveVendorQaSnapshot(newOwner);
  assert.notEqual(corrected.version, first.version);

  const passedRetest = structuredClone(newOwner);
  passedRetest.products[0].areas[0].points[1].result = "Pass";
  passedRetest.products[0].unresolved = [];
  passedRetest.status = "Inspection incomplete";
  const retested = await store.saveVendorQaSnapshot(passedRetest);
  assert.notEqual(retested.version, corrected.version);
  assert.match(retested.generatedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(retested.stage, "Preliminary");
  assert.equal(retested.products[0].areas[0].points[0].result, "Fail");

  assert.deepEqual(await store.readVendorQaSnapshot(first.purchaseOrderId, first.vendorId, first.version), first);
  assert.deepEqual(await store.readVendorQaSnapshot(corrected.purchaseOrderId, corrected.vendorId, corrected.version), corrected);
  assert.deepEqual(Buffer.from(await store.readVendorQaPdf(first)), firstPdf);
});
