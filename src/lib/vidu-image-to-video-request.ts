import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

/**
 * Documented Vidu Q3 Turbo image-to-video body.
 * POST /ent/v2/img2video. One start image. No aspect_ratio field:
 * the model keeps the start image ratio. Audio stays off, so off-peak stays off.
 * Omitting resolution would fall back to the provider default of 720p.
 */

export type ViduImageToVideoRequestBody = {
  model: "viduq3-turbo";
  images: [string];
  prompt: string;
  duration: number;
  resolution: "1080p";
  audio: false;
  is_rec: false;
  off_peak: false;
};

export function buildViduImageToVideoRequestBody(input: {
  imageUrl: string;
  prompt: string;
  duration: number;
}): ViduImageToVideoRequestBody {
  if (!Number.isInteger(input.duration) || input.duration < 1 || input.duration > 16) {
    throw new Error("viduq3-turbo duration must be a whole number from 1 to 16.");
  }
  return {
    model: "viduq3-turbo",
    images: [input.imageUrl],
    prompt: input.prompt.trim(),
    duration: input.duration,
    resolution: "1080p",
    audio: false,
    is_rec: false,
    off_peak: false,
  };
}

/** Sends the image-to-video body. Fixture mode returns a local file and does not call Vidu. */
export async function submitViduImageToVideo(input: {
  imageUrl: string;
  prompt: string;
  duration: number;
  outputPath: string;
}): Promise<{ request: ViduImageToVideoRequestBody; providerJobId: string; videoPath: string }> {
  const request = buildViduImageToVideoRequestBody(input);
  if (!localCreativeFixtureEnabled()) {
    throw new Error("REAL_PROVIDER_NOT_AUTHORIZED");
  }
  const { spawnSync } = await import("node:child_process");
  const encoded = spawnSync(
    "ffmpeg",
    ["-y", "-f", "lavfi", "-i", `color=c=0x143028:s=320x180:d=${input.duration}`, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", input.outputPath],
    { encoding: "utf8" }
  );
  if (encoded.status !== 0) throw new Error(encoded.stderr || "fixture motion failed");
  return { request, providerJobId: "fixture-motion-job", videoPath: input.outputPath };
}
