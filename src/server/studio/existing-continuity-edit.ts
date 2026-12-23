/**
 * Zero-HC edit of media already stored on the project.
 * Creates a non-default preview version. Does not call a provider
 * and does not replace the current production version.
 */

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { interpretCustomerProductionRequest } from "@/lib/studio-motion-route";
import { resolveFfmpegForTextOverlay, runFfmpegCapture } from "@/lib/video-ffmpeg-capability";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";

export type ContinuityEditResult = {
  ok: boolean;
  code: string;
  providerCalls: 0;
  creditsConsumed: 0;
  estimatedHc?: number;
  missing?: string[];
  customerSummary?: string;
  projectId?: string;
  exportUrl?: string;
  playbackHref?: string;
  editorHref?: string;
  version?: number;
  already?: boolean;
};

function durationSeconds(ffmpegOutput: string): number | null {
  const match = ffmpegOutput.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export async function executeExistingContinuityEdit(input: {
  userId: string;
  projectId: string;
  prompt: string;
}): Promise<ContinuityEditResult> {
  const request = interpretCustomerProductionRequest(input.prompt);
  if (!request) {
    return { ok: false, code: "NOT_CONTINUITY_EDIT", providerCalls: 0, creditsConsumed: 0 };
  }
  if (!request.execute) {
    return {
      ok: true,
      code: "QUOTE_ONLY",
      providerCalls: 0,
      creditsConsumed: 0,
      estimatedHc: request.estimatedHc,
      missing: request.missing,
      customerSummary: request.summary,
      projectId: input.projectId,
    };
  }

  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.userId },
    select: { id: true, studioHandoffJson: true },
  });
  if (!project) {
    return { ok: false, code: "PROJECT_NOT_FOUND", providerCalls: 0, creditsConsumed: 0 };
  }
  const handoff =
    project.studioHandoffJson && typeof project.studioHandoffJson === "object"
      ? (project.studioHandoffJson as Record<string, unknown>)
      : {};
  const dialogue = handoff.directedDialogue as
    | { motionUrl?: string; proofCheffIsolateUrl?: string; pronunciationUrl?: string }
    | undefined;
  const wideUrl = dialogue?.motionUrl?.trim() || "";
  const closeUrl = dialogue?.proofCheffIsolateUrl?.trim() || "";
  const voiceUrl = dialogue?.pronunciationUrl?.trim() || "";
  if (!wideUrl.startsWith("http") || !closeUrl.startsWith("http") || !voiceUrl.startsWith("http")) {
    return {
      ok: false,
      code: "ASSETS_MISSING",
      providerCalls: 0,
      creditsConsumed: 0,
      customerSummary: "De bestaande tuinclip, close-up of stem ontbreekt. Er is niets gegenereerd.",
      projectId: project.id,
    };
  }

  const lead = request.leadSeconds;
  const note = `Voice lead ${lead.toFixed(2)}s`;
  const existingVersion = await prisma.projectRenderVersion.findFirst({
    where: { projectId: project.id, versionNote: note, status: "completed" },
    select: { renderVersionNumber: true, finalVideoUrl: true, isDefault: true },
  });
  if (existingVersion?.finalVideoUrl) {
    return {
      ok: true,
      code: "EXPORT_READY",
      already: true,
      providerCalls: 0,
      creditsConsumed: 0,
      estimatedHc: 0,
      customerSummary: request.summary,
      projectId: project.id,
      exportUrl: existingVersion.finalVideoUrl,
      playbackHref: `/videos/${project.id}`,
      editorHref: `/videos/${project.id}/edit-version`,
      version: existingVersion.renderVersionNumber,
    };
  }

  const source = await prisma.projectRenderVersion.findFirst({
    where: { projectId: project.id, isDefault: true },
    orderBy: { renderVersionNumber: "desc" },
  });
  if (!source) {
    return { ok: false, code: "VERSION_REQUIRED", providerCalls: 0, creditsConsumed: 0 };
  }

  const workDir = path.join(os.tmpdir(), `hc-continuity-${randomUUID()}`);
  await mkdir(workDir, { recursive: true });
  try {
    const widePath = path.join(workDir, "wide.mp4");
    const closePath = path.join(workDir, "close.mp4");
    const voicePath = path.join(workDir, "voice.mp3");
    for (const row of [
      { url: wideUrl, dest: widePath },
      { url: closeUrl, dest: closePath },
      { url: voiceUrl, dest: voicePath },
    ]) {
      const response = await downloadStudioMedia(row.url);
      if (!response.ok) {
        return { ok: false, code: "ASSET_UNREADABLE", providerCalls: 0, creditsConsumed: 0 };
      }
      await writeFile(row.dest, Buffer.from(await response.arrayBuffer()));
    }
    const ffmpeg = await resolveFfmpegForTextOverlay();
    const probed = await runFfmpegCapture(ffmpeg, ["-i", closePath], { timeoutMs: 20_000 });
    const closeSeconds = durationSeconds(probed.output) ?? 2.4;
    const delayMs = Math.max(0, Math.round((2 - lead) * 1000));
    const outputPath = path.join(workDir, "edit.mp4");
    const scale = "scale=782:1174:force_original_aspect_ratio=increase,crop=782:1174,fps=24,setsar=1";
    const rendered = await runFfmpegCapture(
      ffmpeg,
      [
        "-y",
        "-t",
        "2",
        "-i",
        widePath,
        "-i",
        closePath,
        "-i",
        voicePath,
        "-filter_complex",
        `[0:v]${scale}[v0];[1:v]${scale}[v1];[v0][v1]concat=n=2:v=1:a=0[v];[2:a]adelay=${delayMs}|${delayMs},apad[a]`,
        "-map",
        "[v]",
        "-map",
        "[a]",
        "-t",
        (2 + closeSeconds).toFixed(3),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-movflags",
        "+faststart",
        outputPath,
      ],
      { timeoutMs: 180_000 }
    );
    if (rendered.code !== 0) {
      return { ok: false, code: "EDIT_FAILED", providerCalls: 0, creditsConsumed: 0 };
    }
    const bytes = await readFile(outputPath);
    const nextNumber =
      (await prisma.projectRenderVersion.aggregate({
        where: { projectId: project.id },
        _max: { renderVersionNumber: true },
      }))._max.renderVersionNumber ?? 0;
    const uploaded = await persistQuotaCheckedBlob(input.userId, {
      pathname: `studio/${input.userId}/comedy/${project.id}/continuity-edit-v${nextNumber + 1}.mp4`,
      body: bytes,
      contentType: "video/mp4",
      allowOverwrite: false,
      context: { projectId: project.id, uploadTarget: "continuity-edit", provider: "existing-media" },
    });
    const created = await prisma.projectRenderVersion.create({
      data: {
        project: { connect: { id: project.id } },
        renderVersionNumber: nextNumber + 1,
        kind: "initial",
        status: "completed",
        sourceImageSetId: source.sourceImageSetId,
        createdFromRenderId: source.id,
        versionNote: note,
        isDefault: false,
        promptSnapshot: (source.promptSnapshot ?? {}) as Prisma.InputJsonValue,
        storyboardSnapshot: (source.storyboardSnapshot ?? {}) as Prisma.InputJsonValue,
        settingsSnapshot: (source.settingsSnapshot ?? {}) as Prisma.InputJsonValue,
        segmentSnapshot: (source.segmentSnapshot ?? {}) as Prisma.InputJsonValue,
        finalVideoUrl: uploaded.url,
        completedAt: new Date(),
      },
      select: { renderVersionNumber: true, isDefault: true },
    });
    await prisma.animationProject.update({
      where: { id: project.id },
      data: {
        studioHandoffJson: {
          ...handoff,
          continuityEdit: { leadSeconds: lead, version: created.renderVersionNumber, providerCalls: 0 },
        } as Prisma.InputJsonValue,
      },
    });
    const current = await prisma.projectRenderVersion.findFirst({
      where: { projectId: project.id, isDefault: true },
      select: { id: true },
    });
    if (current?.id !== source.id) {
      await prisma.projectRenderVersion.updateMany({
        where: { projectId: project.id, id: { not: source.id } },
        data: { isDefault: false },
      });
      await prisma.projectRenderVersion.update({ where: { id: source.id }, data: { isDefault: true } });
    }
    return {
      ok: true,
      code: "EXPORT_READY",
      providerCalls: 0,
      creditsConsumed: 0,
      estimatedHc: 0,
      customerSummary: request.summary,
      projectId: project.id,
      exportUrl: uploaded.url,
      playbackHref: `/videos/${project.id}`,
      editorHref: `/videos/${project.id}/edit-version`,
      version: created.renderVersionNumber,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
