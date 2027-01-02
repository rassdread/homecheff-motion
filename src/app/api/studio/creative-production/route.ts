import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { byteRange } from "@/lib/byte-range";
import { voiceTakeLine } from "@/lib/studio-2-customer-draft";
import { recoverTracks, type SourceLayer } from "@/lib/studio-2-production-tracks";
import { editabilityFromTracks } from "@/lib/studio-2-series";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import { customerMayDownloadClean, readStoredBrandingChoice } from "@/lib/studio-2-branding-choice";
import { authenticatedDownloadUrl, authenticatedProjectMediaUrl, officialEpisodeNumber } from "@/lib/studio-customer-project-view";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { studioProductionDownloadName } from "@/lib/studio-production-download-name";
import { createSession, hashPassword } from "@/server/auth/session";
import {
  confirmCreativeCustomerProduction,
  decidePreparedScene,
  holdSceneForApproval,
  resumeCreativeCustomerProduction,
} from "@/server/studio/creative-customer-production";
import { readOwnedCharacterPortrait } from "@/server/studio-library/character-portrait";
import { customerOwnsLibraryReference } from "@/server/studio-library/library-selection-guard";
import { isPersistedLibraryId, type LibraryItemKind } from "@/lib/studio-2-library";
import { localPublicPortraitPath } from "@/lib/studio-2-character";
import { characterMotionInstruction } from "@/lib/studio-2-character-motion";
import { planCustomerProduction } from "@/lib/studio-2-customer-plan";
import { APPLICATION_ADDITIONAL_IMAGE_CAP, attachEditImages, rankCharacterReferences } from "@/lib/studio-2-reference-selection";
import { OWNED_MONTAGE_FORMAT } from "@/lib/studio-owned-montage";
import type { OpenAiImageEditReferenceImage } from "@/lib/openai-image-generation";

export const maxDuration = 300;

function fixtureOn(): boolean {
  return localCreativeFixtureEnabled();
}

async function approvedSceneOwned(ownerId: string, projectId: string): Promise<boolean> {
  if (!projectId) return false;
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId } });
  const state = project?.studioHandoffJson as { creativeProduction?: { sceneDecision?: string; preparedImagePath?: string } } | null;
  return state?.creativeProduction?.sceneDecision === "approved" && Boolean(state.creativeProduction.preparedImagePath);
}

