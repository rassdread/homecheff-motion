import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

/**
 * Body matching the existing image-to-video call.
 * One prepared plate is the only image. Audio stays off on this route.
 */

export type ViduImageToVideoRequestBody = {
  model: "viduq2-turbo";
  images: [string];
  prompt: string;
  duration: number;
  resolution: "720p";
  audio: false;
};

export function buildViduImageToVideoRequestBody(input: {
  imageUrl: string;
  prompt: string;
  duration: number;
}): ViduImageToVideoRequestBody {
  return {
    model: "viduq2-turbo",
    images: [input.imageUrl],
    prompt: input.prompt.trim(),
    duration: input.duration,
    resolution: "720p",
    audio: false,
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
