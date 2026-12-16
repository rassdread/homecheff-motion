/**
 * Stops a zoom or a missing file from being reported as character animation.
 * It does not generate a replacement and it does not spend HC.
 */

export type MotionClass = "character" | "camera" | "static" | "frozen" | "unknown";

export type MotionDeliveryInput = {
  role: "motion" | "lipsync" | "hold" | "still";
  sourcePresent: boolean;
  decodable: boolean;
  durationSeconds: number;
  exportIncludesSource: boolean;
  classification: MotionClass;
  intentionalHold: boolean;
};

export type MotionDeliveryDecision = {
  acceptAsCharacterAnimation: boolean;
  code:
    | "CHARACTER_MOTION"
    | "INTENTIONAL_HOLD"
    | "SOURCE_MISSING"
    | "SOURCE_UNREADABLE"
    | "SOURCE_NOT_IN_EXPORT"
    | "CAMERA_NOT_CHARACTER"
    | "STATIC_NOT_CHARACTER"
    | "FROZEN_NOT_CHARACTER"
    | "REVIEW_REQUIRED";
};

export function reviewMotionDelivery(input: MotionDeliveryInput): MotionDeliveryDecision {
  if (input.intentionalHold || input.role === "hold") {
    return { acceptAsCharacterAnimation: false, code: "INTENTIONAL_HOLD" };
  }
  if (input.role !== "motion" && input.role !== "lipsync") {
    return { acceptAsCharacterAnimation: false, code: "INTENTIONAL_HOLD" };
  }
  if (!input.sourcePresent) return { acceptAsCharacterAnimation: false, code: "SOURCE_MISSING" };
  if (!input.decodable || !(input.durationSeconds > 0.2)) {
    return { acceptAsCharacterAnimation: false, code: "SOURCE_UNREADABLE" };
  }
  if (!input.exportIncludesSource) return { acceptAsCharacterAnimation: false, code: "SOURCE_NOT_IN_EXPORT" };
  if (input.classification === "character") return { acceptAsCharacterAnimation: true, code: "CHARACTER_MOTION" };
  if (input.classification === "camera") return { acceptAsCharacterAnimation: false, code: "CAMERA_NOT_CHARACTER" };
  if (input.classification === "static") return { acceptAsCharacterAnimation: false, code: "STATIC_NOT_CHARACTER" };
  if (input.classification === "frozen") return { acceptAsCharacterAnimation: false, code: "FROZEN_NOT_CHARACTER" };
  return { acceptAsCharacterAnimation: false, code: "REVIEW_REQUIRED" };
}

/** Mean absolute difference after the best center zoom. A moving block stays high. A pure zoom falls. */
export function zoomResidual(before: Uint8Array, after: Uint8Array, width: number, height: number): { raw: number; bestScale: number; residual: number } {
  const raw = meanAbs(before, after);
  let bestScale = 1;
  let residual = raw;
  for (let step = 100; step <= 220; step += 5) {
    const scale = step / 100;
    const score = zoomScore(before, after, width, height, scale);
    if (score < residual) {
      residual = score;
      bestScale = scale;
    }
  }
  return { raw, bestScale, residual };
}

function zoomScore(before: Uint8Array, after: Uint8Array, width: number, height: number, scale: number): number {
  const cropW = Math.max(1, Math.round(width / scale));
  const cropH = Math.max(1, Math.round(height / scale));
  const x0 = Math.floor((width - cropW) / 2);
  const y0 = Math.floor((height - cropH) / 2);
  let sum = 0;
  let count = 0;
  for (let y = 0; y < height; y += 2) {
    const sourceY = Math.min(height - 1, y0 + Math.floor((y * cropH) / height));
    for (let x = 0; x < width; x += 2) {
      const sourceX = Math.min(width - 1, x0 + Math.floor((x * cropW) / width));
      sum += Math.abs((after[y * width + x] ?? 0) - (before[sourceY * width + sourceX] ?? 0));
      count += 1;
    }
  }
  return sum / Math.max(1, count);
}

function meanAbs(before: Uint8Array, after: Uint8Array): number {
  const count = Math.min(before.length, after.length);
  let sum = 0;
  for (let index = 0; index < count; index += 1) sum += Math.abs((before[index] ?? 0) - (after[index] ?? 0));
  return sum / Math.max(1, count);
}
