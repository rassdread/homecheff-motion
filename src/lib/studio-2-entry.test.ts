import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { authenticatedStudioEntry } from "@/lib/studio-2-access";

describe("authenticated Studio 2 entry", () => {
  it("sends the signed-in home and studio root into Studio 2", () => {
    assert.equal(authenticatedStudioEntry("/", new URLSearchParams()), "/studio/app");
    assert.equal(authenticatedStudioEntry("/studio", new URLSearchParams()), "/studio/app");
  });

  it("keeps an existing studio deep link on its own page", () => {
    const search = new URLSearchParams("storyboardId=board-1");
    assert.equal(authenticatedStudioEntry("/studio", search), null);
  });

  it("leaves public and historical routes unchanged", () => {
    assert.equal(authenticatedStudioEntry("/pricing", new URLSearchParams()), null);
    assert.equal(authenticatedStudioEntry("/videos/project", new URLSearchParams()), null);
    assert.equal(authenticatedStudioEntry("/privacy", new URLSearchParams()), null);
  });
});