async function localReferenceBytes(ownerId: string, kind: string, id: string): Promise<Buffer | null> {
  let url = "";
  if (kind === "location") {
    const row = await prisma.studioLocation.findFirst({ where: { id, ownerId }, select: { referenceImageUrl: true } });
    url = row?.referenceImageUrl ?? "";
  } else if (kind === "image") {
    const row = await prisma.studioLibraryAsset.findFirst({
      where: { id, ownerId, deletedAt: null },
      select: { previewUrl: true },
    });
    url = row?.previewUrl ?? "";
  }
  const file = localPublicPortraitPath(url, path.join(process.cwd(), "public"));
  if (!file) return null;
  try {
    const bytes = await readFile(file);
    return bytes.length > 0 && bytes.length <= 8 * 1024 * 1024 ? bytes : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  if (projectId) {
    const project = await prisma.animationProject.findFirst({
      where: { id: projectId, ownerId: user.id },
      include: { renderVersions: { orderBy: { renderVersionNumber: "asc" } } },
    });
    if (!project) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    const source = project.sourceProjectId
      ? await prisma.animationProject.findFirst({
          where: { id: project.sourceProjectId, ownerId: user.id },
          include: { renderVersions: { orderBy: { renderVersionNumber: "asc" } } },
        })
      : null;
    const mapVersion = (row: { id: string; renderVersionNumber: number; status: string; isDefault: boolean; finalVideoUrl: string | null; versionNote: string | null }, ownerProjectId = project.id) => ({
      id: row.id,
      number: row.renderVersionNumber,
      status: row.status,
      isDefault: row.isDefault,
      url: row.finalVideoUrl
        ? `/api/studio/creative-production/media?projectId=${encodeURIComponent(ownerProjectId)}&version=${row.renderVersionNumber}`
        : null,
      editorCopy: row.finalVideoUrl?.startsWith("/api/studio/library/media/") ?? false,
      note: row.versionNote,
    });
    const rootId = project.sourceProjectId ?? project.id;
    const familyRows = await prisma.animationProject.findMany({
      where: {
        ownerId: user.id,
        OR: [{ id: rootId }, { sourceProjectId: rootId }],
      },
      orderBy: { createdAt: "asc" },
      include: { renderVersions: { orderBy: { renderVersionNumber: "asc" } } },
    });
    const latestCompleted = [...project.renderVersions].reverse().find((row) => row.status === "completed") ?? project.renderVersions.at(-1);
    const latestSnapshot = latestCompleted?.settingsSnapshot && typeof latestCompleted.settingsSnapshot === "object" && !Array.isArray(latestCompleted.settingsSnapshot)
      ? latestCompleted.settingsSnapshot as { durationSeconds?: number; width?: number; height?: number }
      : null;
    const handoffAssets = project.studioHandoffJson as { liveProduction?: { durationSeconds?: number }; durationSeconds?: number; creativeProduction?: { series?: unknown } } | null;
    const libraryEdit = latestCompleted?.finalVideoUrl?.startsWith("/api/studio/library/media/");
    const latestVersionNumber = latestCompleted?.renderVersionNumber ?? null;
    return NextResponse.json({
      ok: true,
      projectId: project.id,
      status: project.status,
      title: project.title,
      sourceProjectId: project.sourceProjectId,
      updatedAt: project.updatedAt.toISOString(),
      bundleKey: project.bundleKey,
      episodeNumber: officialEpisodeNumber({
        title: project.title,
        bundleKey: project.bundleKey,
        series: handoffAssets?.creativeProduction?.series ?? null,
      }),
      playUrl: authenticatedProjectMediaUrl(project.id, latestVersionNumber),
      downloadUrl: authenticatedDownloadUrl(project.id, latestVersionNumber),
      versions: project.renderVersions.map((row) => mapVersion(row, project.id)),
      earlierVersions: source?.renderVersions.map((row) => mapVersion(row, source.id)) ?? [],
      family: familyRows.map((row) => ({
        projectId: row.id,
        title: row.title,
        status: row.status,
        versions: row.renderVersions.map((version) => mapVersion(version, row.id)),
      })),
      presetId: project.userPrompt?.startsWith("creative-preset:") ? project.userPrompt.slice("creative-preset:".length) : null,
      sceneDecision: (project.studioHandoffJson as { creativeProduction?: { sceneDecision?: string; approvalFingerprint?: string } } | null)?.creativeProduction?.sceneDecision ?? null,
      fingerprint: (project.studioHandoffJson as { creativeProduction?: { approvalFingerprint?: string } } | null)?.creativeProduction?.approvalFingerprint ?? null,
      sceneUrl: (project.studioHandoffJson as { creativeProduction?: { preparedImagePath?: string } } | null)?.creativeProduction?.preparedImagePath
        ? `/api/studio/creative-production/media?projectId=${project.id}&scene=prepared`
        : null,
      durationSeconds: latestSnapshot?.durationSeconds ?? handoffAssets?.liveProduction?.durationSeconds ?? handoffAssets?.durationSeconds ?? null,
      width: latestSnapshot?.width ?? null,
      height: latestSnapshot?.height ?? null,
      versionNumber: latestCompleted?.renderVersionNumber ?? null,
      assets: libraryEdit ? null : libraryAssetLinks(project.id, latestCompleted?.renderVersionNumber ?? 1, project.studioHandoffJson, latestCompleted?.settingsSnapshot),
      music: libraryEdit ? null : (project.studioHandoffJson as { music?: unknown } | null)?.music ?? null,
      srtText: libraryEdit ? null : typeof (latestCompleted?.settingsSnapshot as { srtUrl?: string } | null)?.srtUrl === "string"
        ? ((project.studioHandoffJson as { liveProduction?: { srt?: string } } | null)?.liveProduction?.srt ?? null)
        : ((project.studioHandoffJson as { liveProduction?: { srt?: string } } | null)?.liveProduction?.srt ?? null),
    });
  }
  const projects = await prisma.animationProject.findMany({
    where: {
      ownerId: user.id,
      OR: [
        { userPrompt: { startsWith: "creative-preset:" } },
        {
          studioHandoffJson: { path: ["customerPhotoMotion"], equals: true },
          renderVersions: { some: { status: "completed", finalVideoUrl: { not: null } } },
        },
        // Projects started from existing media in chat need not have a preset prompt.
        {
          studioHandoffJson: { path: ["liveProduction", "ownedMontage", "schema"], equals: OWNED_MONTAGE_FORMAT.schema },
          renderVersions: { some: { status: "completed", finalVideoUrl: { not: null } } },
        },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      status: true,
      bundleName: true,
      bundleKey: true,
      sourceProjectId: true,
      updatedAt: true,
      instantOutputDurationSeconds: true,
      studioHandoffJson: true,
      renderVersions: {
        orderBy: { renderVersionNumber: "desc" },
        take: 8,
        select: { id: true, renderVersionNumber: true, finalVideoUrl: true, status: true, versionNote: true, cleanVideoUrl: true, createdAt: true, storyboardSnapshot: true, settingsSnapshot: true },
      },
    },
  });
  const listed = await Promise.all(projects.map(async (project) => {
      const handoff = project.studioHandoffJson as { creativeProduction?: { preparedImagePath?: string; sceneDecision?: string } } | null;
      const scene = handoff?.creativeProduction?.preparedImagePath
        ? `/api/studio/creative-production/media?projectId=${project.id}&scene=prepared`
        : null;
      const creative = (project.studioHandoffJson as { creativeProduction?: { customerLayers?: Record<string, unknown>; timeline?: unknown; sourceLayers?: SourceLayer[] } } | null)?.creativeProduction;
      const creativeRecord = creative as { sourceLayers?: SourceLayer[]; series?: unknown } | undefined;
      const series = creativeRecord?.series && typeof creativeRecord.series === "object" ? creativeRecord.series : null;
      const layers = creative?.customerLayers ?? {};
      const sourceLayers = Array.isArray(creativeRecord?.sourceLayers) ? [...creativeRecord.sourceLayers] : [];
      if (typeof layers.subtitle === "string" && layers.subtitle.trim() && layers.bakedText !== true) {
        sourceLayers.push({ kind: "subtitle", present: true, separateFromMix: true });
      }
      if (typeof layers.website === "string" && layers.website.trim()) {
        sourceLayers.push({ kind: "end-card", present: true, separateFromMix: true });
      }
      const recovered = recoverTracks(sourceLayers);
      const cues = Array.isArray(creative?.timeline)
        ? creative.timeline.flatMap((row) => {
            if (!row || typeof row !== "object") return [];
            const cue = row as { start?: unknown; length?: unknown; caption?: unknown };
            if (typeof cue.start !== "number" || typeof cue.length !== "number" || typeof cue.caption !== "string" || !cue.caption.trim()) return [];
            return [{ start: cue.start, length: cue.length, caption: cue.caption.replace(/\\N/g, " ") }];
          })
        : [];
      const voicePath = typeof layers.voicePath === "string" ? layers.voicePath : "";
      const voiceRoot = path.resolve(process.cwd(), ".local-media", "creative", project.id);
      const voiceFile = path.resolve(voicePath);
      const voiceMtimeMs = voicePath && voiceFile.startsWith(`${voiceRoot}${path.sep}`)
        ? await stat(voiceFile).then((info) => info.mtimeMs).catch(() => null)
        : null;
      const recordedSpoken = voiceTakeLine({
        recordedSpoken: typeof layers.recordedSpoken === "string" ? layers.recordedSpoken : "",
        voiceMtimeMs,
        versions: project.renderVersions.map((row) => ({
          spoken: row.storyboardSnapshot && typeof row.storyboardSnapshot === "object" && typeof (row.storyboardSnapshot as { spoken?: unknown }).spoken === "string"
            ? (row.storyboardSnapshot as { spoken: string }).spoken
            : "",
          createdAtMs: row.createdAt.getTime(),
        })),
      });
      const latest = project.renderVersions.find((row) => row.status === "completed") ?? project.renderVersions[0];
      const latestSnapshot = latest?.settingsSnapshot && typeof latest.settingsSnapshot === "object" && !Array.isArray(latest.settingsSnapshot)
        ? latest.settingsSnapshot as { durationSeconds?: number }
        : null;
      const playUrl = latest?.status === "completed" && latest.finalVideoUrl
        ? authenticatedProjectMediaUrl(project.id, latest.renderVersionNumber)
        : null;
      return {
        id: project.id,
        title: project.title,
        status: project.status,
        sourceProjectId: project.sourceProjectId,
        bundleKey: project.bundleKey,
        updatedAt: project.updatedAt.toISOString(),
        durationSeconds: latestSnapshot?.durationSeconds ?? project.instantOutputDurationSeconds,
        episodeNumber: officialEpisodeNumber({ title: project.title, bundleKey: project.bundleKey, series }),
        sceneDecision: handoff?.creativeProduction?.sceneDecision ?? null,
        previewUrl: scene ?? playUrl,
        previewKind: scene ? "image" : playUrl ? "video" : null,
        videoUrl: playUrl,
        downloadUrl: latest?.status === "completed" ? authenticatedDownloadUrl(project.id, latest.renderVersionNumber) : null,
        posterUrl: playUrl ? `${playUrl}&poster=1` : null,
        recovery: recovered.recovery,
        editability: editabilityFromTracks(recovered.tracks, Boolean(playUrl)),
        tracks: recovered.tracks,
        bundleName: project.bundleName,
        series,
        versionId: latest?.id ?? null,
        versionNumber: latest?.renderVersionNumber ?? null,
        separateAudio: layers.separateAudio === true,
        bakedText: layers.bakedText === true,
        spoken: typeof layers.spoken === "string" ? layers.spoken : "",
        recordedSpoken,
        subtitle: typeof layers.subtitle === "string" ? layers.subtitle : "",
        website: typeof layers.website === "string" ? layers.website : "",
        musicVolume: typeof layers.musicVolume === "number" ? layers.musicVolume : 1,
        textSize: typeof layers.textSize === "number" ? layers.textSize : 4,
        textX: typeof layers.textX === "number" ? layers.textX : 0.5,
        textY: typeof layers.textY === "number" ? layers.textY : 0.82,
        cues,
        versions: project.renderVersions
          .filter((row) => row.status === "completed" && row.finalVideoUrl)
          .map((row) => ({
            id: row.id,
            number: row.renderVersionNumber,
            url: row.finalVideoUrl ? authenticatedProjectMediaUrl(project.id, row.renderVersionNumber) : null,
            cleanUrl: customerMayDownloadClean(readStoredBrandingChoice(row.settingsSnapshot, project.id, row.id)) && row.cleanVideoUrl
              ? `${authenticatedProjectMediaUrl(project.id, row.renderVersionNumber)}&clean=1`
              : null,
            note: row.versionNote,
          })),
        stems: await stemUrls(project.id),
      };
  }));
  return NextResponse.json({ ok: true, projects: listed });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    stage?: string;
    email?: string;
    presetId?: string;
    name?: string;
    imageBase64?: string;
    reuseSounds?: boolean;
    generateSounds?: boolean;
    includeMusic?: boolean;
    reusePreparedPlate?: boolean;
    references?: Array<{ kind?: string; id?: string; role?: string }>;
    reuseSceneProjectId?: string;
    fingerprint?: string;
    correctionNote?: string;
    idempotencyKey?: string;
    confirmed?: boolean;
    projectId?: string;
    change?: "name" | "music" | "background" | "volume" | null;
    productionClothing?: string;
    requestText?: string;
    sourceMouth?: "open_smile" | "neutral_closed" | "unknown";
    sourceAngle?: "compatible" | "incompatible" | "unknown";
    neutralMasterApproved?: boolean;
  } | null;
  if (!body) return NextResponse.json({ ok: false, code: "INVALID_JSON" }, { status: 400 });

  if (body.stage === "local-session") {
    if (!fixtureOn()) return NextResponse.json({ ok: false }, { status: 404 });
    const databaseHost = (() => {
      try {
        return new URL(process.env.DATABASE_URL ?? "").hostname;
      } catch {
        return "";
      }
    })();
    if (databaseHost !== "127.0.0.1" && databaseHost !== "localhost") {
      return NextResponse.json({ ok: false, code: "LOCAL_DATABASE_REQUIRED" }, { status: 409 });
    }
    const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const localCustomers: Record<string, string> = {
      "phase4d1-customer@localhost.test": "local-phase4d1-customer",
      "phase4f2b3-customer@localhost.test": "local-phase4f2b3-customer",
      "steve@homecheff.eu": "local-steve-homecheff",
    };
    const email = localCustomers[requestedEmail] ? requestedEmail : "phase4d1-customer@localhost.test";
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing && existing.role !== "user") {
      return NextResponse.json({ ok: false, code: "CUSTOMER_ROLE_REQUIRED" }, { status: 403 });
    }
    const user = existing ?? await prisma.user.create({
      data: {
        email,
        role: "user",
        isActive: true,
        centralUserId: localCustomers[email],
        passwordHash: hashPassword("local-only"),
      },
    });
    await createSession(user.id, { centralUserId: user.centralUserId ?? undefined });
    return NextResponse.json({ ok: true, userId: user.id, role: user.role });
  }

  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  if (user.role === "admin") {
    return NextResponse.json({ ok: false, code: "CUSTOMER_ROLE_REQUIRED" }, { status: 403 });
  }
  const presetId = body.presetId?.trim() || "red_carpet_moment";
  const references = Array.isArray(body.references) ? body.references : [];
  for (const ref of references) {
    const id = typeof ref?.id === "string" ? ref.id : "";
    const kind = typeof ref?.kind === "string" ? ref.kind : "";
    if (!isPersistedLibraryId(id)) continue;
    const owned = await customerOwnsLibraryReference(user.id, { kind: kind as LibraryItemKind, id });
    if (!owned) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  }
  const persisted = references.filter((ref) => isPersistedLibraryId(typeof ref.id === "string" ? ref.id : ""));
  const characterRefs = persisted.filter((ref) => ref.kind === "character");
  const environmentRef = persisted.find((ref) => ref.role === "ENVIRONMENT_REFERENCE");
  const productRef = persisted.find((ref) => ref.role === "PRODUCT_REFERENCE");
  const reuseOwned = await approvedSceneOwned(user.id, body.reuseSceneProjectId?.trim() ?? "");
  const plan = planCustomerProduction({
    presetId,
    hasPortrait: Boolean(body.imageBase64) || characterRefs.length > 0,
    characterCount: characterRefs.length,
    hasEnvironment: Boolean(environmentRef),
    hasProduct: Boolean(productRef),
    reuseApprovedScene: reuseOwned,
    name: body.name,
    generateSounds: body.generateSounds,
    includeMusic: body.includeMusic,
    change: body.change,
    clothing: body.productionClothing,
    requestText: body.requestText,
    characterIds: characterRefs.map((ref) => String(ref.id)),
    environmentId: typeof environmentRef?.id === "string" ? environmentRef.id : "",
    productId: typeof productRef?.id === "string" ? productRef.id : "",
  });
  if (body.stage === "quote") {
    return NextResponse.json({
      ok: true,
      quote: { presetId, operations: plan.operations, totalHc: plan.totalHc },
      forward: plan.forward,
      method: plan.method,
      approvalRequired: plan.approvalRequired,
      fingerprint: plan.fingerprint,
      simulatedProviders: fixtureOn(),
    });
  }
  if (body.stage === "approve" || body.stage === "reject") {
    if (!body.projectId || !body.fingerprint) {
      return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
    }
    try {
      const state = await decidePreparedScene({
        userId: user.id,
        projectId: body.projectId,
        decision: body.stage === "approve" ? "approved" : "rejected",
        fingerprint: body.fingerprint,
        correctionNote: body.correctionNote,
      });
      return NextResponse.json({
        ok: true,
        projectId: body.projectId,
        sceneDecision: state.sceneDecision,
        motionAllowed: state.motionAllowed === true,
        motionStarted: false,
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "SCENE_DECISION_FAILED";
      return NextResponse.json({ ok: false, code }, { status: code === "PROJECT_NOT_FOUND" ? 404 : 409 });
    }
  }
  if (body.stage === "resume") {
    const row = await prisma.user.findUnique({ where: { id: user.id }, select: { centralUserId: true } });
    if (!row?.centralUserId || !body.projectId) {
      return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
    }
    try {
      const resumed = await resumeCreativeCustomerProduction({
        userId: user.id,
        centralUserId: row.centralUserId,
        projectId: body.projectId,
      });
      return NextResponse.json({ ok: true, ...resumed, state: { ...resumed.state, versions: resumed.state.versions } });
    } catch (error) {
      const code = error instanceof Error ? error.message : "RESUME_FAILED";
      return NextResponse.json({ ok: false, code, motionStarted: false }, { status: 409 });
    }
  }
  if (body.confirmed !== true) {
    return NextResponse.json({ ok: false, code: "CONFIRMATION_REQUIRED" }, { status: 409 });
  }
  if (plan.approvalRequired && body.stage !== "prepare") {
    return NextResponse.json({ ok: false, code: "APPROVAL_REQUIRED" }, { status: 409 });
  }
  const portraits = [];
  for (const ref of characterRefs) {
    const portrait = await readOwnedCharacterPortrait(user.id, String(ref.id));
    if (!portrait) return NextResponse.json({ ok: false, code: "CHARACTER_PORTRAIT_NOT_LOCAL" }, { status: 409 });
    portraits.push(portrait);
  }
  const ranked = rankCharacterReferences({
    characters: portraits.map((portrait) => ({
      id: portrait.characterId,
      name: portrait.name,
      referenceImageUrl: portrait.referenceImageUrl,
      referenceNotes: portrait.referenceNotes,
    })),
    intent: presetId === "score_goal" || presetId === "red_carpet_moment" ? "full_body" : "close_up",
    maxAdditional: APPLICATION_ADDITIONAL_IMAGE_CAP,
  });
  const attached = attachEditImages({
    primaryUrl: portraits[0]?.referenceImageUrl ?? null,
    ranked,
    cap: APPLICATION_ADDITIONAL_IMAGE_CAP,
  });
  if (attached.missing.length > 0) {
    return NextResponse.json({ ok: false, code: "REFERENCE_NOT_ATTACHED", missing: attached.missing }, { status: 409 });
  }
  const candidates: Array<OpenAiImageEditReferenceImage & { semantic: string }> = [];
  for (const item of attached.additional.filter((row) => row.semantic === "body" || row.semantic === "location")) {
    const file = localPublicPortraitPath(item.url, path.join(process.cwd(), "public"));
    if (!file) return NextResponse.json({ ok: false, code: "REFERENCE_FILE_UNAVAILABLE" }, { status: 409 });
    candidates.push({ buffer: await readFile(file), role: "reference", filename: `${item.semantic}.png`, semantic: item.semantic });
  }
  for (const ref of persisted.filter((row) => row.kind !== "character")) {
    const bytes = await localReferenceBytes(user.id, String(ref.kind), String(ref.id));
    if (!bytes) return NextResponse.json({ ok: false, code: "REFERENCE_FILE_UNAVAILABLE" }, { status: 409 });
    const role = ref.role === "ENVIRONMENT_REFERENCE" ? "background" : ref.role === "PRODUCT_REFERENCE" ? "product" : "reference";
    candidates.push({ buffer: bytes, role, filename: `${role}.png`, semantic: role });
  }
  for (const item of attached.additional.filter((row) => row.semantic !== "body" && row.semantic !== "location")) {
    const file = localPublicPortraitPath(item.url, path.join(process.cwd(), "public"));
    if (!file) return NextResponse.json({ ok: false, code: "REFERENCE_FILE_UNAVAILABLE" }, { status: 409 });
    candidates.push({ buffer: await readFile(file), role: "reference", filename: `${item.semantic}.png`, semantic: item.semantic });
  }
  const additionalImages = candidates.slice(0, APPLICATION_ADDITIONAL_IMAGE_CAP);
  const sentSemantics = new Set(additionalImages.map((item) => item.semantic));
  if (attached.additional.some((item) => (item.semantic === "body" || item.semantic === "location") && !sentSemantics.has(item.semantic))) {
    return NextResponse.json({ ok: false, code: "REFERENCE_NOT_ATTACHED", missing: ["body"] }, { status: 409 });
  }
  const omitted = [
    ...ranked.omitted.map((item) => item.semantic),
    ...candidates.slice(APPLICATION_ADDITIONAL_IMAGE_CAP).map((item) => item.semantic),
  ];
  if (!fixtureOn()) {
    return NextResponse.json({ ok: false, code: "REAL_PROVIDER_NOT_AUTHORIZED" }, { status: 409 });
  }
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { centralUserId: true } });
  if (!account?.centralUserId) {
    return NextResponse.json({ ok: false, code: "CENTRAL_IDENTITY_REQUIRED" }, { status: 409 });
  }
  const imageBytes = body.imageBase64 ? Buffer.from(body.imageBase64, "base64") : portraits[0]?.bytes ?? null;
  const result = await confirmCreativeCustomerProduction({
    userId: user.id,
    centralUserId: account.centralUserId,
    presetId,
    name: body.name,
    imageBytes,
    reuseSounds: body.reuseSounds,
    generateSounds: body.generateSounds,
    includeMusic: body.includeMusic,
    reusePreparedPlate: reuseOwned || !plan.approvalRequired,
    idempotencyKey: body.idempotencyKey?.trim() || `creative-${user.id}-${presetId}-${plan.fingerprint}`,
    change: body.change,
    sourceProjectId: reuseOwned ? body.reuseSceneProjectId : body.projectId,
    pauseAfter: body.stage === "prepare" ? "image" : null,
    libraryCharacterId: portraits[0]?.characterId,
    voiceProfile: portraits[0]?.voiceProfile,
    pronunciations: portraits[0]?.pronunciations,
    additionalImages,
    referenceTrace: [...plan.trace, ...omitted.map((semantic) => ({ role: semantic, destination: "unsupported" }))],
    correctionNote: body.correctionNote,
    approvalFingerprint: plan.fingerprint,
    requestText: body.requestText,
    sourceMouth: body.sourceMouth,
    sourceAngle: body.sourceAngle,
    neutralMasterApproved: body.neutralMasterApproved,
    characterMotionPrompt: portraits.length
      ? characterMotionInstruction({
          characters: portraits.map((portrait) => ({
            id: portrait.characterId,
            name: portrait.name,
            referenceImageUrl: portrait.referenceImageUrl,
            referenceNotes: portrait.referenceNotes,
            appearanceMemory: portrait.appearanceMemory,
            defaultClothing: portrait.defaultClothing,
          })),
          productionClothing: body.productionClothing,
          requestText: body.requestText,
        })
      : undefined,
  });
  if (body.stage === "prepare") {
    await holdSceneForApproval({
      userId: user.id,
      projectId: result.projectId,
      fingerprint: plan.fingerprint,
      trace: plan.trace,
    });
    return NextResponse.json({
      ok: true,
      projectId: result.projectId,
      status: "scene_ready",
      sceneUrl: `/api/studio/creative-production/media?projectId=${result.projectId}&scene=prepared`,
      quoteHc: result.state.quoteHc,
      imageHc: plan.operations.find((row) => row.action === "image")?.hc ?? 0,
      motionHc: plan.operations.find((row) => row.action === "motion")?.hc ?? 0,
      motionStarted: false,
      testMedia: true,
      fingerprint: plan.fingerprint,
      proposedBody: attached.proposedBody,
    });
  }
  return NextResponse.json({
    ok: true,
    projectId: result.projectId,
    status: result.status,
    quoteHc: result.state.quoteHc,
    projectUrl: `/videos/${result.projectId}`,
    versionUrl: `/videos/${result.projectId}`,
    testMedia: true,
  });
}

