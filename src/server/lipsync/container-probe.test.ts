import assert from "node:assert/strict";
import test from "node:test";
import { mp3DurationSeconds, mp4VideoGeometry, punchlineContainersMatch } from "./container-probe";

test("an empty file is not the punchline source", () => {
  assert.equal(mp4VideoGeometry(Buffer.alloc(0)), null);
  assert.equal(mp3DurationSeconds(Buffer.alloc(0)), null);
  assert.equal(punchlineContainersMatch(Buffer.alloc(16), Buffer.alloc(16)), false);
});
