import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const router = readFileSync(new URL("src/app/erp-router.tsx", import.meta.url), "utf8");

test("invoice confirmation uses the financial dashboard workspace header", () => {
  assert.match(
    router,
    /activeModule === "invoice-confirm"[\s\S]*?eyebrow: "ERP Dashboard",[\s\S]*?title: "Financial Dashboard"/,
  );
});
