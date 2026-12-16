import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

const keys = ["HC_LOCAL_CREATIVE_FIXTURE", "VERCEL", "RENDER"] as const;
const previous = new Map(keys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of keys) {
    const value = previous.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("local creative fixture", () => {
  it("stays off unless the local flag is set", () => {
    delete process.env.HC_LOCAL_CREATIVE_FIXTURE;
    delete process.env.VERCEL;
    delete process.env.RENDER;
    assert.equal(localCreativeFixtureEnabled(), false);
  });

  it("allows the flag on a machine that is not Vercel or Render", () => {
    process.env.HC_LOCAL_CREATIVE_FIXTURE = "1";
    delete process.env.VERCEL;
    delete process.env.RENDER;
    assert.equal(localCreativeFixtureEnabled(), true);
  });

  it("refuses the flag on a hosted Vercel or Render service", () => {
    process.env.HC_LOCAL_CREATIVE_FIXTURE = "1";
    process.env.VERCEL = "1";
    delete process.env.RENDER;
    assert.equal(localCreativeFixtureEnabled(), false);
    delete process.env.VERCEL;
    process.env.RENDER = "true";
    assert.equal(localCreativeFixtureEnabled(), false);
  });
});
