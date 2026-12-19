/**
 * Local finish for a customer cut: dialogue balance, music ducking,
 * product-safe text, maker credit, subtitle placement, lip-sync review,
 * reuse and targeted repair. No provider calls and no episode names.
 */

export type QcVerdict = "PASS" | "PARTIAL" | "FAIL" | "NOT_CHECKED";

export type DialogueStem = {
  id: string;
  speakerId: string;
  lufs: number;
  truePeakDb: number;
  noiseFloorDb: number | null;
};

export type SpeechWindow = {
  id: string;
  speakerId: string;
  start: number;
  end: number;
};

export type TimeWindow = { start: number; end: number };

export type Rect = { x: number; y: number; width: number; height: number };

export type OverlayKind = "subtitle" | "maker" | "brand" | "logo";

export type FinishPlanInput = {
  width: number;
  height: number;
  duration: number;
  stems: DialogueStem[];
  speech: SpeechWindow[];
  productPhotos: TimeWindow[];
  reconstructedProductShots: TimeWindow[];
  productBox: Rect | null;
  faceBoxes: Rect[];
  actionBoxes: Rect[];
  makerLines: string[];
  comedySilence: TimeWindow[];
  lipsync: Array<{ id: string; deviationMs: number | null; measured: boolean }>;
  defects: Array<{ id: string; kind: "audio" | "lipsync" | "overlay" | "product" | "picture"; localFix: boolean }>;
  approvedReuse: string[];
};

export type DialogueGain = {
  id: string;
  speakerId: string;
  gainDb: number;
  compress: boolean;
  deess: boolean;
  denoise: boolean;
  highpassHz: number;
};

export type OverlayPlacement = {
  kind: OverlayKind;
  x: number;
  y: number;
  width: number;
  height: number;
  start: number;
  end: number;
  lines: string[];
};

export type FinishPlan = {
  dialogue: DialogueGain[];
  musicDuckDb: number;
  musicBaseGain: number;
  masterLufs: number;
  truePeakDb: number;
  subtitleY: number;
  makerY: number;
  makerWindow: TimeWindow | null;
  brandStartsAfterProducts: boolean;
  overlays: OverlayPlacement[];
  lipsyncRepairIds: string[];
  reuse: string[];
  repairs: Array<{ id: string; scope: "local" | "blocked-full-regeneration" }>;
  productSource: "original-photo" | "reconstruction" | "none";
  providerCalls: 0;
};

const TARGET_DIALOGUE_LUFS = -19;
const MAX_BOOST_DB = 12;
const MAX_CUT_DB = 4;
const MASTER_LUFS = -15;
const TRUE_PEAK_DB = -1.5;
const MUSIC_DUCK_DB = 9;
const LIPSYNC_REPAIR_MS = 80;

export function dialogueGainDb(stem: DialogueStem, targetLufs = TARGET_DIALOGUE_LUFS): number {
  const raw = targetLufs - stem.lufs;
  const limited = Math.max(-MAX_CUT_DB, Math.min(MAX_BOOST_DB, raw));
  const peakAfter = stem.truePeakDb + limited;
  if (peakAfter > -1.5) return Math.round((limited - (peakAfter + 1.5)) * 10) / 10;
  return Math.round(limited * 10) / 10;
}

export function matchDialogueGains(stems: DialogueStem[], targetLufs = TARGET_DIALOGUE_LUFS): DialogueGain[] {
  return stems.map((stem) => {
    const noisy = stem.noiseFloorDb != null && stem.noiseFloorDb > -40;
    return {
      id: stem.id,
      speakerId: stem.speakerId,
      gainDb: dialogueGainDb(stem, targetLufs),
      compress: stem.lufs < targetLufs - 3,
      deess: stem.truePeakDb > -3,
      denoise: noisy,
      highpassHz: noisy ? 90 : 70,
    };
  });
}

export function speakerBalanceSpread(stems: DialogueStem[], gains: DialogueGain[]): number {
  const matched = stems.map((stem) => {
    const gain = gains.find((row) => row.id === stem.id)?.gainDb ?? 0;
    return stem.lufs + gain;
  });
  if (matched.length === 0) return 0;
  return Math.round((Math.max(...matched) - Math.min(...matched)) * 10) / 10;
}

