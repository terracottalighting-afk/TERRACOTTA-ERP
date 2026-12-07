import assert from "node:assert/strict";
import test from "node:test";
import { listPageRange, normalizeRowsPerPage } from "./src/lib/list-pagination.ts";

test("agency lists return stable first, middle, and last windows for the same filtered total", () => {
  assert.deepEqual(listPageRange(26), { page: 1, start: 0, end: 10, total: 26, totalPages: 3 });
  assert.deepEqual(listPageRange(26, "2"), { page: 2, start: 10, end: 20, total: 26, totalPages: 3 });
  assert.deepEqual(listPageRange(26, "3"), { page: 3, start: 20, end: 26, total: 26, totalPages: 3 });
  assert.deepEqual(listPageRange(26, "999"), listPageRange(26, "3"));
});

test("agency lists normalize empty and single-page results and accept only supported page sizes", () => {
  assert.deepEqual(listPageRange(0, "2"), { page: 1, start: 0, end: 0, total: 0, totalPages: 1 });
  assert.deepEqual(listPageRange(9, "2"), { page: 1, start: 0, end: 9, total: 9, totalPages: 1 });
  assert.deepEqual([undefined, "25", "50", "100", "NaN"].map(normalizeRowsPerPage), [10, 25, 50, 10, 10]);
  assert.equal(listPageRange(26, undefined, 25).end, 25);
  assert.equal(listPageRange(26, undefined, 50).end, 26);
});
