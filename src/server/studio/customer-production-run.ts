/**
 * Local customer production through the existing generation jobs and the fake provider adapter.
 * External provider answers are simulated. Wallets and live providers are not called.
 */

import { spawn } from "node:child_process";
import { link, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { prisma } from "@/lib/prisma";
import { buildCustomerProposal, type ProposalReference } from "@/lib/studio-2-customer-proposal";
import { planCustomerRun, planPartialAgainst, sameQuote, type CustomerRunPlan, type PlannedShot } from "@/lib/studio-2-customer-production";
import type { EpisodePreparation } from "@/lib/studio-2-episode-plan";
import { createFakeProviderAdapter } from "@/server/studio-generation/fake-provider-adapter";
import { createGenerationJob, runSynchronousGenerationJob } from "@/server/studio-generation/generation-orchestrator";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { matchOwnedEpisodeLibrary } from "@/server/studio/customer-library-match";

const flights = new Map<string, Promise<SimulationDelivery>>();

export type SimulationDelivery = {
  reused: boolean;
  projectId: string;
  versionNumber: number;
  videoUrl: string;
  downloadUrl: string;
  simulation: true;
  providerCalls: 0;
  hcReserved: 0;
  hcConsumed: 0;
  payloads: number;
  executedRuleIds: string[];
  quoteHash: string;
};

const STILLS: Record<string, string> = {
  "cheff-portrait": "sergio-references/HomeCheff-The-Journey-CHEFF-source.jpg",
  "rasta-portrait": "ref-rasta.png",
  "sergio-portrait": "sergio-references/sergio-face-master.png",
  "garden-plate": "phase4f9/cheff-garden-plate-v3.png",
  "end-card": "phase4f9/film/4f14/parts/endcard.png",
};

function mediaRoot(): string {
  return process.env.HC_ACCEPTANCE_MEDIA_DIR || "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";
}

function stillPath(source: string): string {
  const relative = STILLS[source];
  if (!relative) throw new Error("SOURCE_STILL_MISSING");
  return path.join(mediaRoot(), relative);
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("FFMPEG_TIMEOUT"));
    }, 120_000);
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-4_000);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr || "FFMPEG_FAILED"));
    });
  });
}

async function fontFile(): Promise<string> {
  const { access } = await import("node:fs/promises");
  const candidates = ["/System/Library/Fonts/Supplemental/Arial.ttf", "/Library/Fonts/Arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"];
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* try the next font */
    }
  }
  throw new Error("FONT_MISSING");
}

function escapeDrawtext(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "'\\''").replace(/%/g, "\\%");
}

async function montage(input: { shots: PlannedShot[]; musicVolume: number; output: string; label: string }): Promise<void> {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) throw new Error("FFMPEG_MISSING");
  const font = escapeDrawtext(await fontFile());
  const args = ["-y"];
  input.shots.forEach((shot) => {
    args.push("-loop", "1", "-t", String(shot.seconds), "-i", stillPath(shot.sources[0] ?? ""));
  });
  const music = path.join(mediaRoot(), "phase4f9/film/4f13/reggae-instrumental.mp3");
  args.push("-stream_loop", "-1", "-i", music);
  const scales = input.shots.map((shot, index) => `[${index}:v]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=24,trim=duration=${shot.seconds},setpts=PTS-STARTPTS[v${index}]`);
  const concat = `${input.shots.map((_, index) => `[v${index}]`).join("")}concat=n=${input.shots.length}:v=1:a=0[base]`;
  let cursor = 0;
  const texts: string[] = [`[base]drawtext=fontfile='${font}':text='${escapeDrawtext(input.label)}':x=24:y=24:fontsize=28:fontcolor=white[t0]`];
  input.shots.forEach((shot, index) => {
    const start = cursor;
    cursor += shot.seconds;
    const line = shot.speech ? escapeDrawtext(shot.speech) : "";
    const previous = `t${index}`;
    const next = index === input.shots.length - 1 ? "vout" : `t${index + 1}`;
    texts.push(line
      ? `[${previous}]drawtext=fontfile='${font}':text='${line}':x=(w-text_w)/2:y=h*0.82:fontsize=28:fontcolor=white:enable='between(t,${start},${cursor})'[${next}]`
      : `[${previous}]format=yuv420p[${next}]`);
  });
  const audioIndex = input.shots.length;
  const filter = [...scales, concat, ...texts, `[${audioIndex}:a]volume=${input.musicVolume},atrim=0:${cursor},asetpts=PTS-STARTPTS[a]`].join(";");
  args.push("-filter_complex", filter, "-map", "[vout]", "-map", "[a]", "-t", String(cursor), "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p", "-c:a", "aac", "-threads", "2", input.output);
  await run(bins.ffmpegPath, args);
}

