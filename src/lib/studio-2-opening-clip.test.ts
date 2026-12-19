import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import { buildViduImageToVideoRequestBody } from "./vidu-image-to-video-request";
import { openingClipPreparation, OPENING_CLIP_LABEL } from "./studio-2-opening-motion";
import { q3Turbo1080Quote } from "./studio-2-vidu-quote";
import { confirmOpeningClip } from "../server/studio/opening-clip";

test("the production img2video body is Q3 Turbo 1080p and has no aspect field", () => {
  const body = buildViduImageToVideoRequestBody({ imageUrl: "data:image/jpeg;base64,abc", prompt: "hold", duration: 6 });
  assert.equal(body.model, "viduq3-turbo");
  assert.equal(body.resolution, "1080p");
  assert.equal(body.duration, 6);
  assert.equal(body.audio, false);
  assert.equal(body.is_rec, false);
  assert.equal(body.off_peak, false);
  assert.equal(body.images.length, 1);
  assert.equal("aspect_ratio" in body, false);
  const quote = q3Turbo1080Quote(6);
  assert.equal(quote.credits, 78);
  assert.equal(quote.usd, 0.39);
  const dry = openingClipPreparation();
  assert.equal(dry.sent, false);
  assert.equal(dry.settingsMatch, true);
  assert.equal(dry.request.model, body.model);
  assert.equal(dry.request.resolution, body.resolution);
  assert.equal(dry.credits, 78);
  assert.equal(dry.usd, 0.39);
});

test("the opening clip stays unsent until the paved opening exists", async () => {
  let called = 0;
  const held = await confirmOpeningClip({
    confirmedLabel: OPENING_CLIP_LABEL,
    projectId: "local-episode-onder-de-lampen",
    ownerEmail: "steve@homecheff.eu",
    ownerId: "local-owner",
    localFixture: true,
    localDatabase: true,
    localHost: true,
    selectionApproved: true,
    sourceFile: path.join(os.tmpdir(), "missing-terrace-result.png"),
    fetchImpl: (async () => {
      called += 1;
      return Response.json({});
    }) as typeof fetch,
  });
  assert.equal(held.body.sent, false);
  assert.equal(held.body.code, "TERRACE_REQUIRED");
  assert.equal(called, 0);
});

test("the opening clip sends the prepared body once", async () => {
  let created = 0;
  const dir = await mkdtemp(path.join(os.tmpdir(), "clip-"));
  const source = path.join(dir, "result.png");
  const video = path.join(dir, "fixture.mp4");
  await sharp({ create: { width: 18, height: 32, channels: 3, background: { r: 20, g: 90, b: 30 } } }).png().toFile(source);
  const encoded = spawnSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "color=c=0x143028:s=1080x1920:d=6", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", video], { encoding: "utf8" });
  assert.equal(encoded.status, 0);
  const bytes = await sharp(source).jpeg({ quality: 90 }).toBuffer();
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const href = String(url);
    if (href.endsWith("/ent/v2/img2video")) {
      created += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string; resolution?: string; duration?: number; audio?: boolean };
      assert.equal(body.model, "viduq3-turbo");
      assert.equal(body.resolution, "1080p");
      assert.equal(body.duration, 6);
      assert.equal(body.audio, false);
      return Response.json({ task_id: "task-1", credits: 78 });
    }
    if (href.includes("/creations")) return Response.json({ state: "success", creations: [{ url: "https://example.test/opening.mp4" }] });
    return new Response(await (await import("node:fs/promises")).readFile(video));
  }) as typeof fetch;
  const owner = {
    confirmedLabel: OPENING_CLIP_LABEL,
    projectId: "local-episode-onder-de-lampen",
    ownerEmail: "steve@homecheff.eu",
    ownerId: "local-owner",
    localFixture: true,
    localDatabase: true,
    localHost: true,
    selectionApproved: true,
    root: dir,
    sourceFile: source,
    fetchImpl,
  };
  try {
    const first = await confirmOpeningClip(owner);
    const second = await confirmOpeningClip(owner);
    assert.equal(first.body.ok, true);
    assert.equal(second.body.duplicate, true);
    assert.equal(created, 1);
    assert.ok(bytes.byteLength > 100);
    await writeFile(path.join(dir, "checked.txt"), "ok");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
