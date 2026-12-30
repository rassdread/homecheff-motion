import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { prisma } from "@/lib/prisma";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { defaultAudioLayers } from "@/lib/studio-audio-layers";
import type { EventSfxCue } from "@/lib/studio-event-sfx";
import { OWNED_MONTAGE_FORMAT, ownedMontageSource, parseOwnedMontageSource, planOwnedMontage, type OwnedMontageRequest } from "@/lib/studio-owned-montage";
import { assertRegisteredExecutableCapability } from "@/lib/studio-universal-director";
import { capabilityHc } from "@/lib/studio-universal-capability-registry";
import { isVideoRenderWorkerMode, isVideoWorkerConfigured } from "@/lib/video-render-mode";
import { requestWorkerLiveMontage } from "@/lib/video-worker-client";
import { assertLiveReleaseCompatible } from "@/server/studio/live-release-gate";
import { ensureCustomerChatProject } from "@/server/studio/customer-chat-draft-store";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { resolveStoredMediaFile } from "@/server/studio/studio-2-media-store";
import { finishLiveMontage, readLiveProductionState, type LiveProductionState, type LiveShotState } from "@/server/studio/live-montage-job";

const exec = promisify(execFile);
const digest = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

async function loadOwnedSource(ownerId: string, assetId: string) {
  const asset = await getLibraryAssetForOwner(assetId, ownerId);
  if (!asset || asset.status === "deleted" || !/^(?:video|audio)\//.test(asset.mimeType ?? "")) throw new Error("MONTAGE_SOURCE_UNAVAILABLE");
  if (asset.backingStore === "local_media") {
    const file = resolveStoredMediaFile(asset.storageKey, ownerId);
    if (!file) throw new Error("MONTAGE_SOURCE_UNAVAILABLE");
    return { asset, bytes: await readFile(file) };
  }
  const url = new URL(asset.downloadUrl || asset.previewUrl || "", "https://studio.homecheff.eu");
  if (asset.backingStore !== "blob_manifest" || url.protocol !== "https:" || url.port || url.username || url.password ||
      !url.hostname.endsWith(".private.blob.vercel-storage.com") ||
      ![`/production/${ownerId}/`, `/studio/${ownerId}/`].some((prefix) => url.pathname.startsWith(prefix))) {
    throw new Error("MONTAGE_PRIVATE_SOURCE_REQUIRED");
  }
  const response = await downloadStudioMedia(url.href);
  if (!response.ok) throw new Error("MONTAGE_SOURCE_UNAVAILABLE");
  return { asset, bytes: Buffer.from(await response.arrayBuffer()) };
}

export async function readPinnedMontageSource(ownerId: string, reference: string): Promise<Buffer> {
  const source = parseOwnedMontageSource(reference);
  if (!source) throw new Error("MONTAGE_SOURCE_UNAVAILABLE");
  const { bytes } = await loadOwnedSource(ownerId, source.assetId);
  if (digest(bytes) !== source.version) throw new Error("MONTAGE_SOURCE_CHANGED");
  return bytes;
}

export async function makeCustomerOwnedMontage(input: OwnedMontageRequest & { ownerId: string; projectId?: string }) {
  const { ownerId, videoAssetIds, audioAssetIds, message } = input;
  const request = { videoAssetIds, audioAssetIds, message };
  const started = performance.now();
  try {
    planOwnedMontage(request);
    if (capabilityHc(assertRegisteredExecutableCapability("montage_local")) !== 0) throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
    const remote = isVideoRenderWorkerMode();
    if ((process.env.VERCEL && !remote) || (remote && !isVideoWorkerConfigured())) throw new Error("WORKER_CONTRACT_MISSING");
    await assertLiveReleaseCompatible();
    const projectId = input.projectId || await ensureCustomerChatProject(ownerId, "Montage uit eigen media");
    const live = remote
      ? (await requestWorkerLiveMontage({ userId: ownerId, projectId, ownedMontage: request })).live
      : await finishOwnedMontage(ownerId, projectId, request);
    if (!live?.ownedMontage || !live.previewVersion || !live.fullUrl) throw new Error("OWNED_MONTAGE_NOT_SAVED");
    const previewUrl = `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-previous&id=${live.previewVersion}`;
    return { ok: true as const, projectId, version: live.previewVersion, previewUrl, downloadUrl: `${previewUrl}&download=1`,
      reply: `Privéversie ${live.previewVersion} is klaar. Scènes en sporen zijn bewerkbaar opgeslagen. Kosten: 0 HC.`,
      chargedHc: 0, providerCalls: 0, measurements: { elapsedMs: Math.round(performance.now() - started), ...live.exportMeasurements } };
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      INVALID_MONTAGE_INPUT: "Voeg maximaal twaalf videofragmenten toe.",
      INVALID_MONTAGE_AUDIO_ASSIGNMENT: "Geef per audiobestand op hoe je het wilt gebruiken, bijvoorbeeld ‘Audio 1: muziek’ of ‘Audio 2: dialoog scène 1’.",
      INVALID_MONTAGE_CAPTION: "Geef per ondertitel een geldige tijd binnen de scène op, bijvoorbeeld ‘Ondertiteling scène 1 0,2-2: Hallo!’.",
      INVALID_MONTAGE_CONTINUITY: "Gebruik bijvoorbeeld ‘Continuïteit 2, 3: keuken zonder dialoog’ voor twee uitwisselbare scènes.",
      INVALID_MONTAGE_SCENE: "Een genoemde scène bestaat niet in de volgorde van de bijlagen.",
      MONTAGE_SOURCE_UNAVAILABLE: "Een geselecteerd bronbestand is niet meer beschikbaar in je eigen bibliotheek.",
      MONTAGE_PRIVATE_SOURCE_REQUIRED: "Gebruik privébronbestanden uit je eigen bibliotheek.",
      MONTAGE_MUSIC_RIGHTS_REQUIRED: "Kies een eigen muziekupload waarvoor je de rechten hebt om deze in een download te gebruiken.",
      MONTAGE_INVALID_SCENE_TIMING: "Controleer de bronduur, ondertitels en audiolengte. De scènes mogen samen maximaal twee minuten duren.",
      MONTAGE_NEW_DRAFT_REQUIRED: "Begin deze montage in een nieuw Studiogesprek. Je bestaande productie blijft ongewijzigd.",
      WORKER_CONTRACT_MISSING: "De montageworker is niet beschikbaar. Probeer het later opnieuw.",
    };
    const known = Object.hasOwn(messages, code);
    return { ok: false as const, code: known ? code : "OWNED_MONTAGE_FAILED", status: code === "PROJECT_NOT_FOUND" ? 404 : 409,
      reply: `${known ? messages[code] : "De montage kon niet als bewerkbare productie worden opgeslagen."} Er is niets afgeschreven.`,
      chargedHc: 0, providerCalls: 0 };
  }
}

