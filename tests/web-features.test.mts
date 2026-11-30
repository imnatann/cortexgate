import test from "node:test";
import assert from "node:assert/strict";
import { pageWindow, paginateItems } from "../lib/pagination.ts";
import { parseConsentCookie, serializeConsentCookie } from "../lib/cookies.ts";

test("paginateItems slices items and clamps out-of-range page numbers", () => {
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);

  const first = paginateItems(rows, 1, 10);
  assert.equal(first.page, 1);
  assert.equal(first.totalPages, 3);
  assert.equal(first.startIndex, 0);
  assert.equal(first.endIndex, 10);
  assert.deepEqual(first.items, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  const last = paginateItems(rows, 99, 10);
  assert.equal(last.page, 3);
  assert.deepEqual(last.items, [21, 22, 23, 24, 25]);

  const under = paginateItems(rows, -2, 10);
  assert.equal(under.page, 1);
});

test("paginateItems handles empty arrays safely", () => {
  const empty = paginateItems([], 3, 15);
  assert.equal(empty.page, 1);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.totalItems, 0);
  assert.deepEqual(empty.items, []);
});

test("pageWindow inserts ellipsis only when pages exceed 7", () => {
  assert.deepEqual(pageWindow(2, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageWindow(6, 12), [1, "ellipsis", 5, 6, 7, "ellipsis", 12]);
  assert.deepEqual(pageWindow(1, 12), [1, 2, "ellipsis", 12]);
});

test("consent cookie serializes and parses cleanly while rejecting garbage", () => {
  const stamp = new Date("2026-11-28T14:00:00.000Z");
  const serialized = serializeConsentCookie(true, stamp);
  assert.deepEqual(parseConsentCookie(serialized), {
    essential: true,
    preferences: true,
    updatedAt: "2026-11-28T14:00:00.000Z",
  });

  const declined = serializeConsentCookie(false, stamp);
  assert.equal(parseConsentCookie(declined)?.preferences, false);

  assert.equal(parseConsentCookie(undefined), null);
  assert.equal(parseConsentCookie("not-valid-json%"), null);
  assert.equal(parseConsentCookie(encodeURIComponent(JSON.stringify({ preferences: "yes" }))), null);
});