export function musicGainAt(second: number, speech: SpeechWindow[], comedySilence: TimeWindow[], baseGain = 0.28): number {
  if (comedySilence.some((window) => second >= window.start && second < window.end)) return 0;
  if (speech.some((line) => second >= line.start && second < line.end)) {
    return Math.round(baseGain * 10 ** (-MUSIC_DUCK_DB / 20) * 1000) / 1000;
  }
  return baseGain;
}

export function verticalSafeAreas(width: number, height: number): {
  top: number;
  bottom: number;
  right: number;
  subtitleY: number;
  makerY: number;
  brandY: number;
} {
  const top = Math.round(height * 0.08);
  const bottom = Math.round(height * 0.18);
  const right = Math.round(width * 0.12);
  const subtitleY = height - bottom - Math.round(height * 0.075);
  const makerY = height - Math.round(height * 0.16);
  const brandY = top + Math.round(height * 0.02);
  return { top, bottom, right, subtitleY, makerY, brandY };
}

export function wrapSubtitle(text: string, maxChars = 34): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= 2) return lines;
  const merged = [lines[0] ?? "", lines.slice(1).join(" ")];
  return merged;
}

export function makerCreditWindow(photoWindows: TimeWindow[], minSeconds = 4): TimeWindow | null {
  if (photoWindows.length === 0) return null;
  const start = Math.min(...photoWindows.map((window) => window.start));
  const end = Math.max(...photoWindows.map((window) => window.end));
  if (end - start + 1e-6 < minSeconds) {
    return { start, end: start + minSeconds };
  }
  return { start, end };
}

