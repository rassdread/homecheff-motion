/**
 * Live production may start only when frontend and worker share the release contract.
 * Playback of existing media stays available when this gate refuses a new job.
 */

import { getAppBuildInfo } from "@/lib/app-build-info";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { fetchWorkerVideoHealth } from "@/lib/video-worker-client";
import { assessReleaseCompatibility, STUDIO_RELEASE_CONTRACT } from "@/lib/studio-release-compatibility";
import { activeActionHc } from "@/lib/studio-production-price-catalog";

export async function assertLiveReleaseCompatible(options?: { productScenes?: boolean; localMontageQueue?: boolean; customerPaidQueue?: boolean; chatPhotoMotionQueue?: boolean }): Promise<void> {
  if (!isVideoRenderWorkerMode()) {
    if (options?.customerPaidQueue || options?.chatPhotoMotionQueue) throw new Error("WORKER_CONTRACT_MISSING");
    if (options?.localMontageQueue && (process.env.VERCEL || process.env.LIVE_PRODUCTION_POLLER === "0")) {
      throw new Error("WORKER_CONTRACT_MISSING");
    }
    return;
  }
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
    frontendCatalog1080pHc: activeActionHc("motion_render_5s_1080p_turbo"),
    workerCatalog1080pHc: worker?.catalog1080pHc ?? null,
  });
  if (options?.productScenes && (!/^[a-f0-9]{40}$/i.test(frontend.commitSha ?? "") || frontend.commitSha !== worker?.sourceCommitSha)) {
    throw new Error("WORKER_CONTRACT_MISSING");
  }
  if (!verdict.ok) {
    throw new Error(verdict.code);
  }
  if (options?.localMontageQueue && !worker?.localMontageQueue) throw new Error("WORKER_CONTRACT_MISSING");
  if (options?.customerPaidQueue && worker?.customerPaidVideoQueue !== true) throw new Error("PAID_VIDEO_UNAVAILABLE");
  if (options?.chatPhotoMotionQueue && worker?.chatPhotoMotionQueue !== true) throw new Error("PAID_VIDEO_UNAVAILABLE");
}
