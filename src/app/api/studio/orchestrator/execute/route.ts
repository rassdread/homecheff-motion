import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { captureStudioActionReservation } from "@/server/studio-account/studio-credit-authorization";
import {
  allBatchesCompleted,
  lifecycleAfterBatchComplete,
  mergeProductionBatchSegments,
  nextPendingBatchIndex,
  patchBatchStatus,
  sceneIndicesForBatch,
} from "@/lib/studio-production-batch-executor";
import { PRODUCTION_TRANSACTION_HEADER } from "@/lib/studio-production-transaction";
import { persistQuotaCheckedBlob, StorageQuotaExceededError } from "@/server/studio-account/studio-storage-enforcement";
import type { HcOrchestratorState, ProductionExecutionState } from "@/types/studio-video-production";
import { assertStoryboardSceneImagesReady } from "@/server/studio/studio-scene-image-service";
import path from "node:path";
import os from "node:os";
import { mkdir, readFile } from "node:fs/promises";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { fetchWorkerVideoHealth } from "@/lib/video-worker-client";
import { rebuildInstantPremiumFinalVideo } from "@/server/instant-premium/rebuild-final-video";
import {
  assessProductionWorkerOverlay,
  finishOrchestratorWithExistingOverlay,
  prepareOrchestratorProjectFinish,
} from "@/server/studio/studio-orchestrator-finish";

