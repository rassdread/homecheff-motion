/**
 * Offline speaker plans for the 8 second garden clip.
 * These objects are not sent to Sync. They contain no keys and no media URLs.
 * The boxes are the held face regions that still contained each character.
 * They are not a new landmark on every frame.
 */

export const GARDEN_SOURCE = {
  width: 782,
  height: 1174,
  frameRate: 24,
  frames: 193,
  durationSeconds: 8.042,
} as const;

export const RASTA_FACE_BOX = [30, 90, 350, 500] as const;
export const CHEFF_FACE_BOX = [480, 160, 735, 470] as const;

/** Diagnostic windows on the 8 fps mask, expanded to the 24 fps source. */
const RASTA_SPEAKS = { start: 12, end: 66 };
const CHEFF_SPEAKS = { start: 84, end: 138 };

type Box = readonly [number, number, number, number] | null;

function boxesFor(window: { start: number; end: number } | null, box: Box): Box[] {
  return Array.from({ length: GARDEN_SOURCE.frames }, (_, frame) => (
    window != null && frame >= window.start && frame < window.end ? box : null
  ));
}

function plan(input: {
  id: string;
  speaker: "rasta" | "cheff";
  window: { start: number; end: number } | null;
}) {
  const box = input.speaker === "rasta" ? RASTA_FACE_BOX : CHEFF_FACE_BOX;
  return {
    id: input.id,
    model: "sync-3" as const,
    endpoint: "https://api.sync.so/v2/generate",
    submitted: false as const,
    source: GARDEN_SOURCE,
    video: "local-garden-motion",
    audio: "local-speaker-audio",
    options: {
      sync_mode: "silence" as const,
      active_speaker_detection: {
        auto_detect: false,
        bounding_boxes: boxesFor(input.window, box),
      },
    },
  };
}

export function offlineSpeakerPlans() {
  return {
    cheffOnly: plan({ id: "A", speaker: "cheff", window: CHEFF_SPEAKS }),
    rastaOnly: plan({ id: "B", speaker: "rasta", window: RASTA_SPEAKS }),
    rastaThenCheff: [
      plan({ id: "C-rasta", speaker: "rasta", window: RASTA_SPEAKS }),
      plan({ id: "C-cheff", speaker: "cheff", window: CHEFF_SPEAKS }),
    ],
    cheffThenRasta: [
      plan({ id: "D-cheff", speaker: "cheff", window: CHEFF_SPEAKS }),
      plan({ id: "D-rasta", speaker: "rasta", window: RASTA_SPEAKS }),
    ],
    bothAtOnce: [
      plan({ id: "E-rasta", speaker: "rasta", window: RASTA_SPEAKS }),
      plan({ id: "E-cheff", speaker: "cheff", window: CHEFF_SPEAKS }),
    ],
  };
}

export function planUsesOnly(body: ReturnType<typeof plan>, box: readonly number[]): boolean {
  return body.options.active_speaker_detection.bounding_boxes.every((value) => (
    value == null || value.every((part, index) => part === box[index])
  ));
}
