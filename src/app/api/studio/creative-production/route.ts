import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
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
import { APPLICATION_ADDITIONAL_IMAGE_CAP, rankCharacterReferences } from "@/lib/studio-2-reference-selection";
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
    const mapVersion = (row: { id: string; renderVersionNumber: number; status: string; isDefault: boolean; finalVideoUrl: string | null; versionNote: string | null }) => ({
      id: row.id,
      number: row.renderVersionNumber,
      status: row.status,
      isDefault: row.isDefault,
      url: row.finalVideoUrl,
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
    return NextResponse.json({
      ok: true,
      projectId: project.id,
      status: project.status,
      title: project.title,
      sourceProjectId: project.sourceProjectId,
      versions: project.renderVersions.map(mapVersion),
      earlierVersions: source?.renderVersions.map(mapVersion) ?? [],
      family: familyRows.map((row) => ({
        projectId: row.id,
        title: row.title,
        status: row.status,
        versions: row.renderVersions.map(mapVersion),
      })),
      presetId: project.userPrompt?.startsWith("creative-preset:") ? project.userPrompt.slice("creative-preset:".length) : null,
      sceneDecision: (project.studioHandoffJson as { creativeProduction?: { sceneDecision?: string; approvalFingerprint?: string } } | null)?.creativeProduction?.sceneDecision ?? null,
      fingerprint: (project.studioHandoffJson as { creativeProduction?: { approvalFingerprint?: string } } | null)?.creativeProduction?.approvalFingerprint ?? null,
      sceneUrl: (project.studioHandoffJson as { creativeProduction?: { preparedImagePath?: string } } | null)?.creativeProduction?.preparedImagePath
        ? `/api/studio/creative-production/media?projectId=${project.id}&scene=prepared`
        : null,
    });
  }
  const projects = await prisma.animationProject.findMany({
    where: { ownerId: user.id, userPrompt: { startsWith: "creative-preset:" } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      status: true,
      sourceProjectId: true,
      updatedAt: true,
      instantOutputDurationSeconds: true,
      studioHandoffJson: true,
      renderVersions: {
        orderBy: { renderVersionNumber: "desc" },
        take: 1,
        select: { finalVideoUrl: true },
      },
    },
  });
  return NextResponse.json({
    ok: true,
    projects: projects.map((project) => {
      const handoff = project.studioHandoffJson as { creativeProduction?: { preparedImagePath?: string; sceneDecision?: string } } | null;
      const scene = handoff?.creativeProduction?.preparedImagePath
        ? `/api/studio/creative-production/media?projectId=${project.id}&scene=prepared`
        : null;
      const video = project.renderVersions[0]?.finalVideoUrl ?? null;
      return {
        id: project.id,
        title: project.title,
        status: project.status,
        sourceProjectId: project.sourceProjectId,
        updatedAt: project.updatedAt.toISOString(),
        durationSeconds: project.instantOutputDurationSeconds,
        sceneDecision: handoff?.creativeProduction?.sceneDecision ?? null,
        previewUrl: scene ?? video,
        previewKind: scene ? "image" : video ? "video" : null,
      };
    }),
  });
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
    const requestedEmail = typeof body.email === "string" ? body.email : "";
    const email = requestedEmail === "phase4f2b3-customer@localhost.test"
      ? requestedEmail
      : "phase4d1-customer@localhost.test";
    const existing = await prisma.user.findUnique({ where: { email } });
    const user = existing ?? await prisma.user.create({
      data: {
        email,
        role: "user",
        isActive: true,
        centralUserId: email === "phase4f2b3-customer@localhost.test" ? "local-phase4f2b3-customer" : "local-phase4d1-customer",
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
    intent: presetId === "score_goal" || presetId === "red_carpet_moment" ? "full_body" : "product",
    maxAdditional: APPLICATION_ADDITIONAL_IMAGE_CAP,
  });
  const candidates: Array<OpenAiImageEditReferenceImage & { semantic: string }> = [];
  for (const ref of persisted.filter((row) => row.kind !== "character")) {
    const bytes = await localReferenceBytes(user.id, String(ref.kind), String(ref.id));
    if (!bytes) return NextResponse.json({ ok: false, code: "REFERENCE_FILE_UNAVAILABLE" }, { status: 409 });
    const role = ref.role === "ENVIRONMENT_REFERENCE" ? "background" : ref.role === "PRODUCT_REFERENCE" ? "product" : "reference";
    candidates.push({ buffer: bytes, role, filename: `${role}.png`, semantic: role });
  }
  for (const item of ranked.kept) {
    const file = localPublicPortraitPath(item.url, path.join(process.cwd(), "public"));
    if (!file) return NextResponse.json({ ok: false, code: "REFERENCE_FILE_UNAVAILABLE" }, { status: 409 });
    const bytes = await readFile(file);
    candidates.push({ buffer: bytes, role: "reference", filename: `${item.semantic}.png`, semantic: item.semantic });
  }
  const additionalImages = candidates.slice(0, APPLICATION_ADDITIONAL_IMAGE_CAP);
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

export async function mediaResponse(projectId: string, version: number, ownerId: string): Promise<NextResponse> {
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId },
    include: { renderVersions: true },
  });
  const row = project?.renderVersions.find((item) => item.renderVersionNumber === version);
  const state = project?.studioHandoffJson as { creativeProduction?: { versions?: Array<{ number: number; path: string }> } } | null;
  const filePath = state?.creativeProduction?.versions?.find((item) => item.number === version)?.path;
  if (!row || row.status !== "completed" || !filePath) {
    return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  }
  const stream = createReadStream(filePath);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    headers: { "Content-Type": "video/mp4" },
  });
}

export async function sceneMediaResponse(projectId: string, ownerId: string): Promise<NextResponse> {
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId } });
  const state = project?.studioHandoffJson as { creativeProduction?: { preparedImagePath?: string } } | null;
  const filePath = state?.creativeProduction?.preparedImagePath;
  if (!filePath) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const stream = createReadStream(filePath);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
}
