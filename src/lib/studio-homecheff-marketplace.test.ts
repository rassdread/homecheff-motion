import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyMarketplaceRights, marketplacePromptHint, mayUseMarketplaceItem } from "./studio-homecheff-marketplace";

describe("HomeCheff marketplace rights", () => {
  it("does not treat public visibility or admin access as reuse permission", () => {
    assert.equal(classifyMarketplaceRights({ owner: false, publicVisible: true, recordedPromoPermission: false }), "public_visible");
    assert.equal(mayUseMarketplaceItem("public_visible"), false);
    assert.equal(mayUseMarketplaceItem("no_confirmed_reuse"), false);
    assert.equal(mayUseMarketplaceItem("own_material"), true);
    const hint = marketplacePromptHint([
      {
        id: "1",
        kind: "product",
        title: "Oliebollen",
        description: "Vers",
        media: [],
        rights: "own_material",
        maySendToExternalAi: true,
        sellerDisplayName: null,
      },
    ], "Maak een kerstvideo van mijn oliebollen.");
    assert.match(hint ?? "", /Oliebollen/);
  });
});