const STEM_FILES = {
  picture: { file: "picture.mp4", type: "video/mp4" },
  voice: { file: "voice.m4a", type: "audio/mp4" },
  music: { file: "music.m4a", type: "audio/mp4" },
  sfx: { file: "sfx.m4a", type: "audio/mp4" },
  logo: { file: "logo.png", type: "image/png" },
} as const;

async function stemUrls(projectId: string): Promise<{ picture: string; voice: string; music: string; sfx?: string; logo?: string } | null> {
  if (!/^[a-z0-9-]{3,80}$/.test(projectId)) return null;
  const root = path.join(process.cwd(), ".local-media", "creative", projectId, "stems");
  const present = async (name: string) => {
    const info = await stat(path.join(root, name)).catch(() => null);
    return Boolean(info?.isFile() && info.size > 0);
  };
  if (!await present("picture.mp4") || !await present("voice.m4a") || !await present("music.m4a")) return null;
  const base = `/api/studio/creative-production/media?projectId=${encodeURIComponent(projectId)}&stem=`;
  return {
    picture: `${base}picture`,
    voice: `${base}voice`,
    music: `${base}music`,
    ...(await present("sfx.m4a") ? { sfx: `${base}sfx` } : {}),
    ...(await present("logo.png") ? { logo: `${base}logo` } : {}),
  };
}

