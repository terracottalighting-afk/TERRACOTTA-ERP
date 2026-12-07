import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as emailWorkflow from "./src/lib/vendor-qa-email.ts";
const { deliverVendorQaEmail, draftVendorQaEmail, qaPdfHash, vendorQaRecipientSuggestion } = emailWorkflow;

const { outputText } = ts.transpileModule(readFileSync(new URL("./src/app/inspection-reports/actions.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const poId = "po-01";
const version = "a".repeat(64);
const fakePdf = (sku) => Buffer.from(`%PDF-1.4\n${sku}\n%%EOF\n`);

function harness(files, { actor = "erp-staff", canSend = true, configured = true, reject = false, timeout = false, auditUnavailable = false } = {}) {
  const events = [];
  const attempts = new Set();
  const dataFor = (po, vendor, revision) => po === poId && revision === version ? files[vendor] : undefined;
  const exported = {};
  const stubs = {
    "next/navigation": { redirect: (location) => location },
    "next/cache": { revalidatePath() {} },
    "@/lib/inspection-report": {},
    "@/lib/inspection-report-pdf": {},
    "@/lib/vendor-qa-report-data": {},
    "@/lib/vendor-qa-report-navigation": {},
    "@/lib/factory-qa-access": { getFactoryQaReportSender: async () => canSend ? actor : null },
    "@/lib/vendor-qa-report-snapshot": {
      readVendorQaSnapshot: async (po, vendor, revision) => dataFor(po, vendor, revision)?.report ?? null,
      readVendorQaPdf: async (report) => files[report.vendorId]?.pdf ?? null,
      vendorQaFilename: (report) => `${report.vendorId}.pdf`,
      vendorQaHref: (po, vendor, revision) => `/${po}/${vendor}/${revision}`,
    },
    "@/lib/vendor-qa-email": {
      ...emailWorkflow,
      deliverVendorQaEmail: (email, token) => deliverVendorQaEmail(email, token, async (_url, options) => {
        events.push({ kind: "provider", payload: JSON.parse(options.body) });
        if (timeout) throw new Error("Timed out");
        if (reject) return Response.json({ ErrorCode: 406 }, { status: 422 });
        return Response.json({ ErrorCode: 0, MessageID: "provider-1", SubmittedAt: "2026-11-29T13:00:00Z" });
      }),
    },
    "@/lib/vendor-qa-email-store": {
      beginVendorQaEmail: async (report, attempt) => {
        if (auditUnavailable) return { error: { code: "PGRST202" } };
        if (attempts.has(attempt.id)) return { error: { code: "23505" } };
        attempts.add(attempt.id);
        events.push({ kind: "begin", report, attempt });
        return { error: null };
      },
      finishVendorQaEmail: async (id, actor, delivery) => {
        events.push({ kind: "finish", id, actor, delivery });
        return { error: null };
      },
    },
  };
  new Function("exports", "require", "process", outputText)(exported, (id) => stubs[id], {
    env: configured ? { POSTMARK_SERVER_TOKEN: "fixture", POSTMARK_FROM_EMAIL: "erp@example.com" } : {},
  });
  return { events, send: exported.emailVendorQaReportAction, sendItem: exported.sendInspectionReportAction, sendOverall: exported.sendOverallInspectionReportAction };
}

const file = (vendorId, status, sku) => ({
  report: { purchaseOrderId: poId, version, vendorId, vendorName: vendorId, poNumber: poId, status,
    stage: status === "QA Pass" ? "Final" : "Preliminary", products: [{ sku }] },
  pdf: fakePdf(sku),
});
const form = ({ recipients, subject, message }, confirmed = true) => {
  const data = new FormData();
  data.set("recipient_email", recipients);
  data.set("subject", subject);
  data.set("message", message);
  if (confirmed) data.set("confirmed", "yes");
  data.set("vendor_id", "wrong-client-vendor");
  data.set("version", "wrong-client-version");
  return data;
};
const review = (entry) => ({
  poId, vendorId: entry.report.vendorId, version, actor: "erp-staff", pdfHash: qaPdfHash(entry.pdf),
  attemptId: "attempt-" + entry.report.vendorId, suggestedRecipient: "old@example.com",
});

test("multi-vendor sends attach only the reviewed vendor's saved PDF for incomplete, failed, and passing reports", async () => {
  const files = Object.fromEntries([
    file("Vendor A", "Inspection incomplete", "SKU-A"),
    file("Vendor B", "Failed · Inspection incomplete", "SKU-B"),
    file("Vendor C", "QA Pass", "SKU-C"),
  ].map((entry) => [entry.report.vendorId, entry]));
  const { send, events } = harness(files);
  for (const entry of Object.values(files)) {
    const recipients = `qa-${entry.report.vendorId.at(-1).toLowerCase()}@example.com,reviewer@example.com`;
    const draft = draftVendorQaEmail(entry.report, "QA-v1-a", recipients);
    const result = await send(review(entry), {}, form({ ...draft, subject: "Reviewed subject" }));
    assert.match(result.notice, /accepted/);
    const [initial, mail, completion] = events.slice(-3);
    assert.equal(initial.report.vendorId, entry.report.vendorId);
    assert.deepEqual(initial.attempt.recipients, recipients.split(","));
    assert.equal(initial.attempt.actor, "erp-staff");
    assert.equal(initial.attempt.manualRecipient, true);
    assert.equal(mail.payload.To, recipients);
    assert.equal(mail.payload.Subject, "Reviewed subject");
    assert.ok(mail.payload.TextBody.includes(`${entry.report.stage} · ${entry.report.status}`));
    assert.equal(mail.payload.Attachments.length, 1);
    assert.deepEqual(Buffer.from(mail.payload.Attachments[0].Content, "base64"), entry.pdf);
    assert.equal(completion.delivery.sentAt, "2026-11-29T13:00:00.000Z");
    assert.equal(completion.delivery.result, "accepted");
  }
});

test("missing assignment, blank or invalid addresses, unchecked review, and invalid PDFs never call the mail provider", async () => {
  const entry = file("Vendor A", "Inspection incomplete", "SKU-A");
  const { send, events } = harness({ "Vendor A": entry, "Vendor B": { ...file("Vendor B", "QA Pass", "SKU-B"), pdf: null } });
  const draft = draftVendorQaEmail(entry.report, "QA-v1-a", "qa@example.com");
  assert.match((await send(review(entry), {}, form({ ...draft, recipients: "" }))).error, /valid recipient/);
  assert.match((await send(review(entry), {}, form({ ...draft, recipients: "invalid" }))).error, /valid recipient/);
  assert.match((await send(review(entry), {}, form(draft, false))).error, /Confirm/);
  assert.match((await send({ ...review(entry), vendorId: "unassigned" }, {}, form(draft))).error, /assigned vendor report/);
  assert.match((await send({ ...review(entry), vendorId: "Vendor B" }, {}, form(draft))).error, /reviewed PDF/);
  assert.match((await send({ ...review(entry), pdfHash: "another version" }, {}, form(draft))).error, /reviewed PDF/);
  assert.equal(qaPdfHash(Buffer.from("not a PDF")), null);
  assert.deepEqual(events, []);
});

test("submissions require a current send grant even when the composer was already opened", async () => {
  const entry = file("Vendor A", "Inspection incomplete", "SKU-A");
  const files = { "Vendor A": entry };
  const data = form(draftVendorQaEmail(entry.report, "QA-v1-a", "qa@example.com"));
  const { send, sendItem, sendOverall, events } = harness(files, { canSend: false });
  assert.match((await send(review(entry), {}, data)).error, /Send Factory QA Reports permission/);
  assert.match(decodeURIComponent(await sendItem(data)), /Send Factory QA Reports permission/);
  assert.match(decodeURIComponent(await sendOverall(data)), /Send Factory QA Reports permission/);
  assert.deepEqual(events, []);

  const changedSession = harness(files, { actor: "different-staff-member" });
  assert.match((await changedSession.send(review(entry), {}, data)).error, /ERP session changed/);
  assert.deepEqual(changedSession.events, []);
});

test("missing contact addresses leave a blank draft, while an active QA contact takes precedence over general email", () => {
  assert.equal(vendorQaRecipientSuggestion([], null).email, "");
  assert.equal(vendorQaRecipientSuggestion([], "office@example.com").email, "office@example.com");
  assert.equal(vendorQaRecipientSuggestion([
    { name: "Sales", title: "Sales", is_primary: true, email: "sales@example.com" },
    { name: "QA", title: "Quality Assurance Lead", is_primary: false, email: "qa@example.com" },
  ], "office@example.com").email, "qa@example.com");
});

test("audit failures and duplicate submissions stop sends and provider rejections or timeouts are auditable", async () => {
  const entry = file("Vendor A", "QA Pass", "SKU-A");
  const files = { "Vendor A": entry };
  const draft = draftVendorQaEmail(entry.report, "QA-v1-a", "qa@example.com");
  for (const options of [{ auditUnavailable: true }, { actor: null }, { configured: false }]) {
    const { send, events } = harness(files, options);
    assert.ok((await send(review(entry), {}, form(draft))).error);
    assert.deepEqual(events, []);
  }
  for (const [options, delivery] of [[{ reject: true }, "rejected"], [{ timeout: true }, "unknown"]]) {
    const { send, events } = harness(files, options);
    assert.ok((await send(review(entry), {}, form(draft))).locked);
    assert.equal(events.at(-1).delivery.result, delivery);
    assert.equal(events.at(-1).delivery.sentAt, null);
    assert.match((await send(review(entry), {}, form(draft))).error, /already submitted/);
    assert.equal(events.filter((event) => event.kind === "provider").length, 1);
  }
});
