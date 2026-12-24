/**
 * Live production may start only when frontend and worker share the release contract.
 * Playback of existing media stays available when this gate refuses a new job.
 */

import { getAppBuildInfo } from "@/lib/app-build-info";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { fetchWorkerVideoHealth } from "@/lib/video-worker-client";
import { assessReleaseCompatibility, STUDIO_RELEASE_CONTRACT } from "@/lib/studio-release-compatibility";

export async function assertLiveReleaseCompatible(): Promise<void> {
  if (!isVideoRenderWorkerMode()) return;
  const frontend = getAppBuildInfo();
  const worker = await fetchWorkerVideoHealth();
  const verdict = assessReleaseCompatibility({
    frontendCommit: frontend.commitSha,
    workerCommit: worker?.sourceCommitSha ?? null,
    workerHealthOk: worker?.ok === true,
    frontendContract: frontend.releaseContract ?? STUDIO_RELEASE_CONTRACT,
    workerContract: worker?.releaseContract ?? null,
    hasSubtitles: worker?.hasSubtitles ?? null,
    hasAss: worker?.hasAss ?? null,
    fontReadable: worker?.fontReadable ?? null,
  });
  if (!verdict.ok) {
    throw new Error(verdict.code);
  }
}
