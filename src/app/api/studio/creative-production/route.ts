import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import { createSession, hashPassword } from "@/server/auth/session";
import {
  confirmCreativeCustomerProduction,
  quoteCreativeCustomerProduction,
  resumeCreativeCustomerProduction,
} from "@/server/studio/creative-customer-production";
import { readOwnedCharacterPortrait } from "@/server/studio-library/character-portrait";
import { customerOwnsLibraryReference } from "@/server/studio-library/library-selection-guard";
import { isPersistedLibraryId, type LibraryItemKind } from "@/lib/studio-2-library";
import { characterMotionInstruction } from "@/lib/studio-2-character-motion";

export const maxDuration = 300;

function fixtureOn(): boolean {
  return process.env.HC_LOCAL_CREATIVE_FIXTURE === "1";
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
    });
  }
  const projects = await prisma.animationProject.findMany({
    where: { ownerId: user.id, userPrompt: { startsWith: "creative-preset:" } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, title: true, status: true, sourceProjectId: true, createdAt: true },
  });
  return NextResponse.json({ ok: true, projects });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    stage?: string;
    presetId?: string;
    name?: string;
    imageBase64?: string;
    reuseSounds?: boolean;
    generateSounds?: boolean;
    includeMusic?: boolean;
    reusePreparedPlate?: boolean;
    references?: Array<{ kind?: string; id?: string }>;
    idempotencyKey?: string;
    confirmed?: boolean;
    projectId?: string;
    change?: "name" | "music" | "background" | "volume" | null;
    productionClothing?: string;
  } | null;
  if (!body) return NextResponse.json({ ok: false, code: "INVALID_JSON" }, { status: 400 });

  if (body.stage === "local-session") {
    if (!fixtureOn()) return NextResponse.json({ ok: false }, { status: 404 });
    const email = "phase4d1-customer@localhost.test";
    const existing = await prisma.user.findUnique({ where: { email } });
    const user = existing ?? await prisma.user.create({
      data: {
        email,
        role: "user",
        isActive: true,
        centralUserId: "local-phase4d1-customer",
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
  if (body.stage === "quote") {
    return NextResponse.json({
      ok: true,
      quote: quoteCreativeCustomerProduction({
        presetId,
        hasPortrait: Boolean(body.imageBase64),
        name: body.name,
        reusePreparedPlate: body.reusePreparedPlate,
        reuseSounds: body.reuseSounds,
        generateSounds: body.generateSounds,
        includeMusic: body.includeMusic,
        change: body.change,
      }),
      simulatedProviders: fixtureOn(),
    });
  }
  if (body.stage === "resume") {
    const row = await prisma.user.findUnique({ where: { id: user.id }, select: { centralUserId: true } });
    if (!row?.centralUserId || !body.projectId) {
      return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
    }
    const resumed = await resumeCreativeCustomerProduction({
      userId: user.id,
      centralUserId: row.centralUserId,
      projectId: body.projectId,
    });
    return NextResponse.json({ ok: true, ...resumed, state: { ...resumed.state, versions: resumed.state.versions } });
  }
  if (body.confirmed !== true) {
    return NextResponse.json({ ok: false, code: "CONFIRMATION_REQUIRED" }, { status: 409 });
  }
  const persisted = references.filter((ref) => isPersistedLibraryId(typeof ref.id === "string" ? ref.id : ""));
  const characterRefs = persisted.filter((ref) => ref.kind === "character");
  const otherRefs = persisted.filter((ref) => ref.kind !== "character");
  if (otherRefs.length > 0 || characterRefs.length > 1) {
    return NextResponse.json({ ok: false, code: "LIBRARY_REFERENCE_NOT_READY" }, { status: 409 });
  }
  const portrait = characterRefs[0]
    ? await readOwnedCharacterPortrait(user.id, String(characterRefs[0].id))
    : null;
  if (characterRefs[0] && !portrait) {
    return NextResponse.json({ ok: false, code: "CHARACTER_PORTRAIT_NOT_LOCAL" }, { status: 409 });
  }
  if (!fixtureOn()) {
    return NextResponse.json({ ok: false, code: "REAL_PROVIDER_NOT_AUTHORIZED" }, { status: 409 });
  }
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { centralUserId: true } });
  if (!account?.centralUserId) {
    return NextResponse.json({ ok: false, code: "CENTRAL_IDENTITY_REQUIRED" }, { status: 409 });
  }
  const imageBytes = body.imageBase64 ? Buffer.from(body.imageBase64, "base64") : portrait?.bytes ?? null;
  const result = await confirmCreativeCustomerProduction({
    userId: user.id,
    centralUserId: account.centralUserId,
    presetId,
    name: body.name,
    imageBytes,
    reuseSounds: body.reuseSounds,
    generateSounds: body.generateSounds,
    includeMusic: body.includeMusic,
    reusePreparedPlate: body.reusePreparedPlate,
    idempotencyKey: body.idempotencyKey?.trim() || `creative-${user.id}-${presetId}`,
    change: body.change,
    sourceProjectId: body.projectId,
    libraryCharacterId: portrait?.characterId,
    voiceProfile: portrait?.voiceProfile,
    pronunciations: portrait?.pronunciations,
    characterMotionPrompt: portrait
      ? characterMotionInstruction({
          characters: [{
            id: portrait.characterId,
            name: portrait.name,
            referenceImageUrl: portrait.referenceImageUrl,
            referenceNotes: portrait.referenceNotes,
            appearanceMemory: portrait.appearanceMemory,
            defaultClothing: portrait.defaultClothing,
          }],
          productionClothing: body.productionClothing,
        })
      : undefined,
  });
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
  const path = state?.creativeProduction?.versions?.find((item) => item.number === version)?.path;
  if (!row || row.status !== "completed" || !path) {
    return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  }
  const stream = createReadStream(path);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    headers: { "Content-Type": "video/mp4" },
  });
}
