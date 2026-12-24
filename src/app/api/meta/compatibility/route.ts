import { NextResponse } from "next/server";
import { getAppBuildInfo } from "@/lib/app-build-info";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { fetchWorkerVideoHealth } from "@/lib/video-worker-client";
import { assessReleaseCompatibility, STUDIO_RELEASE_CONTRACT } from "@/lib/studio-release-compatibility";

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
      })
    : { ok: true as const, shaMatch: true, contractMatch: true as const };
  return NextResponse.json(
    {
      ok: verdict.ok,
      frontend: {
        commitSha: frontend.commitSha,
        deploymentId: frontend.deploymentId,
        releaseContract: frontend.releaseContract,
      },
      worker: worker
        ? {
            ok: worker.ok,
            commitSha: worker.sourceCommitSha ?? null,
            releaseContract: worker.releaseContract ?? null,
            hasSubtitles: worker.hasSubtitles,
            hasAss: worker.hasAss,
            fontReadable: worker.fontReadable,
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