export async function stemMediaResponse(request: Request, projectId: string, stem: string, ownerId: string): Promise<NextResponse> {
  const chosen = STEM_FILES[stem as keyof typeof STEM_FILES];
  if (!chosen || !/^[a-z0-9-]{3,80}$/.test(projectId)) return NextResponse.json({ ok: false }, { status: 400 });
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId }, select: { id: true } });
  if (!project) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const filePath = path.join(process.cwd(), ".local-media", "creative", projectId, "stems", chosen.file);
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile() || info.size < 1) return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
  const headers = new Headers({
    "Content-Type": chosen.type,
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "Content-Disposition": `inline; filename="${chosen.file}"`,
  });
  const range = byteRange(request.headers.get("range"), info.size);
  if (range === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${info.size}`);
    return new NextResponse(null, { status: 416, headers });
  }
  if (range) {
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
    headers.set("Content-Length", String(range.end - range.start + 1));
    const stream = createReadStream(filePath, { start: range.start, end: range.end });
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, { status: 206, headers });
  }
  headers.set("Content-Length", String(info.size));
  return new NextResponse(Readable.toWeb(createReadStream(filePath)) as ReadableStream, { headers });
}

export async function mediaResponse(request: Request, projectId: string, version: number, ownerId: string): Promise<NextResponse> {
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId },
    include: { renderVersions: true },
  });
  const row = project?.renderVersions.find((item) => item.renderVersionNumber === version);
  const state = project?.studioHandoffJson as { creativeProduction?: { versions?: Array<{ number: number; path: string; cleanPath?: string; creditPath?: string }> } } | null;
  const stored = state?.creativeProduction?.versions?.find((item) => item.number === version);
  const url = new URL(request.url);
  const assetId = row?.finalVideoUrl?.match(/^\/api\/studio\/library\/media\/([a-zA-Z0-9_-]+)$/)?.[1];
  if (assetId && row?.status === "completed" && project) {
    if (url.searchParams.has("clean") || url.searchParams.has("poster")) return new NextResponse(null, { status: 404 });
    const { GET } = await import("@/app/api/studio/library/media/[assetId]/route");
    const headers = new Headers(request.headers);
    headers.set("accept", "video/mp4");
    const output = await GET(new Request(request.url, { headers }), { params: Promise.resolve({ assetId }) });
    if (output.ok) output.headers.set("Content-Disposition", contentDispositionHeader(
      url.searchParams.get("download") === "1" ? "attachment" : "inline",
      studioProductionDownloadName({ title: project.title, version, variant: "montage" })));
    return output;
  }
  const clean = url.searchParams.get("clean") === "1";
  const credit = url.searchParams.get("credit") === "1";
  const filePath = clean ? stored?.cleanPath || null : credit ? stored?.creditPath || stored?.path : stored?.path;
  if (url.searchParams.get("poster") === "1" && project && version) {
    const posterPath = path.join(process.cwd(), ".local-media", "posters", `${projectId}-v${version}.jpg`);
    const poster = await stat(posterPath).catch(() => null);
    if (poster?.isFile()) {
      const bytes = await readFile(posterPath);
      return new NextResponse(new Uint8Array(bytes), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" } });
    }
    const remotePoster = typeof (project.studioHandoffJson as { importedPosterUrl?: string } | null)?.importedPosterUrl === "string"
      ? (project.studioHandoffJson as { importedPosterUrl?: string }).importedPosterUrl
      : null;
    if (remotePoster?.startsWith("/api/studio/live-local-media/")) {
      const { readLiveLocalMedia } = await import("@/server/studio/live-local-media");
      const media = await readLiveLocalMedia(remotePoster).catch(() => null);
      if (!media) return NextResponse.json({ ok: false, code: "POSTER_MISSING" }, { status: 404 });
      return new NextResponse(new Uint8Array(media.bytes), { headers: { "Content-Type": media.contentType, "Cache-Control": "private, max-age=3600" } });
    }
    if (remotePoster?.startsWith("https://")) {
      const { isBlobStorageUrl } = await import("@/lib/studio-media-classification");
      if (!isBlobStorageUrl(remotePoster)) {
        return NextResponse.json({ ok: false, code: "POSTER_MISSING" }, { status: 404 });
      }
      const { fetchStudioBlob } = await import("@/lib/vercel-blob-config");
      const upstream = await fetchStudioBlob(remotePoster);
      if (!upstream.ok) return NextResponse.json({ ok: false, code: "POSTER_MISSING" }, { status: 404 });
      return new NextResponse(upstream.body, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json({ ok: false, code: "POSTER_MISSING" }, { status: 404 });
  }
  const snapshot = row?.settingsSnapshot && typeof row.settingsSnapshot === "object" && !Array.isArray(row.settingsSnapshot)
    ? row.settingsSnapshot as { liveMasterUrl?: string; importedMasterUrl?: string; brandedUrl?: string; fullUrl?: string; standaloneUrl?: string; tiktokExportUrl?: string }
    : null;
  const choice = row ? readStoredBrandingChoice(row.settingsSnapshot, projectId, row.id) : null;
  if (clean && choice && !customerMayDownloadClean(choice)) {
    return NextResponse.json({ ok: false, code: "CLEAN_DOWNLOAD_REQUIRES_UPGRADE" }, { status: 403 });
  }
  const cleanRemote = typeof snapshot?.standaloneUrl === "string" && snapshot.standaloneUrl.startsWith("https://")
    ? snapshot.standaloneUrl
    : typeof snapshot?.tiktokExportUrl === "string" && snapshot.tiktokExportUrl.startsWith("https://")
      ? snapshot.tiktokExportUrl
      : typeof snapshot?.importedMasterUrl === "string" && snapshot.importedMasterUrl.startsWith("https://")
        ? snapshot.importedMasterUrl
        : typeof (project?.studioHandoffJson as { importedMasterUrl?: string } | null)?.importedMasterUrl === "string"
          ? (project?.studioHandoffJson as { importedMasterUrl?: string }).importedMasterUrl
          : null;
  const fullRemote = typeof snapshot?.fullUrl === "string" && snapshot.fullUrl.startsWith("https://")
    ? snapshot.fullUrl
    : typeof snapshot?.liveMasterUrl === "string" && snapshot.liveMasterUrl.startsWith("https://")
      ? snapshot.liveMasterUrl
      : null;
  const brandedRemote = typeof snapshot?.brandedUrl === "string" && snapshot.brandedUrl.startsWith("https://")
    ? snapshot.brandedUrl
    : typeof (project?.studioHandoffJson as { liveProduction?: { brandedUrl?: string } } | null)?.liveProduction?.brandedUrl === "string"
      ? (project?.studioHandoffJson as { liveProduction?: { brandedUrl?: string } }).liveProduction?.brandedUrl ?? null
      : null;
  const localLive = (value: unknown): string | null => typeof value === "string" && value.startsWith("/api/studio/live-local-media/") ? value : null;
  const remoteUrl = clean
    ? cleanRemote || localLive(snapshot?.standaloneUrl) || localLive(snapshot?.tiktokExportUrl) || localLive(snapshot?.importedMasterUrl)
    : fullRemote || brandedRemote || cleanRemote
      || localLive(snapshot?.fullUrl) || localLive(snapshot?.liveMasterUrl) || localLive(snapshot?.brandedUrl) || localLive(snapshot?.standaloneUrl)
      || (typeof row?.finalVideoUrl === "string" && row.finalVideoUrl.startsWith("https://") ? row.finalVideoUrl : null);
  if ((!row || row.status !== "completed" || !filePath) && remoteUrl && row?.status === "completed") {
    if (remoteUrl.startsWith("/api/studio/live-local-media/")) {
      const { readLiveLocalMedia } = await import("@/server/studio/live-local-media");
      const media = await readLiveLocalMedia(remoteUrl).catch(() => null);
      if (!media) return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
      return new NextResponse(new Uint8Array(media.bytes), {
        headers: {
          "Content-Type": "video/mp4",
          "Cache-Control": "private, no-store",
          "Accept-Ranges": "bytes",
          "Content-Length": String(media.bytes.length),
          "Content-Disposition": contentDispositionHeader(url.searchParams.get("download") === "1" ? "attachment" : "inline", studioProductionDownloadName({ title: project?.title, version })),
        },
      });
    }
    const { fetchStudioBlob } = await import("@/lib/vercel-blob-config");
    const upstream = await fetchStudioBlob(remoteUrl, request.headers.get("range"));
    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
    }
    const headers = new Headers({
      "Content-Type": "video/mp4",
      "Cache-Control": "private, no-store",
      "Accept-Ranges": "bytes",
      "Content-Disposition": contentDispositionHeader(url.searchParams.get("download") === "1" ? "attachment" : "inline", studioProductionDownloadName({ title: project?.title, version })),
    });
    const length = upstream.headers.get("content-length");
    const contentRange = upstream.headers.get("content-range");
    if (length) headers.set("Content-Length", length);
    if (contentRange) headers.set("Content-Range", contentRange);
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  }
  if (!row || row.status !== "completed" || !filePath) {
    return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  }
  if (clean && !customerMayDownloadClean(readStoredBrandingChoice(row.settingsSnapshot, projectId, row.id))) {
    return NextResponse.json({ ok: false, code: "CLEAN_DOWNLOAD_REQUIRES_UPGRADE" }, { status: 403 });
  }
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile() || info.size < 1) {
    return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
  }
  const download = url.searchParams.get("download") === "1";
  const headers = new Headers({
    "Content-Type": "video/mp4",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "Content-Disposition": contentDispositionHeader(download ? "attachment" : "inline", studioProductionDownloadName({ title: project?.title, version, variant: clean ? "zonder-vermelding" : credit ? "credit" : null })),
  });
  const range = byteRange(request.headers.get("range"), info.size);
  if (range === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${info.size}`);
    return new NextResponse(null, { status: 416, headers });
  }
  if (range) {
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
    headers.set("Content-Length", String(range.end - range.start + 1));
    const stream = createReadStream(filePath, { start: range.start, end: range.end });
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, { status: 206, headers });
  }
  headers.set("Content-Length", String(info.size));
  const stream = createReadStream(filePath);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, { headers });
}