async function zeroJobCost(jobId: string): Promise<void> {
  await prisma.studioGenerationJob.update({
    where: { id: jobId },
    data: { creditCost: 0, creditsReserved: 0, creditsCharged: 0, chargeFinalized: false },
  });
}

async function dispatchSimulated(input: { userId: string; quoteHash: string; plan: CustomerRunPlan }): Promise<string[]> {
  const adapter = createFakeProviderAdapter("success");
  const ids: string[] = [];
  for (const payload of input.plan.payloads) {
    const created = await createGenerationJob({
      ownerId: input.userId,
      idempotencyKey: `customer-sim:${input.quoteHash}:${payload.shotId}:${payload.action}`,
      capability: payload.action === "speech" ? "VOICE_TTS" : "VIDEO_GENERATE",
      providerAdapter: adapter,
      inputSnapshot: {
        provider: payload.provider,
        endpoint: payload.endpoint,
        model: payload.model,
        resolution: payload.resolution,
        audio: payload.audio,
        faces: payload.faces,
        simulated: true,
        sent: false,
      },
    });
    await zeroJobCost(created.job.id);
    if (created.kind !== "replay") {
      const ran = await runSynchronousGenerationJob({
        job: created.job,
        executeBilled: async () => {
          const started = await adapter.start({
            generationJobId: created.job.id,
            idempotencyKey: created.job.idempotencyKey,
            payload: { endpoint: payload.endpoint, model: payload.model, simulated: true },
          });
          return { ok: true as const, result: started, creditsCharged: 0, outputAssetId: started.syncResult?.outputAssetId ?? null };
        },
      });
      if (!ran.ok) throw new Error(ran.errorCode);
    }
    await zeroJobCost(created.job.id);
    ids.push(created.job.id);
  }
  return ids;
}

async function walletBalance(userId: string): Promise<number> {
  const wallet = await prisma.studioWallet.findUnique({ where: { userId }, select: { balance: true } });
  return wallet?.balance ?? 0;
}

async function existingDelivery(userId: string, quoteHash: string): Promise<SimulationDelivery | null> {
  const projects = await prisma.animationProject.findMany({
    where: { ownerId: userId, userPrompt: { startsWith: "creative-preset:customer-simulation" } },
    include: { renderVersions: true },
  });
  for (const project of projects) {
    const version = project.renderVersions.find((row) => {
      const snapshot = row.settingsSnapshot as { quoteHash?: string } | null;
      return row.status === "completed" && snapshot?.quoteHash === quoteHash;
    });
    if (!version?.finalVideoUrl) continue;
    const snapshot = version.settingsSnapshot as { executedRuleIds?: string[] };
    return {
      reused: true,
      projectId: project.id,
      versionNumber: version.renderVersionNumber,
      videoUrl: version.finalVideoUrl,
      downloadUrl: `${version.finalVideoUrl}&download=1`,
      simulation: true,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
      payloads: 0,
      executedRuleIds: snapshot.executedRuleIds ?? [],
      quoteHash,
    };
  }
  return null;
}

