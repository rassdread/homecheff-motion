import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { describe, it } from "node:test";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/server/auth/session";
import {
  confirmCreativeCustomerProduction,
  quoteCreativeCustomerProduction,
} from "@/server/studio/creative-customer-production";
import { localGrowthSnapshot, resetLocalGrowthLedger, setLocalGrowthBalance } from "@/lib/local-creative-growth-ledger";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
const CENTRAL = "local-phase4d1-customer";

async function userId(): Promise<string> {
  const email = "phase4d1-customer@localhost.test";
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing.id;
  const created = await prisma.user.create({
    data: { email, role: "user", isActive: true, centralUserId: CENTRAL, passwordHash: hashPassword("local-only") },
  });
  return created.id;
}

describe("phase 4d1 customer production", () => {
  it("persists a confirmed production through the worker and keeps a selective version", async () => {
    assert.equal(process.env.HC_LOCAL_CREATIVE_FIXTURE, "1");
    assert.match(process.env.DATABASE_URL ?? "", /127\.0\.0\.1:5432\/homecheff_phase4d1/);
    await resetLocalGrowthLedger();
    await setLocalGrowthBalance(CENTRAL, 500);
    const ownerId = await userId();
    await prisma.studioGenerationJob.deleteMany({ where: { ownerId } });
    await prisma.animationProject.deleteMany({ where: { ownerId, userPrompt: { startsWith: "creative-preset:" } } });
    const quote = quoteCreativeCustomerProduction({
      presetId: "red_carpet_moment",
      hasPortrait: true,
      name: "Sergio",
      reuseSounds: true,
    });
    assert.equal(quote.totalHc, STUDIO_NL_HC_ACTION_TARGETS.image_generation + STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo + STUDIO_NL_HC_ACTION_TARGETS.voice_generation);

    const first = await confirmCreativeCustomerProduction({
      userId: ownerId,
      centralUserId: CENTRAL,
      presetId: "red_carpet_moment",
      name: "Sergio",
      imageBytes: PNG,
      reuseSounds: true,
      idempotencyKey: "phase4d1-main",
    });
    assert.equal(first.status, "completed");
    assert.equal(first.state.imageBytesAttached, true);
    assert.equal(first.state.orchestratorInvoked, true);
    assert.equal(first.state.lipsyncSent, false);
    assert.match(first.state.motionImageUrl ?? "", /prepared\.png$/);
    assert.equal(first.state.voiceText?.includes("Sergio"), true);
    const version = await prisma.projectRenderVersion.findFirst({ where: { projectId: first.projectId } });
    assert.equal(version?.status, "completed");
    const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", first.state.versions[0]!.path], { encoding: "utf8" });
    assert.ok(Number(probe.stdout) > 1 && Number(probe.stdout) < 30);

    const again = await confirmCreativeCustomerProduction({
      userId: ownerId,
      centralUserId: CENTRAL,
      presetId: "red_carpet_moment",
      name: "Sergio",
      imageBytes: PNG,
      idempotencyKey: "phase4d1-main",
    });
    assert.equal(again.projectId, first.projectId);
    const jobs = await prisma.studioGenerationJob.count({ where: { ownerId, idempotencyKey: "phase4d1-main" } });
    assert.equal(jobs, 1);

    const named = await confirmCreativeCustomerProduction({
      userId: ownerId,
      centralUserId: CENTRAL,
      presetId: "red_carpet_moment",
      name: "Sergio",
      change: "name",
      sourceProjectId: first.projectId,
      idempotencyKey: "phase4d1-name",
    });
    assert.equal(named.state.steps.image, undefined);
    assert.equal(named.state.steps.motion, undefined);
    assert.equal(named.state.quoteHc, STUDIO_NL_HC_ACTION_TARGETS.voice_generation);
    assert.notEqual(named.state.motionPath, null);
    const versions = await prisma.projectRenderVersion.count({ where: { projectId: named.projectId, status: "completed" } });
    assert.equal(versions, 1);
    const originalStill = await prisma.projectRenderVersion.findFirst({ where: { projectId: first.projectId, status: "completed" } });
    assert.ok(originalStill);

    const free = quoteCreativeCustomerProduction({ presetId: "red_carpet_moment", hasPortrait: true, change: "volume" });
    assert.equal(free.totalHc, 0);
    const low = quoteCreativeCustomerProduction({ presetId: "red_carpet_moment", hasPortrait: true });
    assert.equal(low.totalHc, STUDIO_NL_HC_ACTION_TARGETS.image_generation + STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo);
    const sounds = quoteCreativeCustomerProduction({
      presetId: "red_carpet_moment",
      hasPortrait: true,
      name: "Sergio",
      generateSounds: true,
      includeMusic: true,
    });
    assert.equal(
      sounds.totalHc,
      low.totalHc + STUDIO_NL_HC_ACTION_TARGETS.voice_generation + STUDIO_NL_HC_ACTION_TARGETS.sfx_generation * 2 + STUDIO_NL_HC_ACTION_TARGETS.music_generation
    );

    await setLocalGrowthBalance(CENTRAL, 10);
    await assert.rejects(
      () => confirmCreativeCustomerProduction({
        userId: ownerId,
        centralUserId: CENTRAL,
        presetId: "red_carpet_moment",
        name: "Sergio",
        imageBytes: PNG,
        idempotencyKey: "phase4d1-poor",
      }),
      /INSUFFICIENT_HC/
    );

    await setLocalGrowthBalance(CENTRAL, 500);
    const before = (await localGrowthSnapshot()).releasedHc;
    await assert.rejects(
      () => confirmCreativeCustomerProduction({
        userId: ownerId,
        centralUserId: CENTRAL,
        presetId: "red_carpet_moment",
        name: "Sergio",
        imageBytes: PNG,
        idempotencyKey: "phase4d1-voice-fail",
        failAt: "voice",
      }),
      /VOICE_FAILED/
    );
    assert.ok((await localGrowthSnapshot()).releasedHc > before);

    const paused = await confirmCreativeCustomerProduction({
      userId: ownerId,
      centralUserId: CENTRAL,
      presetId: "red_carpet_moment",
      name: "Sergio",
      imageBytes: PNG,
      reuseSounds: true,
      idempotencyKey: "phase4d1-pause",
      pauseAfter: "image",
    });
    assert.equal(paused.state.steps.image?.status, "succeeded");
    assert.equal(paused.state.steps.motion, undefined);
    const child = spawn("npx", ["tsx", "src/server/studio/creative-resume-cli.ts", paused.projectId, ownerId, CENTRAL], {
      cwd: process.cwd(),
      env: process.env,
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += String(chunk);
    });
    const [code] = (await once(child, "exit")) as [number];
    assert.equal(code, 0, output);
    const resumed = JSON.parse(output.trim()) as { imageRepeated: boolean; status: string; motionImageUrl: string };
    assert.equal(resumed.imageRepeated, false);
    assert.equal(resumed.status, "completed");
    assert.match(resumed.motionImageUrl, /prepared\.png$/);
  });
});
