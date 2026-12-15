import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  classifyCustomerMedia,
  mediaUseDestinations,
  planMediaAnalysis,
  readImageSize,
  shotsFromCutTimes,
} from "@/lib/studio-2-media";
import { ownedMediaPath, resolveStoredMediaFile } from "@/server/studio/studio-2-media-store";

describe("studio 2 media intake", () => {
  it("reads the local scene fixture and refuses a broken or unsupported file", () => {
    const png = readFileSync("public/fixtures/phase4f2b4-scene.png");
    const accepted = classifyCustomerMedia({ fileName: "scene.png", bytes: png });
    assert.equal(accepted.ok, true);
    if (accepted.ok) assert.equal(accepted.media.kind, "image");
    assert.deepEqual(readImageSize(png), { width: 320, height: 180 });

    const broken = classifyCustomerMedia({ fileName: "foto.png", bytes: Buffer.from("not-a-png") });
    assert.equal(broken.ok, false);
    const heic = classifyCustomerMedia({ fileName: "foto.heic", bytes: Buffer.from("000000") });
    assert.equal(heic.ok, false);
    if (!heic.ok) assert.equal(heic.code, "UNSUPPORTED_TYPE");
  });

  it("covers the whole duration with technical cuts and does not price analysis", () => {
    const shots = shotsFromCutTimes(5, [1.2, 3]);
    assert.equal(shots.coverage, "full_span");
    assert.equal(shots.shots[0]?.start, 0);
    assert.equal(shots.shots.at(-1)?.end, 5);
    const plan = planMediaAnalysis("abc");
    assert.equal(plan.technicalHc, 0);
    assert.equal(plan.semanticHc, null);
    assert.equal(plan.reuseKey, "abc:technical:v1");
    assert.equal(planMediaAnalysis("abc").reuseKey, plan.reuseKey);
  });

  it("keeps one customer's file out of another customer's folder", () => {
    const name = `${"a".repeat(64)}.png`;
    const own = ownedMediaPath("owner1", name);
    assert.ok(own?.endsWith(`/owner1/${name}`));
    assert.equal(ownedMediaPath("../owner2", name), null);
    assert.equal(ownedMediaPath("owner1", `../${name}`), null);
    assert.equal(resolveStoredMediaFile(`local-media/owner2/${name}`, "owner1"), null);
    assert.equal(resolveStoredMediaFile(`local-media/owner1/${name}`, "owner1"), own);
  });

  it("keeps clothing, a place, a product and a second person apart", () => {
    const roles = mediaUseDestinations("image").map((row) => row.role);
    assert.ok(roles.includes("CLOTHING_REFERENCE"));
    assert.ok(roles.includes("ENVIRONMENT_REFERENCE"));
    assert.ok(roles.includes("PRODUCT_REFERENCE"));
    assert.ok(roles.includes("SECONDARY_CHARACTER"));
    assert.equal(mediaUseDestinations("video").some((row) => row.role === "PRIMARY_CHARACTER"), false);
  });
});