const LIBRARY_ASSETS = {
  srt: { type: "application/x-subrip", file: "ondertiteling.srt" },
  audio: { type: "audio/mp4", file: "audiomaster.m4a" },
  dialogue: { type: "audio/mp4", file: "dialoog.m4a" },
  commercial: { type: "audio/mp4", file: "commercial.m4a" },
  subtitled: { type: "video/mp4", file: "ondertiteld.mp4" },
  sfx: { type: "audio/mp4", file: "geluidseffecten.m4a" },
  standalone: { type: "video/mp4", file: "standalone.mp4" },
  tiktok: { type: "video/mp4", file: "tiktok.mp4" },
  full: { type: "video/mp4", file: "volledig.mp4" },
  branded: { type: "video/mp4", file: "met-studiobalk.mp4" },
  mobile: { type: "video/mp4", file: "mobiel.mp4" },
  archive: { type: "video/mp4", file: "master.mp4" },
  nomusic: { type: "video/mp4", file: "zonder-muziek.mp4" },
  last10: { type: "video/mp4", file: "laatste-10-seconden.mp4" },
  endcard: { type: "image/jpeg", file: "eindkaart.jpg" },
} as const;

function httpsUrl(value: unknown): string | null {
  return typeof value === "string" && (value.startsWith("https://") || value.startsWith("/api/studio/live-local-media/")) ? value : null;
}