export async function finishOwnedMontage(userId: string, projectId: string, input: OwnedMontageRequest) {
  if (capabilityHc(assertRegisteredExecutableCapability("montage_local")) !== 0) throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
  const phaseStart = performance.now();
  const plan = planOwnedMontage(input);
  const quoteHash = digest(JSON.stringify(plan));
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId: userId },
    select: { updatedAt: true, status: true, studioHandoffJson: true, _count: { select: { renderVersions: true } } },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const current = readLiveProductionState(project.studioHandoffJson);
  if (current?.ownedMontage && current.quoteHash === quoteHash && current.previewVersion === 1 && current.fullUrl) return current;
  if (current || project._count.renderVersions || !["draft", "concept"].includes(project.status)) throw new Error("MONTAGE_NEW_DRAFT_REQUIRED");
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists || !bins.ffprobeExists) throw new Error("FFMPEG_MISSING");
  const dir = await mkdtemp(path.join(tmpdir(), "hc-owned-montage-"));
  const files = new Map<string, string>();
  const probed = new Map<string, { reference: string; seconds: number; hasAudio: boolean; hasVideo: boolean;
    title: string; ownUpload: boolean }>();
  async function source(id: string) {
    const cached = probed.get(id);
    if (cached) return cached;
    const { bytes, asset } = await loadOwnedSource(userId, id);
    const reference = ownedMontageSource(id, digest(bytes));
    const file = path.join(dir, `source-${probed.size}`);
    await writeFile(file, bytes);
    const { stdout } = await exec(bins.ffprobePath, ["-v", "error", "-protocol_whitelist", "file",
      "-show_entries", "stream=codec_type,duration:format=duration", "-of", "json", file], { timeout: 15_000 });
    const info = JSON.parse(stdout) as { streams?: { codec_type?: string; duration?: string }[]; format?: { duration?: string } };
    const video = info.streams?.find((stream) => stream.codec_type === "video");
    const audio = info.streams?.find((stream) => stream.codec_type === "audio");
    const seconds = Number((video || audio)?.duration || info.format?.duration);
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("MONTAGE_INVALID_SOURCE_DURATION");
    const measurement = { reference, seconds, hasAudio: Boolean(audio), hasVideo: Boolean(video), title: asset.title,
      ownUpload: asset.origin === "uploaded" && asset.sourceKind === "customer_upload" };
    files.set(reference, file);
    probed.set(id, measurement);
    return measurement;
  }
  try {
    const shots: LiveShotState[] = [];
    const sfxCues: EventSfxCue[] = [];
    let totalFrames = 0;
    for (const [index, scene] of plan.scenes.entries()) {
      const video = await source(scene.video);
      const dialogue = scene.dialogue ? await source(scene.dialogue) : null;
      const frames = Math.floor(video.seconds * OWNED_MONTAGE_FORMAT.fps);
      const seconds = frames / OWNED_MONTAGE_FORMAT.fps;
      totalFrames += frames;
      if (!video.hasVideo || frames < 1 || totalFrames > 120 * OWNED_MONTAGE_FORMAT.fps ||
          (dialogue && (!dialogue.hasAudio || dialogue.hasVideo || dialogue.seconds > seconds + 0.05)) ||
          scene.subtitles.some((cue) => cue.end > seconds)) throw new Error("MONTAGE_INVALID_SCENE_TIMING");
      const id = `clip-${index + 1}`;
      shots.push({
        id, seconds, motionUrl: video.reference, captionCues: scene.subtitles,
        embeddedAudio: !dialogue && video.hasAudio, continuityGroup: scene.continuityGroup,
        speaker: scene.dialogueSpeaker, speech: null, subtitle: null, lipsync: false, offScreen: Boolean(dialogue),
        speechUrl: dialogue?.reference, speechSeconds: dialogue?.seconds,
        characters: [], prompt: "", transitionType: "cut",
      });
      for (const [effectIndex, assetId] of scene.effects.entries()) {
        const effect = await source(assetId);
        if (!effect.hasAudio || effect.hasVideo || effect.seconds > seconds + 0.05) throw new Error("MONTAGE_INVALID_SCENE_TIMING");
        sfxCues.push({ id: `${id}-effect-${effectIndex + 1}`, shotId: id, url: effect.reference, label: effect.title,
          family: "custom", kind: "reaction", pitch: "mid", offsetSeconds: 0, afterSpeech: false, durationSeconds: effect.seconds, volume: 0.7 });
      }
    }
    const track = plan.music ? await source(plan.music) : null;
    if (track && (!track.ownUpload || !track.hasAudio || track.hasVideo)) throw new Error("MONTAGE_MUSIC_RIGHTS_REQUIRED");
    const startedAt = new Date().toISOString();
    const state: LiveProductionState = {
      ownedMontage: OWNED_MONTAGE_FORMAT, title: "Montage uit eigen media", messages: [],
      quoteHash, ownerId: userId, projectId, shots, cursor: shots.length, providers: [], mode: "customer",
      status: "generating", chargeHc: false, hcReserved: 0, hcConsumed: 0, customerQuoteHc: 0, startedAt,
      sfxCues, audioLayers: defaultAudioLayers(sfxCues), standaloneMusicUrl: track?.reference,
      musicIntent: track ? "KEEP_EXISTING_MUSIC" : "REMOVE_MUSIC",
      music: track && plan.music ? {
        source: "own_upload", title: track.title, artist: "", durationSeconds: track.seconds, clipDurationSeconds: track.seconds,
        thumbnailUrl: null, previewUrl: track.reference, commercialMusicId: null, songClipId: null, clipKind: null,
        rankPosition: null, countryCode: null, genre: null, dateRange: null, libraryAssetId: plan.music, selectedAt: startedAt,
      } : null,
    };
    return await finishLiveMontage({
      userId, projectId, previewKind: "final", forceNewVersion: true, reuseOnly: true,
      initialOwnedMontage: { state, files, updatedAt: project.updatedAt, sourcePreparationMs: Math.round(performance.now() - phaseStart) },
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