export function boxesOverlap(a: Rect, b: Rect, gap = 16): boolean {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

export function protectProductBox(product: Rect, frame: { width: number; height: number }): {
  scale: number;
  yShift: number;
  topRoom: number;
} {
  const topRoom = product.y;
  const needed = Math.round(frame.height * 0.12);
  if (topRoom >= needed) return { scale: 1, yShift: 0, topRoom };
  const scale = 0.92;
  const yShift = Math.round((needed - topRoom) + frame.height * 0.02);
  return { scale, yShift, topRoom: topRoom + yShift };
}

export function placeTextAvoiding(input: {
  kind: OverlayKind;
  frame: { width: number; height: number };
  preferredY: number;
  height: number;
  protectedBoxes: Rect[];
}): { y: number; moved: boolean } {
  const safe = verticalSafeAreas(input.frame.width, input.frame.height);
  let y = Math.max(safe.top, Math.min(input.preferredY, input.frame.height - safe.bottom - input.height));
  const textBox = (top: number): Rect => ({
    x: Math.round(input.frame.width * 0.08),
    y: top,
    width: Math.round(input.frame.width * 0.84),
    height: input.height,
  });
  let moved = false;
  const minY = input.kind === "brand" || input.kind === "logo" ? safe.top : Math.round(input.frame.height * 0.68);
  const maxY = input.frame.height - safe.bottom - input.height;
  y = Math.max(minY, Math.min(y, maxY));
  for (let step = 0; step < 10; step += 1) {
    const hit = input.protectedBoxes.some((box) => boxesOverlap(textBox(y), box, 20));
    if (!hit) return { y, moved };
    moved = true;
    const candidateUp = y - Math.round(input.frame.height * 0.03);
    const candidateDown = y + Math.round(input.frame.height * 0.03);
    if (candidateUp >= minY) y = candidateUp;
    else if (candidateDown <= maxY) y = candidateDown;
    else break;
  }
  return { y: Math.max(minY, Math.min(y, maxY)), moved };
}

export function lipsyncLineVerdict(deviationMs: number | null, measured: boolean): {
  verdict: QcVerdict;
  repair: boolean;
} {
  if (!measured || deviationMs == null) return { verdict: "NOT_CHECKED", repair: false };
  const abs = Math.abs(deviationMs);
  if (abs <= 42) return { verdict: "PASS", repair: false };
  if (abs <= LIPSYNC_REPAIR_MS) return { verdict: "PARTIAL", repair: false };
  return { verdict: "FAIL", repair: true };
}

export function targetedRepair(defect: { kind: string; localFix: boolean }): {
  scope: "local" | "blocked-full-regeneration";
  reuseApproved: true;
} {
  if (defect.localFix) return { scope: "local", reuseApproved: true };
  return { scope: "blocked-full-regeneration", reuseApproved: true };
}

export function classifyProductSource(originalPhotos: number, reconstructions: number): FinishPlan["productSource"] {
  if (originalPhotos > 0) return "original-photo";
  if (reconstructions > 0) return "reconstruction";
  return "none";
}

export function accessoryContinuity(before: string, after: string): boolean {
  return before.trim().toLowerCase() === after.trim().toLowerCase();
}

export function emotionAlignment(input: {
  voiceEnergy: "calm" | "warm" | "sharp";
  face: "calm" | "surprised" | "comic" | "unknown";
}): QcVerdict {
  if (input.face === "unknown") return "NOT_CHECKED";
  if (input.voiceEnergy === "calm" && (input.face === "calm" || input.face === "surprised")) return "PASS";
  if (input.voiceEnergy === "sharp" && input.face === "comic") return "PASS";
  if (input.voiceEnergy === "warm") return "PARTIAL";
  return "PARTIAL";
}

export function planPublishFinish(input: FinishPlanInput): FinishPlan {
  const safe = verticalSafeAreas(input.width, input.height);
  const dialogue = matchDialogueGains(input.stems);
  const makerWindow = makerCreditWindow(input.productPhotos, 4);
  const productProtect = input.productBox
    ? protectProductBox(input.productBox, { width: input.width, height: input.height })
    : { scale: 1, yShift: 0, topRoom: input.height };
  const protectedBoxes = [
    ...input.faceBoxes,
    ...input.actionBoxes,
    ...(input.productBox
      ? [{
          ...input.productBox,
          y: input.productBox.y + productProtect.yShift,
          height: Math.round(input.productBox.height * productProtect.scale),
        }]
      : []),
  ];
  const subtitlePlace = placeTextAvoiding({
    kind: "subtitle",
    frame: { width: input.width, height: input.height },
    preferredY: safe.subtitleY,
    height: Math.round(input.height * 0.07),
    protectedBoxes: [...input.faceBoxes, ...input.actionBoxes],
  });
  const makerPlace = placeTextAvoiding({
    kind: "maker",
    frame: { width: input.width, height: input.height },
    preferredY: safe.makerY,
    height: Math.round(input.height * 0.07),
    protectedBoxes: input.productBox
      ? [{
          ...input.productBox,
          height: Math.max(80, input.productBox.height - Math.round(input.height * 0.08)),
        }]
      : [],
  });
  const brandStart = makerWindow ? makerWindow.end : Math.max(0, input.duration - 10);
  const overlays: OverlayPlacement[] = [];
  if (makerWindow && input.makerLines.length > 0) {
    overlays.push({
      kind: "maker",
      x: Math.round(input.width * 0.08),
      y: makerPlace.y,
      width: Math.round(input.width * 0.84),
      height: Math.round(input.height * 0.07),
      start: makerWindow.start,
      end: makerWindow.end,
      lines: input.makerLines,
    });
  }
  overlays.push({
    kind: "brand",
    x: Math.round(input.width * 0.08),
    y: safe.brandY,
    width: Math.round(input.width * 0.84),
    height: Math.round(input.height * 0.1),
    start: brandStart,
    end: Math.min(input.duration, brandStart + 4.2),
    lines: [],
  });
  const lipsyncRepairIds = input.lipsync
    .filter((line) => lipsyncLineVerdict(line.deviationMs, line.measured).repair)
    .map((line) => line.id);
  return {
    dialogue,
    musicDuckDb: MUSIC_DUCK_DB,
    musicBaseGain: 0.28,
    masterLufs: MASTER_LUFS,
    truePeakDb: TRUE_PEAK_DB,
    subtitleY: subtitlePlace.y,
    makerY: makerPlace.y,
    makerWindow,
    brandStartsAfterProducts: makerWindow != null,
    overlays,
    lipsyncRepairIds,
    reuse: input.approvedReuse,
    repairs: input.defects.map((defect) => ({ id: defect.id, scope: targetedRepair(defect).scope })),
    productSource: classifyProductSource(input.productPhotos.length, input.reconstructedProductShots.length),
    providerCalls: 0,
  };
}
