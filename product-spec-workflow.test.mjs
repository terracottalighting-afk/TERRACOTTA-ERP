import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PRODUCT_SPEC_SECTIONS, productSpecStep } from "./src/lib/product-spec-workflow.ts";

const typescriptImports = registerHooks({
  resolve(specifier, context, nextResolve) {
    const fromStatusModule = context.parentURL?.endsWith("/src/lib/product-spec-status.ts");
    return nextResolve(fromStatusModule && specifier.startsWith("./") && !specifier.endsWith(".ts") ? `${specifier}.ts` : specifier, context);
  },
});
const { productSpecStatuses } = await import("./src/lib/product-spec-status.ts");
typescriptImports.deregister();

function emptySpecs() {
  return {
    fields: { dimensions: {}, electrical: {}, hanging: {}, led: {}, safety: {}, packing: {} },
    body: { width: null, depth: null, height: null, unit: "in" },
    hanging: { minHeight: null, maxHeight: null, hasOtherDetails: false },
    otherValues: [],
  };
}

test("blank Specs are Not started even when the form supplies display defaults", () => {
  assert.deepEqual(new Set(Object.values(productSpecStatuses(emptySpecs()))), new Set(["Not started"]));
});

test("required Specs distinguish partial values from valid saved answers", () => {
  const specs = emptySpecs();
  specs.body.width = 10;
  specs.fields.electrical = { bulb_category: "LED" };
  specs.fields.led = { integrated_led: "Yes" };
  specs.fields.safety = { dry_rated: "No" };
  const partial = productSpecStatuses(specs);
  for (const key of ["dimensions", "electrical", "led", "safety"]) assert.equal(partial[key], "In progress");

  specs.body = { ...specs.body, depth: 11, height: 12 };
  specs.fields.electrical.bulbs_included = "False";
  specs.fields.led.dimmable = "No";
  specs.fields.safety.damp_rated = "Yes";
  const complete = productSpecStatuses(specs);
  for (const key of ["dimensions", "electrical", "led", "safety"]) assert.equal(complete[key], "Complete");
  specs.fields.electrical.bulb_base = "invalid";
  assert.equal(productSpecStatuses(specs).electrical, "In progress");
  specs.fields.led = { integrated_led: "No" };
  assert.equal(productSpecStatuses(specs).led, "Complete");
});

test("optional Specs are complete when a saved entry has no outstanding requirements", () => {
  const specs = emptySpecs();
  specs.hanging.mountingType = "Chain Hung";
  specs.hanging.chainLength = "invalid";
  assert.equal(productSpecStatuses(specs).hanging, "In progress");
  specs.hanging.chainLength = "12 in";
  specs.fields.packing.foam_density = "High";
  specs.otherValues = ["Supplier reference"];
  const complete = productSpecStatuses(specs);
  for (const key of ["hanging", "packing", "other"]) assert.equal(complete[key], "Complete");
});

test("guided Specs advances through every section before moving to Packing / Boxes", () => {
  const visited = [];
  let step = productSpecStep("dimensions");
  assert.equal(step.previous, undefined);

  while (step.next) {
    const next = productSpecStep(step.next.key);
    assert.equal(next.previous?.key, step.current.key);
    visited.push(step.current.key);
    step = next;
  }

  visited.push(step.current.key);
  assert.deepEqual(visited, ["dimensions", "electrical", "hanging", "led", "safety", "packing", "other"]);
  assert.equal(visited.length, PRODUCT_SPEC_SECTIONS.length);
  assert.equal(productSpecStep("unknown").next?.key, "electrical");
});
