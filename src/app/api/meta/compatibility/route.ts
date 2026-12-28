import { NextResponse } from "next/server";
import { getAppBuildInfo } from "@/lib/app-build-info";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { fetchWorkerVideoHealth } from "@/lib/video-worker-client";
import { assessReleaseCompatibility, STUDIO_RELEASE_CONTRACT } from "@/lib/studio-release-compatibility";
import { activeActionHc } from "@/lib/studio-production-price-catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const frontend = getAppBuildInfo();
  const workerMode = isVideoRenderWorkerMode();
  const worker = workerMode ? await fetchWorkerVideoHealth() : null;
  const verdict = workerMode
    ? assessReleaseCompatibility({
        frontendCommit: frontend.commitSha,
        workerCommit: worker?.sourceCommitSha ?? null,
        workerHealthOk: worker?.ok === true,
        frontendContract: frontend.releaseContract ?? STUDIO_RELEASE_CONTRACT,
        workerContract: worker?.releaseContract ?? null,
        hasSubtitles: worker?.hasSubtitles ?? null,
        hasAss: worker?.hasAss ?? null,
        fontReadable: worker?.fontReadable ?? null,
        frontendCatalog1080pHc: activeActionHc("motion_render_5s_1080p_turbo"),
        workerCatalog1080pHc: worker?.catalog1080pHc ?? null,
      })
    : { ok: true as const, shaMatch: true, contractMatch: true as const };
  return NextResponse.json(
    {
      ok: verdict.ok,
      frontend: {
        commitSha: frontend.commitSha,
        deploymentId: frontend.deploymentId,
        releaseContract: frontend.releaseContract,
        catalog1080pHc: activeActionHc("motion_render_5s_1080p_turbo"),
      },
      worker: worker
        ? {
            ok: worker.ok,
            commitSha: worker.sourceCommitSha ?? null,
            releaseContract: worker.releaseContract ?? null,
            hasSubtitles: worker.hasSubtitles,
            hasAss: worker.hasAss,
            fontReadable: worker.fontReadable,
            catalog1080pHc: worker.catalog1080pHc ?? null,
          }
        : null,
      compatibility: verdict,
      httpHealthIsNotCompatibility: true,
    },
    {
      status: verdict.ok ? 200 : 409,
      headers: { "Cache-Control": "no-store, max-age=0" },
    },
  );
}
