import assert from "node:assert/strict";
import test from "node:test";
import { byteRange } from "@/lib/byte-range";

test("a video request without a range reads the whole file", () => {
  assert.equal(byteRange(null, 1000), null);
});

test("an open start range ends at the last byte", () => {
  assert.deepEqual(byteRange("bytes=0-", 1000), { start: 0, end: 999 });
});

test("a range past the end is refused", () => {
  assert.equal(byteRange("bytes=20-10", 1000), "unsatisfiable");
  assert.equal(byteRange("bytes=1000-1000", 1000), "unsatisfiable");
});
