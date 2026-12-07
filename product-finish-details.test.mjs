import assert from "node:assert/strict";
import test from "node:test";
import { productFinishDetails, summarizeProductFinishes } from "./src/lib/product-finish-details.ts";

test("shows the selected finish's hierarchy and description", () => {
  const finishes = productFinishDetails([{ finish: {
    finish_name: "Warm Brass",
    description: "Warm polished brass",
    finish_surface_process: { name: "Polished", finish_subcategory: {
      name: "Warm Brass - Painted", finish_category: { name: "Brass" },
    } },
  } }]);
  assert.deepEqual(summarizeProductFinishes(finishes), {
    name: "Warm Brass",
    category: "Brass",
    subcategory: "Warm Brass - Painted",
    surfaceProcess: "Polished",
    description: "Warm polished brass",
  });
});

test("keeps legacy unclassified finishes and distinguishes multiple descriptions", () => {
  const finishes = productFinishDetails([
    { finish: { finish_name: "Aged Brass", description: "Soft patina", finish_surface_process: null } },
    { finish: { finish_name: "Dark Bronze", description: "Dark surface", finish_surface_process: null } },
    { finish: null },
  ]);
  assert.deepEqual(summarizeProductFinishes(finishes), {
    name: "Aged Brass, Dark Bronze",
    category: null,
    subcategory: null,
    surfaceProcess: null,
    description: "Aged Brass: Soft patina; Dark Bronze: Dark surface",
  });
});

test("shows a saved category-only finish without a subcategory or process", () => {
  const finishes = productFinishDetails([{ finish: {
    finish_name: "Soft Gold",
    description: null,
    finish_category: { name: "Gold" },
    finish_surface_process: null,
  } }]);
  assert.deepEqual(summarizeProductFinishes(finishes), {
    name: "Soft Gold",
    category: "Gold",
    subcategory: null,
    surfaceProcess: null,
    description: null,
  });
});
