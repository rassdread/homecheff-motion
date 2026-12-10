import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clipMotionUserIntent } from "@/server/studio/studio-production-batch-render";

describe("motion user intent clip", () => {
  it("keeps a long storyboard brief inside the motion create limit", () => {
    const brief = "Rotterdam ".repeat(80);
    const clipped = clipMotionUserIntent(brief);
    assert.ok(clipped);
    assert.equal(clipped!.length, 500);
    assert.equal(clipped, brief.trim().slice(0, 500));
  });
});
