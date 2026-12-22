import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { authenticatedStudioEntry, signedInLegacyCustomerEntry, signedInReturnPath, studioPageNeedsSession } from "@/lib/studio-2-access";
import { isStudioWorkspacePath } from "@/lib/studio-2-paths";

describe("authenticated Studio 2 entry", () => {
  it("sends the signed-in home and studio root into Studio 2", () => {
    assert.equal(authenticatedStudioEntry("/", new URLSearchParams()), "/studio/app");
    assert.equal(authenticatedStudioEntry("/studio", new URLSearchParams()), "/studio/app");
  });

  it("keeps an existing studio deep link on its own page", () => {
    const search = new URLSearchParams("storyboardId=board-1");
    assert.equal(authenticatedStudioEntry("/studio", search), null);
  });

  it("puts existing customer tools in Studio 2 and keeps public pages public", () => {
    assert.equal(isStudioWorkspacePath("/animate/instant"), true);
    assert.equal(isStudioWorkspacePath("/projects"), true);
    assert.equal(isStudioWorkspacePath("/mijn-verbruik"), true);
    assert.equal(isStudioWorkspacePath("/studio/from/homecheff/dish/1"), true);
    assert.equal(isStudioWorkspacePath("/studio", "?storyboardId=board-1"), true);
    assert.equal(isStudioWorkspacePath("/motion/examples"), false);
    assert.equal(isStudioWorkspacePath("/studio/examples"), false);
    assert.equal(isStudioWorkspacePath("/library"), false);
    assert.equal(isStudioWorkspacePath("/pricing"), false);
    assert.equal(studioPageNeedsSession("/animate/instant"), false);
    assert.equal(studioPageNeedsSession("/animate/instant/progress"), true);
    assert.equal(studioPageNeedsSession("/motion"), true);
    assert.equal(studioPageNeedsSession("/motion/examples"), false);
    assert.equal(studioPageNeedsSession("/studio/photo-video"), false);
    assert.equal(studioPageNeedsSession("/studio", "?storyboardId=board-1"), true);
    assert.equal(studioPageNeedsSession("/studio"), false);
    assert.equal(signedInLegacyCustomerEntry("/library", new URLSearchParams()), "/studio/app/library");
    assert.equal(signedInLegacyCustomerEntry("/usage", new URLSearchParams()), "/mijn-verbruik");
    assert.equal(signedInLegacyCustomerEntry("/affiliate", new URLSearchParams()), "/studio/app/account/affiliate");
    assert.equal(signedInLegacyCustomerEntry("/editor", new URLSearchParams()), "/editor/start");
    assert.equal(signedInLegacyCustomerEntry("/editor", new URLSearchParams("session=keep")), null);
    assert.equal(isStudioWorkspacePath("/editor", "?session=keep"), true);
    assert.equal(isStudioWorkspacePath("/editor/examples"), false);
    assert.equal(signedInLegacyCustomerEntry("/publish", new URLSearchParams("project=p1")), null);
    assert.equal(isStudioWorkspacePath("/publish", "?project=p1"), true);
  });

  it("opens Studio 2 from a marketplace return path", () => {
    assert.equal(signedInReturnPath("/"), "/studio/app");
    assert.equal(signedInReturnPath("/studio"), "/studio/app");
    assert.equal(signedInReturnPath("/studio?storyboardId=board-1"), "/studio?storyboardId=board-1");
    assert.equal(signedInReturnPath("/videos/project"), "/videos/project");
  });

  it("leaves public and historical routes unchanged", () => {
    assert.equal(authenticatedStudioEntry("/pricing", new URLSearchParams()), null);
    assert.equal(authenticatedStudioEntry("/videos/project", new URLSearchParams()), null);
    assert.equal(authenticatedStudioEntry("/privacy", new URLSearchParams()), null);
  });
});
