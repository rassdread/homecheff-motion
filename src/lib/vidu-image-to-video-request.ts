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