function libraryAssetLinks(projectId: string, version: number, handoff: unknown, snapshot: unknown) {
  const live = handoff && typeof handoff === "object" ? (handoff as { liveProduction?: Record<string, unknown> }).liveProduction : null;
  const stored = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) ? snapshot as Record<string, unknown> : {};
  const source = { ...(handoff && typeof handoff === "object" ? handoff as Record<string, unknown> : {}), ...(live ?? {}), ...stored };
  const base = `/api/studio/creative-production/media?projectId=${encodeURIComponent(projectId)}&version=${version}`;
  return {
    srt: httpsUrl(source.srtUrl) ? `${base}&asset=srt` : null,
    audio: httpsUrl(source.audioMasterUrl) ? `${base}&asset=audio` : null,
    dialogue: httpsUrl(source.dialogueStemUrl) ? `${base}&asset=dialogue` : null,
    commercial: httpsUrl(source.commercialStemUrl) ? `${base}&asset=commercial` : null,
    subtitled: httpsUrl(source.subtitledUrl) ? `${base}&asset=subtitled` : null,
    sfx: httpsUrl(source.sfxStemUrl) ? `${base}&asset=sfx` : null,
    standalone: httpsUrl(source.standaloneUrl) ? `${base}&asset=standalone` : null,
    tiktok: httpsUrl(source.tiktokExportUrl) ? `${base}&asset=tiktok` : null,
    full: httpsUrl(source.fullUrl) ? `${base}&asset=full` : null,
    branded: httpsUrl(source.brandedUrl) ? `${base}&asset=branded` : null,
    mobile: httpsUrl(source.mobileUrl) ? `${base}&asset=mobile` : null,
    archive: httpsUrl(source.archiveUrl) ? `${base}&asset=archive` : null,
    nomusic: httpsUrl(source.noMusicUrl) ? `${base}&asset=nomusic` : null,
    last10: httpsUrl(source.last10Url) ? `${base}&asset=last10` : null,
    endcard: httpsUrl(source.endCardUrl) ? `${base}&asset=endcard` : null,
    clean: `${base}&clean=1`,
  };
}