async function publish(input: {
  userId: string;
  plan: CustomerRunPlan;
  title: string;
  output: string;
  musicPath: string;
  jobIds: string[];
  sourceProjectId?: string;
  episode: unknown;
}): Promise<SimulationDelivery> {
  const before = await walletBalance(input.userId);
  const executedRuleIds = input.plan.willApply;
  const marked = `creative-preset:customer-simulation:${input.plan.quoteHash}`;
  const project = input.sourceProjectId
    ? await prisma.animationProject.findFirst({ where: { id: input.sourceProjectId, ownerId: input.userId }, include: { renderVersions: true } })
    : await prisma.animationProject.findFirst({ where: { ownerId: input.userId, userPrompt: marked }, include: { renderVersions: true } })
      ?? await prisma.animationProject.create({
        data: {
          ownerId: input.userId,
          title: input.title,
          status: "completed",
          userPrompt: marked,
          aspectRatio: "9:16",
          viduModel: "viduq3-turbo",
          viduResolution: "1080p",
          estimatedCredits: 0,
          studioHandoffJson: {},
        },
        include: { renderVersions: true },
      });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const image = await prisma.animationImage.create({
    data: { projectId: project.id, order: project.renderVersions.length + 1, fileName: "garden-plate.png", mimeType: "image/png", storageKey: stillPath("garden-plate") },
  });
  const number = project.renderVersions.reduce((max, row) => Math.max(max, row.renderVersionNumber), 0) + 1;
  const videoUrl = `/api/studio/creative-production/media?projectId=${project.id}&version=${number}`;
  const handoff = (project.studioHandoffJson ?? {}) as { creativeProduction?: Record<string, unknown> };
  const versions = Array.isArray(handoff.creativeProduction?.versions) ? [...(handoff.creativeProduction?.versions as Array<Record<string, unknown>>)] : [];
  versions.push({ number, path: input.output, cleanPath: input.output, versionId: "" });
  const snapshot: Prisma.InputJsonObject = {
    quoteHash: input.plan.quoteHash,
    simulation: true,
    executedRuleIds,
    jobIds: input.jobIds,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    musicVolume: input.plan.musicVolume,
    spokenRendered: false,
    partial: input.plan.partial as Prisma.InputJsonValue,
    kept: input.plan.partial?.keep ?? [],
  };
  await prisma.projectRenderVersion.updateMany({ where: { projectId: project.id, isDefault: true }, data: { isDefault: false } });
  const version = await prisma.projectRenderVersion.create({
    data: {
      projectId: project.id,
      renderVersionNumber: number,
      kind: input.plan.kind === "partial" ? "partial_simulation" : "customer_simulation",
      status: "completed",
      sourceImageSetId: image.id,
      isDefault: true,
      finalVideoUrl: videoUrl,
      cleanVideoUrl: videoUrl,
      promptSnapshot: { simulation: true, testMedia: true },
      storyboardSnapshot: { shots: input.plan.shots } as Prisma.InputJsonObject,
      settingsSnapshot: snapshot,
      versionNote: input.plan.kind === "partial" ? "Simulatie, alleen de gevraagde zin en de muziek" : "Simulatie, geen nieuwe providerbeelden",
      completedAt: new Date(),
    },
  });
  versions[versions.length - 1] = { number, path: input.output, cleanPath: input.output, versionId: version.id };
  await prisma.animationProject.update({
    where: { id: project.id },
    data: {
      status: "completed",
      estimatedCredits: 0,
      studioHandoffJson: {
        ...handoff,
        creativeProduction: {
          ...handoff.creativeProduction,
          simulation: true,
          episode: input.episode as Prisma.InputJsonValue,
          versions,
          timeline: input.plan.shots.map((shot, index) => ({ start: input.plan.shots.slice(0, index).reduce((sum, item) => sum + item.seconds, 0), length: shot.seconds, caption: shot.speech ?? shot.id })),
          customerLayers: {
            separateAudio: true,
            picturePath: input.output,
            musicPath: input.musicPath,
            musicVolume: input.plan.musicVolume,
            spokenRendered: false,
            simulation: true,
            bakedText: false,
          },
        },
      } as Prisma.InputJsonObject,
    },
  });
  const after = await walletBalance(input.userId);
  if (after !== before) throw new Error("WALLET_CHANGED");
  return {
    reused: false,
    projectId: project.id,
    versionNumber: number,
    videoUrl,
    downloadUrl: `${videoUrl}&download=1`,
    simulation: true,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    payloads: input.plan.payloads.length,
    executedRuleIds,
    quoteHash: input.plan.quoteHash,
  };
}

