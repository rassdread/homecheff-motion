/**
 * Decides whether a video can be sent to sync-3 as it is.
 * Uses the same fps and setpts filters as the existing montage and media export.
 * Does not invent frames with optical flow.
 */

export type CompositionGap = {
  afterSeconds: number;
  seconds: number;
};

export type ProviderFrameClock = {
  codedFrames: number;
  providerSlots: number;
  fps: number;
  durationSeconds: number;
  firstPtsSeconds: number;
  lastPtsSeconds: number;
  constantFrameRate: boolean;
  pixelFormat: string;
  colorRange: string | null;
  hasAudio: boolean;
  hasEditList: boolean;
  hasCompositionOffsets: boolean;
  gaps: CompositionGap[];
};

/** Track duration divided by one sample duration. This is the count Sync rejected against. */
export function providerSlotCount(trackDurationTicks: number, sampleDeltaTicks: number): number {
  if (!Number.isFinite(trackDurationTicks) || !Number.isFinite(sampleDeltaTicks) || sampleDeltaTicks <= 0) return 0;
  return trackDurationTicks / sampleDeltaTicks;
}

/**
 * The cost endpoint does not open the file. It ceilings the supplied duration times fps.
 * 2.416667s at 24 fps therefore becomes 59, while the file contains 58 pictures.
 */
export function estimateFrameCountFromDuration(durationSeconds: number, fps: number): number {
  if (!Number.isFinite(durationSeconds) || !Number.isFinite(fps) || durationSeconds <= 0 || fps <= 0) return 0;
  return Math.ceil(durationSeconds * fps - 1e-9);
}

export function providerVideoNeedsNormalization(clock: ProviderFrameClock): boolean {
  if (clock.codedFrames < 1 || clock.providerSlots < 1) return true;
  const expectedLast = (clock.codedFrames - 1) / clock.fps;
  return (
    clock.codedFrames !== clock.providerSlots
    || !clock.constantFrameRate
    || clock.gaps.length > 0
    || clock.firstPtsSeconds > 0.0005
    || Math.abs(clock.lastPtsSeconds - expectedLast) > 0.0005
    || clock.pixelFormat !== "yuv420p"
    || clock.colorRange === "pc"
    || clock.hasAudio
    || clock.hasEditList
    || clock.hasCompositionOffsets
  );
}

export function lipsyncNormalizeFilter(input: {
  sourceFps: number;
  targetFps: number;
  targetSeconds: number;
  width: number;
  height: number;
}): string {
  return [
    `setpts=N/(${input.sourceFps}*TB)`,
    `fps=${input.targetFps}`,
    `trim=duration=${input.targetSeconds}`,
    "setpts=PTS-STARTPTS",
    `scale=${input.width}:${input.height}:in_range=pc:out_range=tv:flags=neighbor`,
    "setsar=1",
    "format=yuv420p",
  ].join(",");
}

export function lipsyncNormalizeOutputArgs(targetFps: number): string[] {
  return [
    "-an",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-color_range", "tv",
    "-bf", "0",
    "-r", String(targetFps),
    "-video_track_timescale", String(targetFps),
    "-movflags", "+faststart",
    "-use_editlist", "0",
  ];
}

/** Moves a cue from the original composition clock onto the closed, trimmed clock. */
export function mapCompositionTime(
  originalSeconds: number,
  gaps: CompositionGap[],
  targetSeconds: number,
): number | null {
  let time = originalSeconds;
  for (const gap of gaps) {
    if (originalSeconds >= gap.afterSeconds + gap.seconds) time -= gap.seconds;
    else if (originalSeconds > gap.afterSeconds) time = gap.afterSeconds;
  }
  if (time < 0 || time >= targetSeconds) return null;
  return Math.round(time * 1e6) / 1e6;
}

export function lipsyncFrameContractMatches(input: {
  decodedFrames: number;
  metadataFrames: number;
  providerSlots: number;
  boxCount: number;
  estimateFrames: number;
}): boolean {
  const count = input.decodedFrames;
  return count > 0
    && input.metadataFrames === count
    && input.providerSlots === count
    && input.boxCount === count
    && input.estimateFrames === count;
}
