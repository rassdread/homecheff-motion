import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { requestWorkerReuseMedia } from "@/lib/video-worker-client";
import {
  isReuseFollowUp,
  productionKeyOwnedBy,
  readReuseMediaAdjustment,
  REUSE_DEFAULT_END_CARD_SECONDS,
  REUSE_DEFAULT_MUSIC_VOLUME,
  requestsExistingMediaOnly,
  reuseEndCardText,
  reuseRouteError,
  reuseSubtitleText,
} from "@/lib/studio-reuse-media-request";
import {
  applyReuseAdjustment,
  executeReuseMediaProduction,
  readReuseMediaSettings,
  type ReuseMediaSettings,
} from "@/server/studio/reuse-media-production";
import { prisma } from "@/lib/prisma";

export const maxDuration = 300;

type ReuseBody = {
  prompt?: string;
  projectId?: string;
  imageKeys?: string[];
  voiceKey?: string | null;
  musicKey?: string | null;
  subtitleText?: string | null;
};

function statusFor(code: string): number {
  if (code === "ASSET_NOT_OWNED" || code === "PROJECT_NOT_FOUND") return 403;
  if (
    code === "MISSING_MEDIA" ||
    code === "NOT_REUSE" ||
    code === "MISSING_VOICE" ||
    code === "MISSING_MUSIC" ||
    code === "MIXED_VISUALS" ||
    code === "SUBTITLES_MISSING" ||
    code === "SUBTITLES_NEED_TEXT"
  ) {
    return 422;
  }
  if (code === "WORKER_TIMELINE_NOT_DEPLOYED" || code === "SUBTITLES_UNAVAILABLE") return 503;
  return 500;
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;

  let body: ReuseBody;
  try {
    body = (await request.json()) as ReuseBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const prompt = body.prompt?.trim() ?? "";
  const projectId = body.projectId?.trim() || null;
  const followUp = Boolean(projectId) && (requestsExistingMediaOnly(prompt) || isReuseFollowUp(prompt));
  if (!prompt || (!requestsExistingMediaOnly(prompt) && !followUp)) {
    return NextResponse.json(
      { ok: false, code: "NOT_REUSE", error: "This route only assembles existing media." },
      { status: 422 }
    );
  }

  let settings: ReuseMediaSettings | null = null;
  if (projectId) {
    const project = await prisma.animationProject.findFirst({
      where: { id: projectId, ownerId: user.id },
      select: { studioHandoffJson: true },
    });
    if (!project) {
      return NextResponse.json({ ok: false, code: "PROJECT_NOT_FOUND" }, { status: 403 });
    }
    const stored = readReuseMediaSettings(project.studioHandoffJson);
    if (!stored) {
      return NextResponse.json({ ok: false, code: "MISSING_MEDIA" }, { status: 422 });
    }
    settings = applyReuseAdjustment(stored, readReuseMediaAdjustment(prompt, stored));
  } else {
    const imageKeys = (body.imageKeys ?? []).map((key) => key.trim()).filter(Boolean);
    const voiceKey = body.voiceKey?.trim() || null;
    const musicKey = body.musicKey?.trim() || null;
    if (imageKeys.length === 0) {
      return NextResponse.json({ ok: false, code: "MISSING_MEDIA" }, { status: 422 });
    }
    const lower = prompt.toLowerCase();
    if ((lower.includes("stem") || lower.includes("voice")) && !voiceKey) {
      return NextResponse.json({ ok: false, code: "MISSING_VOICE" }, { status: 422 });
    }
    if ((lower.includes("muziek") || lower.includes("music")) && !musicKey) {
      return NextResponse.json({ ok: false, code: "MISSING_MUSIC" }, { status: 422 });
    }
    const adjustment = readReuseMediaAdjustment(prompt);
    settings = {
      imageKeys,
      voiceKey,
      musicKey,
      subtitleText: body.subtitleText?.trim() || reuseSubtitleText(prompt),
      endCardText: reuseEndCardText(prompt),
      musicVolume: adjustment.musicVolume ?? REUSE_DEFAULT_MUSIC_VOLUME,
      endCardSeconds: adjustment.endCardSeconds ?? REUSE_DEFAULT_END_CARD_SECONDS,
    };
  }

  const keys = [...settings.imageKeys, settings.voiceKey, settings.musicKey].filter(
    (key): key is string => Boolean(key)
  );
  if (keys.some((key) => !productionKeyOwnedBy(user.id, key))) {
    return NextResponse.json({ ok: false, code: "ASSET_NOT_OWNED" }, { status: 403 });
  }

  if (isVideoRenderWorkerMode()) {
    const worker = await requestWorkerReuseMedia({
      userId: user.id,
      prompt,
      projectId,
      settings,
    });
    if (worker.ok !== true) {
      const code = typeof worker.code === "string" ? worker.code : "WORKER_REUSE_FAILED";
      return NextResponse.json(worker, { status: statusFor(code) });
    }
    return NextResponse.json(worker);
  }

  try {
    const result = await executeReuseMediaProduction({
      userId: user.id,
      prompt,
      projectId,
      settings,
    });
    return NextResponse.json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "REUSE_FAILED";
    return NextResponse.json(reuseRouteError(code), { status: statusFor(code) });
  }
}