async function performSimulation(input: { userId: string; messages: string[]; references: ProposalReference[] }): Promise<SimulationDelivery> {
  const proposal = buildCustomerProposal({ messages: input.messages, references: input.references });
  const plan = planCustomerRun({ proposal, messages: input.messages });
  if (!plan.simulationReady || !proposal.episode) throw new Error("SIMULATION_NOT_READY");
  const existing = await existingDelivery(input.userId, plan.quoteHash);
  if (existing) return existing;
  const before = await walletBalance(input.userId);
  const jobIds = await dispatchSimulated({ userId: input.userId, quoteHash: plan.quoteHash, plan });
  const dir = path.join(process.cwd(), ".local-media", "creative", `sim-${plan.quoteHash}`);
  await mkdir(dir, { recursive: true });
  const output = path.join(dir, "version-1.mp4");
  await montage({ shots: plan.shots, musicVolume: plan.musicVolume, output, label: "Simulatie" });
  const musicPath = path.join(dir, "music.mp3");
  await link(path.join(mediaRoot(), "phase4f9/film/4f13/reggae-instrumental.mp3"), musicPath).catch(async () => {
    const { copyFile } = await import("node:fs/promises");
    await copyFile(path.join(mediaRoot(), "phase4f9/film/4f13/reggae-instrumental.mp3"), musicPath);
  });
  await writeFile(path.join(dir, "timeline.json"), JSON.stringify(plan.shots, null, 2));
  const delivery = await publish({
    userId: input.userId,
    plan,
    title: "Tweede aflevering, simulatie",
    output,
    musicPath,
    jobIds,
    episode: proposal.episode,
  });
  const after = await walletBalance(input.userId);
  if (after !== before) throw new Error("WALLET_CHANGED");
  return delivery;
}

export async function runCustomerSimulation(input: {
  userId: string;
  messages: string[];
  quoteHash: string;
  confirmed: boolean;
}): Promise<SimulationDelivery> {
  assertLocalTestDatabase();
  if (input.confirmed !== true) throw new Error("CONFIRMATION_REQUIRED");
  const references = await matchOwnedEpisodeLibrary(input.userId, input.messages.join("\n"));
  const proposal = buildCustomerProposal({ messages: input.messages, references });
  const plan = planCustomerRun({ proposal, messages: input.messages });
  if (!sameQuote(plan.quoteHash, input.quoteHash)) throw new Error("QUOTE_CHANGED");
  const pending = flights.get(plan.quoteHash);
  if (pending) return pending;
  const job = performSimulation({ userId: input.userId, messages: input.messages, references }).finally(() => flights.delete(plan.quoteHash));
  flights.set(plan.quoteHash, job);
  return job;
}

export async function reviseCustomerSimulation(input: {
  userId: string;
  projectId: string;
  instruction: string;
  quoteHash: string;
  confirmed: boolean;
}): Promise<SimulationDelivery> {
  assertLocalTestDatabase();
  if (input.confirmed !== true) throw new Error("CONFIRMATION_REQUIRED");
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    include: { renderVersions: { orderBy: { renderVersionNumber: "desc" } } },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const stored = project.studioHandoffJson as { creativeProduction?: { episode?: EpisodePreparation } } | null;
  const episode = stored?.creativeProduction?.episode;
  if (!episode?.script || !episode.shots) throw new Error("EPISODE_REQUIRED");
  const plan = planPartialAgainst(episode, input.instruction);
  if (!sameQuote(plan.quoteHash, input.quoteHash)) throw new Error("QUOTE_CHANGED");
  const existing = await existingDelivery(input.userId, plan.quoteHash);
  if (existing) return existing;
  const jobIds = await dispatchSimulated({ userId: input.userId, quoteHash: plan.quoteHash, plan });
  const dir = path.join(process.cwd(), ".local-media", "creative", project.id);
  await mkdir(dir, { recursive: true });
  const output = path.join(dir, `version-${project.renderVersions.length + 1}.mp4`);
  await montage({ shots: plan.shots, musicVolume: plan.musicVolume, output, label: "Simulatie" });
  const musicPath = path.join(dir, "music.mp3");
  return publish({
    userId: input.userId,
    plan,
    title: project.title ?? "Tweede aflevering, simulatie",
    output,
    musicPath,
    jobIds,
    sourceProjectId: project.id,
    episode,
  });
}
