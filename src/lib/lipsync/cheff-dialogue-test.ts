/**
 * The prepared two-person test. Nothing here is sent to a provider.
 * CHEFF speaks the existing punchline. Rasta is the listener.
 * Boxes replace a single point. A point and boxes are not combined.
 */

export const CHEFF_DIALOGUE_TEST = {
  model: "sync-3" as const,
  endpoint: "https://api.sync.so/v2/generate",
  width: 782,
  height: 1174,
  frameRate: 24,
  frames: 58,
  audioSeconds: 2.4,
  speaker: "cheff" as const,
  listener: "rasta" as const,
  cheffBox: [455, 80, 755, 500] as const,
  rastaBox: [30, 90, 350, 500] as const,
  /** Published hobbyist and creator rate, 16 December 2026. */
  usdPerFrame: 0.00533,
  maximumUsd: 0.5,
};

export function cheffDialogueCostUsd(frames = CHEFF_DIALOGUE_TEST.frames, usdPerFrame = CHEFF_DIALOGUE_TEST.usdPerFrame): number {
  return Math.round(frames * usdPerFrame * 10000) / 10000;
}

export function cheffDialogueRequest() {
  const box = CHEFF_DIALOGUE_TEST.cheffBox;
  return {
    model: CHEFF_DIALOGUE_TEST.model,
    submitted: false as const,
    input: [
      { type: "video" as const, ref: "local-garden-opening" },
      { type: "audio" as const, ref: "existing-victor-punchline" },
    ],
    options: {
      sync_mode: "cut_off" as const,
      active_speaker_detection: {
        auto_detect: false,
        bounding_boxes: Array.from({ length: CHEFF_DIALOGUE_TEST.frames }, () => [...box]),
      },
    },
  };
}

export function requestSelectsOnlyCheff(body: ReturnType<typeof cheffDialogueRequest>): boolean {
  const boxes = body.options.active_speaker_detection.bounding_boxes;
  const [x1, y1, x2, y2] = CHEFF_DIALOGUE_TEST.cheffBox;
  return boxes.length === CHEFF_DIALOGUE_TEST.frames
    && boxes.every((box) => box[0] === x1 && box[1] === y1 && box[2] === x2 && box[3] === y2)
    && !("coordinates" in body.options.active_speaker_detection)
    && !("frame_number" in body.options.active_speaker_detection);
}