export async function assetMediaResponse(request: Request, projectId: string, version: number, asset: string, ownerId: string): Promise<NextResponse> {
  const chosen = LIBRARY_ASSETS[asset as keyof typeof LIBRARY_ASSETS];
  if (!chosen) return NextResponse.json({ ok: false }, { status: 400 });
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId },
    include: { renderVersions: true },
  });
  if (!project) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const row = project.renderVersions.find((item) => item.renderVersionNumber === version);
  const live = (project.studioHandoffJson as { liveProduction?: Record<string, unknown> } | null)?.liveProduction;
  const stored = row?.settingsSnapshot && typeof row.settingsSnapshot === "object" && !Array.isArray(row.settingsSnapshot)
    ? row.settingsSnapshot as Record<string, unknown>
    : {};
  const handoff = project.studioHandoffJson && typeof project.studioHandoffJson === "object" ? project.studioHandoffJson as Record<string, unknown> : {};
  const source = { ...handoff, ...(live ?? {}), ...stored };
  const remote = asset === "srt" ? httpsUrl(source.srtUrl)
    : asset === "audio" ? httpsUrl(source.audioMasterUrl)
      : asset === "dialogue" ? httpsUrl(source.dialogueStemUrl)
        : asset === "commercial" ? httpsUrl(source.commercialStemUrl)
          : asset === "sfx" ? httpsUrl(source.sfxStemUrl)
            : asset === "standalone" ? httpsUrl(source.standaloneUrl)
              : asset === "tiktok" ? httpsUrl(source.tiktokExportUrl)
                : asset === "full" ? httpsUrl(source.fullUrl)
                  : asset === "branded" ? httpsUrl(source.brandedUrl)
                    : asset === "mobile" ? httpsUrl(source.mobileUrl)
                      : asset === "archive" ? httpsUrl(source.archiveUrl)
                        : asset === "nomusic" ? httpsUrl(source.noMusicUrl)
                          : asset === "last10" ? httpsUrl(source.last10Url)
                            : asset === "endcard" ? httpsUrl(source.endCardUrl)
                              : httpsUrl(source.subtitledUrl);
  if (!remote) return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
  if (remote.startsWith("/api/studio/live-local-media/")) {
    const { readLiveLocalMedia } = await import("@/server/studio/live-local-media");
    const media = await readLiveLocalMedia(remote).catch(() => null);
    if (!media) return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
    return new NextResponse(new Uint8Array(media.bytes), {
      headers: {
        "Content-Type": chosen.type,
        "Cache-Control": "private, no-store",
        "Content-Length": String(media.bytes.length),
        "Content-Disposition": `${new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${chosen.file}"`,
      },
    });
  }
  const { fetchStudioBlob } = await import("@/lib/vercel-blob-config");
  const upstream = await fetchStudioBlob(remote, request.headers.get("range"));
  if (!upstream.ok && upstream.status !== 206) return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
  const headers = new Headers({
    "Content-Type": chosen.type,
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "Content-Disposition": `${new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${chosen.file}"`,
  });
  const length = upstream.headers.get("content-length");
  const contentRange = upstream.headers.get("content-range");
  if (length) headers.set("Content-Length", length);
  if (contentRange) headers.set("Content-Range", contentRange);
  return new NextResponse(upstream.body, { status: upstream.status, headers });
}

export async function sceneMediaResponse(projectId: string, ownerId: string): Promise<NextResponse> {
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId } });
  const state = project?.studioHandoffJson as { creativeProduction?: { preparedImagePath?: string } } | null;
  const filePath = state?.creativeProduction?.preparedImagePath;
  const info = filePath ? await stat(filePath).catch(() => null) : null;
  if (!filePath || !info?.isFile()) return NextResponse.json({ ok: false, code: "MEDIA_FILE_MISSING" }, { status: 404 });
  const stream = createReadStream(filePath);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
}