export const maxDuration = 300;
import type { InstantSceneText } from "@/lib/story-overlay-templates";

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  let body: {
    action?: "advance" | "merge" | "complete" | "finish-overlay";
    orchestrator?: HcOrchestratorState;
    sceneTexts?: InstantSceneText[];
    inputVideoPath?: string;
    outputVideoPath?: string;
    durationSeconds?: number;
    width?: number;
    height?: number;
    workDir?: string;
    aspectRatio?: string;
    hcProjectId?: string;
    batchSegmentUrl?: string;
    batchIndex?: number;
    reservationId?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.action === "finish-overlay") {
    if (isVideoRenderWorkerMode()) {
      const projectId = body.hcProjectId?.trim() ?? "";
      if (!projectId) {
        return NextResponse.json({ ok: false, error: "PROJECT_REQUIRED" }, { status: 400 });
      }
      const prepared = await prepareOrchestratorProjectFinish({
        projectId,
        ownerId: user.id,
        sceneTexts: body.sceneTexts,
      });
      if (!prepared.ok) {
        return NextResponse.json(prepared, { status: 422 });
      }
      const health = await fetchWorkerVideoHealth();
      const readiness = assessProductionWorkerOverlay({
        appCommit: process.env.VERCEL_GIT_COMMIT_SHA?.trim() ?? null,
        workerCommit: health?.sourceCommitSha?.trim() ?? null,
        hasSubtitles: health?.hasSubtitles,
        hasAss: health?.hasAss,
        fontReadable: health?.fontReadable,
      });
      if (!readiness.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: readiness.code,
            services: prepared.services,
            sceneTexts: prepared.sceneTexts,
            workerCommit: health?.sourceCommitSha ?? null,
            hasSubtitles: health?.hasSubtitles ?? null,
            hasAss: health?.hasAss ?? null,
          },
          { status: 409 }
        );
      }
      const rebuild = await rebuildInstantPremiumFinalVideo(projectId);
      return NextResponse.json(
        {
          ok: rebuild.ok,
          services: [
            ...prepared.services,
            "rebuildInstantPremiumFinalVideo",
            "createPendingTextRerenderVersion",
            ...(rebuild.ok
              ? ["executeInstantPremiumMerge", "applyStorySceneTextOverlay", "buildStoryOverlayAss", "burnStoryTextOverlay"]
              : []),
          ],
          sceneTexts: prepared.sceneTexts,
          directorSuggestionCount: prepared.directorSuggestionCount,
          finalVideoUrl: rebuild.finalVideoUrl ?? null,
          code: rebuild.code ?? null,
        },
        { status: rebuild.ok ? 200 : 502 }
      );
    }
    const tmpRoot = os.tmpdir();
    const inputVideoPath = body.inputVideoPath ?? "";
    const outputVideoPath = body.outputVideoPath ?? "";
    const workDir = body.workDir ?? "";
    const pathsAreLocal = [inputVideoPath, outputVideoPath, workDir].every((value) =>
      value.startsWith(tmpRoot)
    );
    if (!pathsAreLocal || !body.sceneTexts?.length || !body.durationSeconds || !body.width || !body.height) {
      return NextResponse.json({ ok: false, error: "Overlay finish needs a local video and viewer text." }, { status: 400 });
    }
    const finished = await finishOrchestratorWithExistingOverlay({
      inputVideoPath,
      outputVideoPath,
      sceneTexts: body.sceneTexts,
      durationSeconds: body.durationSeconds,
      width: body.width,
      height: body.height,
      workDir,
      aspectRatio: body.aspectRatio,
      projectId: body.hcProjectId,
    });
    return NextResponse.json(finished, { status: finished.ok ? 200 : 422 });
  }

  const orchestrator = body.orchestrator;
  const execution = orchestrator?.productionExecution;
  if (!execution?.renderBatchPlan) {
    return NextResponse.json({ error: "No production execution" }, { status: 400 });
  }

  let nextExecution: ProductionExecutionState = execution;

  if (body.action === "advance") {
    const batchIndex = body.batchIndex ?? nextPendingBatchIndex(nextExecution);
    if (batchIndex === null) {
      return NextResponse.json({ ok: true, execution: nextExecution, done: false });
    }

    if (body.batchSegmentUrl) {
      nextExecution = patchBatchStatus(nextExecution, batchIndex, {
        status: "completed",
        segmentVideoUrl: body.batchSegmentUrl,
      });
    } else {
      const storyboardId = orchestrator?.storyboardId ?? "";
      if (storyboardId) {
        const imageReady = await assertStoryboardSceneImagesReady(storyboardId);
        if (!imageReady.ok) {
          return NextResponse.json(
            { ok: false, error: imageReady.error, code: imageReady.code },
            { status: 409 }
          );
        }
      }

      nextExecution = patchBatchStatus(nextExecution, batchIndex, { status: "running" });
      const sceneIndices = sceneIndicesForBatch(execution.renderBatchPlan!, batchIndex);
      const hcProjectId = body.hcProjectId ?? "";
      const productionTransactionId = orchestrator?.productionTransaction?.id ?? "";
      const hiddenImportPath =
        `/animate/instant/import?storyboardId=${encodeURIComponent(storyboardId)}` +
        `&autoImport=1&hcProject=${encodeURIComponent(hcProjectId)}` +
        `&productionBatch=${batchIndex}` +
        `&sceneIndices=${encodeURIComponent(sceneIndices.join(","))}` +
        `&${PRODUCTION_TRANSACTION_HEADER}=${encodeURIComponent(productionTransactionId)}`;

      return NextResponse.json({
        ok: true,
        execution: nextExecution,
        batchIndex,
        hiddenImportPath,
        sceneIndices,
        done: false,
      });
    }

    nextExecution = {
      ...nextExecution,
      lifecycle: lifecycleAfterBatchComplete(nextExecution),
    };

    return NextResponse.json({
      ok: true,
      execution: nextExecution,
      done: allBatchesCompleted(nextExecution),
      needsMerge: allBatchesCompleted(nextExecution) && nextExecution.renderBatchPlan?.ffmpegMergeRequired,
    });
  }

  if (body.action === "merge") {
    const tmpDir = path.join(os.tmpdir(), "hc-production-merge", orchestrator?.storyboardId ?? "unknown");
    await mkdir(tmpDir, { recursive: true });
    const outputPath = path.join(tmpDir, `merged-${Date.now()}.mp4`);
    const merged = await mergeProductionBatchSegments({
      execution: nextExecution,
      tmpDir,
      outputPath,
    });

    if (!merged.ok) {
      return NextResponse.json({ ok: false, error: merged.error }, { status: 500 });
    }

    let mergedVideoUrl = merged.mergedVideoUrl;
    if (!mergedVideoUrl.startsWith("http://") && !mergedVideoUrl.startsWith("https://")) {
      const bytes = await readFile(mergedVideoUrl);
      let uploaded: { url: string };
      try {
        uploaded = await persistQuotaCheckedBlob(user.id, {
          pathname: `production-merge/${orchestrator?.storyboardId ?? "unknown"}/${Date.now()}.mp4`,
          body: bytes,
          contentType: "video/mp4",
          context: {
            uploadTarget: "production-merge",
            provider: "ffmpeg",
            projectId: body.hcProjectId,
          },
        });
      } catch (error) {
        if (error instanceof StorageQuotaExceededError) {
          return NextResponse.json(
            { ok: false, error: "Storage limit reached", code: error.code },
            { status: 413 }
          );
        }
        throw error;
      }
      mergedVideoUrl = uploaded.url;
    }

    nextExecution = {
      ...nextExecution,
      lifecycle: "finishing",
      mergedVideoUrl,
      completedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return NextResponse.json({
      ok: true,
      execution: nextExecution,
      mergedVideoUrl,
      finishPath: `/publish/start?hcProject=${encodeURIComponent(body.hcProjectId ?? "")}&storyboardId=${encodeURIComponent(orchestrator?.storyboardId ?? "")}&video=${encodeURIComponent(mergedVideoUrl)}&autoFinish=1`,
    });
  }

  if (body.action === "complete" && body.reservationId && orchestrator?.productionTransaction) {
    try {
      await captureStudioActionReservation({
        userId: user.id,
        reservation: {
          reservationId: body.reservationId,
          requiredCredits: orchestrator.productionTransaction.totalCredits,
          service: "studio",
          provider: "orchestrator",
          reservedCostUsd: 0,
          marginEstimate: 0,
        },
        projectId: body.hcProjectId,
        metadataJson: { productionComplete: true },
      });
    } catch {
      /* capture may fail if admin bypass */
    }

    nextExecution = { ...nextExecution, lifecycle: "completed" };
    return NextResponse.json({ ok: true, execution: nextExecution, lifecycle: "completed" });
  }

  return NextResponse.json({ ok: true, execution: nextExecution });
}
