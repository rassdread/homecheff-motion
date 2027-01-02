/**
 * Local direction for an uploaded video.
 * Placement uses safe areas and known regions. Timing uses duration and reading time.
 * It does not claim to understand the scene.
 */

import { resolveSafeAreaSpec } from "@/lib/homecheff-presentation-foundation";
import { duckingMusicMultiplier } from "@/lib/studio-audio-mix-timeline";
import {
  emptyMediaEdit, hasCaption,
  type StudioEditLayer,
  type StudioMediaEdit,
} from "@/lib/studio-2-media-edit";
import { fontPixels, measureCustomerText } from "@/lib/studio-2-text-measure";

export type DirectionRegion = {
  x: number;
  y: number;
  w: number;
  h: number;
  start: number;
  end: number;
};

const CANDIDATES = [
  { x: 0.24, y: 0.18 },
  { x: 0.76, y: 0.18 },
  { x: 0.5, y: 0.18 },
  { x: 0.24, y: 0.4 },
  { x: 0.76, y: 0.4 },
  { x: 0.5, y: 0.62 },
  { x: 0.24, y: 0.82 },
  { x: 0.76, y: 0.82 },
  { x: 0.14, y: 0.22 },
  { x: 0.86, y: 0.22 },
  { x: 0.14, y: 0.78 },
  { x: 0.86, y: 0.78 },
];

const WIDTHS = [0.62, 0.48, 0.36, 0.28];

/** COCO labels this local RT-DETR model can return. Faces, hands, logos and burned-in text are not among them. */
const PROTECTED_LABELS = new Set([
  "person", "bicycle", "car", "motorcycle", "bus", "train", "truck", "boat",
  "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe",
  "bottle", "wine glass", "cup", "bowl", "banana", "apple", "sandwich", "orange",
  "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "tv", "laptop", "cell phone", "book",
  "sports ball",
]);

export type TimingBasis = "duration_and_reading_time" | "customer_instruction" | "shot_boundary" | "unavailable_semantic";

export type DetectionSample = {
  label: string;
  confidence: number;
  x: number;
  y: number;
  w: number;
  h: number;
  time: number;
};

export function safeMargin(platform: "instagram" | "tiktok" | "youtube_shorts" = "instagram"): number {
  const spec = resolveSafeAreaSpec(platform);
  return (100 - spec.actionSafePercent) / 200;
}

function overlaps(a: DirectionRegion, b: DirectionRegion): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function textBox(x: number, y: number): DirectionRegion {
  return { x: x - 0.16, y: y - 0.06, w: 0.32, h: 0.12, start: 0, end: 0 };
}

function intervalsOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && b0 < a1;
}

function fittedBox(anchorX: number, anchorY: number, width: number, height: number, margin: number): { x: number; y: number; box: DirectionRegion } | null {
  if (width > 1 - margin * 2 || height > 0.7 - margin) return null;
  const x = Math.min(1 - margin - width / 2, Math.max(margin + width / 2, anchorX));
  const y = Math.min(1 - margin - height / 2, Math.max(margin + height / 2, anchorY));
  return {
    x,
    y,
    box: { x: x - width / 2, y: y - height / 2, w: width, h: height, start: 0, end: 0 },
  };
}

function overlapAmount(a: DirectionRegion, regions: DirectionRegion[]): number {
  return regions.reduce((sum, region) => {
    if (!overlaps(a, region)) return sum;
    const w = Math.min(a.x + a.w, region.x + region.w) - Math.max(a.x, region.x);
    const h = Math.min(a.y + a.h, region.y + region.h) - Math.max(a.y, region.y);
    return sum + Math.max(0, w) * Math.max(0, h);
  }, 0);
}

export function chooseTextPosition(input: {
  start: number;
  end: number;
  blocked: DirectionRegion[];
  margin?: number;
  text?: string;
  size?: number;
  frameW?: number;
  frameH?: number;
}): { x: number; y: number; clear: boolean; size: number; box: DirectionRegion } {
  const margin = input.margin ?? safeMargin();
  const active = input.blocked.filter((region) => intervalsOverlap(input.start, input.end, region.start, region.end));
  if (!input.text?.trim()) {
    for (const candidate of CANDIDATES) {
      const box = textBox(candidate.x, candidate.y);
      const inside = box.x >= margin && box.y >= margin && box.x + box.w <= 1 - margin && box.y + box.h <= 0.7;
      if (!inside) continue;
      if (active.some((region) => overlaps(box, region))) continue;
      return { ...candidate, clear: true, size: input.size ?? 4, box };
    }
    const fallback = textBox(0.5, 0.18);
    return { x: 0.5, y: 0.18, clear: false, size: input.size ?? 4, box: fallback };
  }
  const frameW = input.frameW ?? 1280;
  const frameH = input.frameH ?? 720;
  let quietest: { x: number; y: number; size: number; box: DirectionRegion; amount: number } | null = null;
  for (let size = input.size ?? 4; size >= 2; size -= 1) {
    for (const maxWidth of WIDTHS) {
      const measured = measureCustomerText({ text: input.text, size, frameW, frameH, maxWidth });
      const widestWord = Math.max(...input.text.trim().split(/\s+/).map((word) => word.length), 1);
      const wordWidth = (fontPixels(size, frameW, frameH) * 0.55 * widestWord) / frameW + 0.02;
      if (wordWidth > maxWidth) continue;
      for (const candidate of CANDIDATES) {
        const placed = fittedBox(candidate.x, candidate.y, measured.width, measured.height, margin);
        if (!placed) continue;
        const amount = overlapAmount(placed.box, active);
        if (amount === 0) return { x: placed.x, y: placed.y, clear: true, size, box: placed.box };
        if (!quietest || amount < quietest.amount) quietest = { x: placed.x, y: placed.y, size, box: placed.box, amount };
      }
    }
  }
  if (quietest) return { x: quietest.x, y: quietest.y, clear: false, size: quietest.size, box: quietest.box };
  const fallback = textBox(0.5, 0.18);
  return { x: 0.5, y: 0.18, clear: false, size: 2, box: fallback };
}

function shareByReading(duration: number, lines: string[], basis: TimingBasis): Array<{
  text: string;
  start: number;
  end: number;
  basis: TimingBasis;
}> {
  const span = Math.max(1, duration);
  const weights = lines.map((line) => Math.min(6, Math.max(2, line.length / 14)));
  const weightSum = weights.reduce((sum, value) => sum + value, 0);
  let cursor = 0;
  return lines.map((text, index) => {
    const share = (weights[index]! / weightSum) * span;
    const start = cursor;
    const end = index === lines.length - 1 ? span : Math.min(span, cursor + share);
    cursor = end;
    return { text, start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), basis };
  });
}

export function timeCustomerLines(duration: number, lines: string[], options?: {
  shots?: Array<{ start: number; end: number }>;
  instruction?: string;
}): Array<{
  text: string;
  start: number;
  end: number;
  basis: TimingBasis;
}> {
  const usable = lines.map((line) => line.trim()).filter(Boolean).slice(0, 4);
  const span = Math.max(1, duration);
  if (usable.length === 0) return [];
  const instruction = options?.instruction?.toLocaleLowerCase("nl") ?? "";
  if (/product verschijnt|persoon binnenkomt/.test(instruction)) {
    return shareByReading(span, usable, "unavailable_semantic");
  }
  if (/laatste drie seconden|aan het einde/.test(instruction)) {
    const tail = Math.min(3, span);
    const head = Math.max(0.4, span - tail);
    const front = usable.slice(0, -1);
    const shared = front.length > 0 ? shareByReading(head, front, "customer_instruction") : [];
    const last = usable[usable.length - 1]!;
    return [
      ...shared.map((line) => ({ ...line, end: Math.min(line.end, head) })),
      { text: last, start: Number((span - tail).toFixed(2)), end: Number(span.toFixed(2)), basis: "customer_instruction" as const },
    ];
  }
  if (/aan het begin/.test(instruction)) {
    return shareByReading(span, usable, "customer_instruction");
  }
  const shots = (options?.shots ?? []).filter((shot) => shot.end - shot.start >= 0.4);
  if (shots.length >= 2) {
    return usable.map((text, index) => {
      const shot = shots[Math.min(index, shots.length - 1)]!;
      return {
        text,
        start: Number(shot.start.toFixed(2)),
        end: Number(shot.end.toFixed(2)),
        basis: "shot_boundary" as const,
      };
    });
  }
  return shareByReading(span, usable, "duration_and_reading_time");
}

function layerRegion(layer: StudioEditLayer, frameW: number, frameH: number): DirectionRegion {
  const measured = measureCustomerText({ text: layer.text, size: layer.size, frameW, frameH, maxWidth: 0.62 });
  return {
    x: layer.x - measured.width / 2,
    y: layer.y - measured.height / 2,
    w: measured.width,
    h: measured.height,
    start: layer.start,
    end: layer.end,
  };
}

export function applyOwnLines(input: {
  edit: StudioMediaEdit;
  lines: string[];
  duration: number;
  blocked?: DirectionRegion[];
  frameW?: number;
  frameH?: number;
  shots?: Array<{ start: number; end: number }>;
  instruction?: string;
}): StudioMediaEdit {
  const frameW = input.frameW ?? 1280;
  const frameH = input.frameH ?? 720;
  const kept = input.edit.layers.filter(layer => hasCaption(layer.text) && (layer.kind === "subtitle" || layer.cta || layer.endCard || (layer.locked && input.lines.some(text => text.trim() === layer.text))));
  const lockedText = new Set(kept.filter((layer) => layer.kind === "text").map((layer) => layer.text));
  const requested: string[] = [];
  const seen = new Set<string>(lockedText);
  for (const line of input.lines) {
    const text = line.trim();
    if (!hasCaption(text) || seen.has(text)) continue;
    seen.add(text);
    requested.push(text);
  }
  const offset = input.edit.trimStart;
  const limit = input.edit.trimEnd ?? input.duration;
  const shots = input.shots?.map(s => ({ start: Math.max(0, s.start - offset), end: Math.min(limit, s.end) - offset })).filter(s => s.end > s.start);
  const timed = timeCustomerLines(limit - offset, requested, { shots, instruction: input.instruction });
  const occupied = [...(input.blocked ?? []), ...input.edit.subjects];
  for (const layer of kept) occupied.push(layerRegion(layer, frameW, frameH));
  if (input.edit.logo) {
    const logo = input.edit.logo;
    occupied.push({
      x: logo.x - logo.scale / 2,
      y: logo.y - logo.scale / 2,
      w: logo.scale,
      h: logo.scale,
      start: logo.start,
      end: logo.end,
    });
  }
  let blockedSomewhere = false;
  let serial = 0;
  const created: StudioEditLayer[] = timed.map(line => {
    do { serial++; } while (kept.some(l => l.id === `auto-${serial}`));
    const previous = input.edit.layers.find((layer) => layer.kind === "text" && !layer.locked && layer.text === line.text);
    const start = previous && previous.start >= offset && previous.start < limit ? previous.start : line.start + offset;
    const end = Math.min(limit, previous && previous.end > start ? previous.end : Math.max(start + .2, line.end + offset));
    const place = chooseTextPosition({
      start,
      end,
      blocked: occupied,
      text: line.text,
      frameW,
      frameH,
    });
    if (!place.clear) blockedSomewhere = true;
    occupied.push({ ...place.box, start, end });
    return {
      ...previous,
      id: `auto-${serial}`,
      kind: "text",
      text: line.text,
      x: place.x,
      y: place.y,
      start,
      end,
      size: place.size,
      locked: false,
      language: previous?.language,
    };
  });
  return {
    ...input.edit,
    placement: "auto",
    timingBasis: timed[0]?.basis ?? "duration_and_reading_time",
    placementNote: blockedSomewhere ? "Er is geen volledig vrije plek. De tekst staat waar ze het minst bedekt." : "",
    layers: [...kept, ...created].slice(0, 8),
  };
}

export function protectArea(edit: StudioMediaEdit, area: DirectionRegion): StudioMediaEdit {
  return {
    ...edit,
    analysisSource: edit.analysisSource === "detected" ? "detected" : "supplied",
    subjects: [...edit.subjects, area].slice(0, 24),
  };
}

/** Extra room around a detection so the text and its shadow stay off the subject, including a white edge around it. */
export const SUBJECT_PAD = 0.045;

/** Local frames spread over the clip. Capped so a long video does not run the detector on every frame. */
export function visionSampleTimes(duration: number, video: boolean): number[] {
  if (!video || duration <= 0.2) return [0];
  const count = Math.min(8, Math.max(4, Math.ceil(duration / 2.5)));
  const times: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const at = index === count - 1 ? Math.max(0, duration - 0.15) : (duration * index) / (count - 1);
    times.push(Number(at.toFixed(2)));
  }
  return [...new Set(times)];
}

export function subjectsFromDetections(samples: DetectionSample[], duration: number): {
  subjects: DirectionRegion[];
  labels: string[];
  source: "detected" | "none";
  unsupported: string[];
} {
  const unsupported = ["face", "hand", "logo", "existing_text"];
  const kept = samples.filter((sample) => PROTECTED_LABELS.has(sample.label) && sample.confidence >= 0.4 && sample.w > 0.02 && sample.h > 0.02);
  if (kept.length === 0) return { subjects: [], labels: [], source: "none", unsupported };
  const grouped = new Map<string, DetectionSample[]>();
  for (const sample of kept) {
    const list = grouped.get(sample.label) ?? [];
    list.push(sample);
    grouped.set(sample.label, list);
  }
  const subjects: DirectionRegion[] = [];
  for (const list of grouped.values()) {
    const ordered = [...list].sort((a, b) => a.time - b.time);
    for (let index = 0; index < ordered.length; index += 1) {
      const current = ordered[index]!;
      const next = ordered[index + 1];
      const end = next ? next.time : Math.max(current.time + 0.4, duration || current.time + 1.5);
      const x = next ? Math.min(current.x, next.x) : current.x;
      const y = next ? Math.min(current.y, next.y) : current.y;
      const right = next ? Math.max(current.x + current.w, next.x + next.w) : current.x + current.w;
      const bottom = next ? Math.max(current.y + current.h, next.y + next.h) : current.y + current.h;
      const left = Math.max(0, x - SUBJECT_PAD);
      const top = Math.max(0, y - SUBJECT_PAD);
      const rightEdge = Math.min(1, right + SUBJECT_PAD);
      const bottomEdge = Math.min(1, bottom + SUBJECT_PAD);
      if (current.label === "person") {
        // Give the upper part of each person extra weight when no free position remains.
        subjects.push({ x: left, y: top, w: rightEdge - left, h: (bottomEdge - top) * .36,
          start: index ? current.time : 0, end: Math.max(current.time + .2, end) });
      }
      subjects.push({
        x: left,
        y: top,
        w: Math.max(0.02, rightEdge - left),
        h: Math.max(0.02, bottomEdge - top),
        start: current.time,
        end: Math.max(current.time + 0.2, end),
      });
    }
  }
  return { subjects: subjects.slice(0, 24), labels: [...new Set(kept.map((sample) => sample.label))], source: "detected", unsupported };
}

const FIXTURE_EN: Record<string, string> = {
  "Ontdek HomeCheff": "Discover HomeCheff",
  "Rechtstreeks uit jouw buurt": "From your neighbourhood",
  "Zelfgemaakt met liefde": "Made with care",
  "Meld je vandaag nog aan": "Join today",
};

export function fixtureTranslation(text: string, language: string): { text: string; translated: boolean } {
  if (language === "nl" || language === "original") return { text, translated: false };
  const known = FIXTURE_EN[text.trim()];
  if (language === "en" && known) return { text: known, translated: true };
  return { text, translated: false };
}

export function visibleWording(text: string): string {
  return text
    .replace(/\{spoken:[^}]*\}/gi, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function duckedMusicVolume(base: number, speaking: boolean): number {
  const safe = Math.max(0, Math.min(1, base));
  if (!speaking) return safe;
  return Number((safe * duckingMusicMultiplier("music_under_voice", true)).toFixed(3));
}

export function duckExpression(base: number, windows: Array<{ start: number; end: number }>): string {
  const quiet = duckedMusicVolume(base, true).toFixed(3);
  const full = Math.max(0, Math.min(1, base)).toFixed(3);
  const active = windows.filter((window) => window.end - window.start >= 0.2);
  if (active.length === 0) return full;
  const test = active.map((window) => `between(t\\,${window.start.toFixed(2)}\\,${window.end.toFixed(2)})`).join("+");
  return `'if(${test}\\,${quiet}\\,${full})'`;
}

export function subtitlesToSrt(layers: StudioEditLayer[], language?: string): string {
  const rows = layers.filter((layer) => layer.kind === "subtitle" && (!language || !layer.language || layer.language === language));
  return rows.map((layer, index) => {
    const stamp = (seconds: number) => {
      const ms = Math.max(0, Math.round(seconds * 1000));
      const h = Math.floor(ms / 3600000);
      const m = Math.floor((ms % 3600000) / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      const milli = ms % 1000;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(milli).padStart(3, "0")}`;
    };
    return `${index + 1}\n${stamp(layer.start)} --> ${stamp(layer.end)}\n${visibleWording(layer.text)}\n`;
  }).join("\n");
}

function moveFirstText(layers: StudioEditLayer[], patch: { x?: number; y?: number }): StudioEditLayer[] {
  const index = layers.findIndex((layer) => layer.kind === "text" && !layer.locked);
  const target = index === -1 ? layers.findIndex((layer) => layer.kind === "text") : index;
  if (target === -1) return layers;
  return layers.map((layer, layerIndex) => (
    layerIndex === target ? { ...layer, ...patch, locked: true } : layer
  ));
}

// Only prepare an edit of the open source. No generation or asset selection.
export function montageInstruction(edit: StudioMediaEdit, command: string, duration: number, voiceSeconds=0) {
  const trim = command.match(/\btot\s+(\d+(?:[.,]\d+)?)\s*seconden/i);
  const hold = command.match(/\b(\d+(?:[.,]\d+)?|een|twee|drie|vier|vijf)\s+seconden\s+(?:stil\s*staan|stilzetten|vasthouden)/i);
  if (!trim || !hold || !/laatste .*beeld/i.test(command)) return null;
  const seconds = Number(trim[1].replace(",","."));
  const freeze = Number(hold[1].replace(",",".")) || ["","een","twee","drie","vier","vijf"].indexOf(hold[1].toLowerCase());
  if (seconds < .4 || seconds > duration || freeze <= 0 || freeze > 30 || voiceSeconds > 30) return null;
  const captions = command.match(/\btoon\s+(.+?)\s+en daarna\s+(.+?)\s+laat\b/i);
  const url = command.match(/\bCTA\b[^\n]*?\bmet\s+((?:[\w-]+\.)+[a-z]{2,}(?:\/[\w/-]+)?)/i);
  if (!captions || !url || edit.layers.some(l=>l.locked || l.cta || l.endCard || l.kind==="subtitle")) return null;
  const freezeSeconds = Math.max(freeze, Math.ceil(voiceSeconds*10)/10);
  const plan = applyOwnLines({edit:{...edit, layers:[], trimStart:0, trimEnd:seconds}, duration:seconds, lines:[captions[1],captions[2]]});
  if (plan.layers.length !== 2) return null;
  plan.freezeSeconds = freezeSeconds;
  plan.layers.push({id:"hold-cta",kind:"text",text:url[1],cta:true,locked:true,x:.5,y:.83,size:5,shadow:true,start:seconds,end:seconds+freezeSeconds});
  if (/stadiongeluid|originele? geluid/i.test(command)) plan.originalVolume=1;
  if (/muziek.*doorlopen/i.test(command)) plan.loopMusic=true;
  if (/fade[- ]?out/i.test(command)) plan.fadeOut=1;
  if (/voice-over|uitspreken|\beva\b/i.test(command)) {
    plan.voiceStart=seconds;
    plan.duckMusic=true;
  }
  return plan;
}

export function applyEditCommand(edit: StudioMediaEdit, command: string, duration: number): StudioMediaEdit {
  const value = command.toLocaleLowerCase("nl")
    .replace(/top left|links boven/g, "linksboven").replace(/top right|rechts boven/g, "rechtsboven")
    .replace(/second text (?:larger|bigger)/g, "tweede tekst groter").replace(/move right/g, "naar rechts")
    .replace(/last three seconds/g, "laatste drie seconden");
  const next = { ...edit, layers: edit.layers.map((layer) => ({ ...layer })) };
  if (/engelse teksten/.test(value)) {
    next.overlayLanguage = "en";
    next.layers = next.layers.map((layer) => {
      if (layer.kind !== "text" || layer.locked) return layer;
      const translated = fixtureTranslation(layer.text, "en");
      return translated.translated ? { ...layer, text: translated.text, language: "en" } : { ...layer, language: "en" };
    });
  }
  if (/ondertiteling nederlands/.test(value)) next.subtitleLanguage = "nl";
  if (/muziek zachter/.test(value)) next.duckMusic = true;
  if (/logo rechtsboven/.test(value)) {
    next.logo = {
      assetId: next.logo?.assetId ?? "",
      x: 0.82,
      y: 0.16,
      start: 0,
      end: duration,
      scale: 0.18,
      locked: false,
    };
  } else if (/rechtsboven/.test(value)) {
    next.layers = moveFirstText(next.layers, { x: 0.78, y: 0.18 });
    next.placement = "manual";
  }
  if (/linksboven/.test(value)) {
    next.layers = moveFirstText(next.layers, { x: 0.22, y: 0.18 });
    next.placement = "manual";
  }
  if (/naar rechts/.test(value)) {
    next.layers = moveFirstText(next.layers, { x: 0.78 });
    next.placement = "manual";
  }
  if (/tweede tekst groter|maak de tweede tekst groter/.test(value)) {
    let seen = 0;
    next.layers = next.layers.map((layer) => {
      if (layer.kind !== "text") return layer;
      seen += 1;
      return seen === 2 ? { ...layer, size: Math.min(8, layer.size + 1) } : layer;
    });
  }
  if (/website/.test(value) && /einde|laatste drie/.test(value)) {
    const target = [...next.layers].reverse().find((layer) => layer.kind === "text" && /website|homecheff/i.test(layer.text));
    if (target) {
      const start = Math.max(0, duration - 3);
      next.layers = next.layers.map((layer) => layer.id === target.id ? { ...layer, start, end: duration } : layer);
      next.timingBasis = "customer_instruction";
    }
  } else if (/aan het begin|laatste drie seconden|aan het einde|product verschijnt|persoon binnenkomt|verdeel/.test(value)) {
    const texts = next.layers.filter((layer) => layer.kind === "text");
    const timed = timeCustomerLines(duration, texts.map((layer) => layer.text), { instruction: value });
    let cursor = 0;
    next.layers = next.layers.map((layer) => {
      if (layer.kind !== "text") return layer;
      const slot = timed[cursor];
      cursor += 1;
      if (!slot || layer.locked) return layer;
      return { ...layer, start: slot.start, end: Math.max(slot.start + 0.4, slot.end) };
    });
    if (timed[0]) next.timingBasis = timed[0].basis;
  }
  if (/ondertiteling iets groter/.test(value)) {
    next.layers = next.layers.map((layer) => (
      layer.kind === "subtitle" ? { ...layer, size: Math.min(8, layer.size + 1) } : layer
    ));
  }
  const five = /vijf seconden/.exec(value);
  if (five) {
    const quoted = command.match(/"([^"]+)"/)?.[1] ?? "Ontdek HomeCheff";
    next.layers = [
      ...next.layers,
      {
        id: "cmd-text",
        kind: "text",
        text: visibleWording(quoted),
        x: 0.5,
        y: 0.2,
        start: 0,
        end: Math.min(duration, 5),
        size: 4,
        locked: false,
        language: next.overlayLanguage,
      },
    ];
  }
  if (/zonder teksten/.test(value)) next.placement = "manual";
  return next.layers === edit.layers && next.duckMusic === edit.duckMusic ? next : next;
}

export function directionDefaults(): Pick<StudioMediaEdit, "voiceLanguage" | "overlayLanguage" | "subtitleLanguage" | "duckMusic" | "logo" | "speech" | "subjects" | "placement"> {
  return {
    voiceLanguage: "nl",
    overlayLanguage: "nl",
    subtitleLanguage: "nl",
    duckMusic: false,
    logo: null,
    speech: [],
    subjects: [],
    placement: "manual",
  };
}

export function withDirectionDefaults(edit: StudioMediaEdit): StudioMediaEdit {
  return { ...emptyMediaEdit(), ...directionDefaults(), ...edit };
}


/**
 * Natural direction for the customer chat.
 * A pose, a spoken close and timed on-screen text stay ordinary settings.
 * Nothing here names a provider or copies one production's script.
 */

export type DirectionKind = "acting" | "spoken-close" | "synced-close" | "overlapping-close";

export type DirectionPlan = {
  kind: DirectionKind;
  scope: "episode" | "scene";
  summary: string;
  acting: string | null;
  spoken: string | null;
  holdSeconds: number | null;
  needsNewPlate: boolean;
  questions: string[];
};

function scopeOf(text: string): "episode" | "scene" {
  if (/(hier|deze scène|deze scene|dit shot)/.test(text)) return "scene";
  return "episode";
}

export function planDirection(message: string): DirectionPlan | null {
  const text = message.toLocaleLowerCase("nl");
  const pose = /(armen over elkaar|hoofd schud|nee schud|strakker staan|zelfverzekerder staan|lichaamstaal|armen gekruist)/.test(text);
  const close = /(aan het einde|naar de camera|vertellen waar|kunnen bestellen|eindtekst|na afloop vertellen|zelfde afsluiting|dezelfde afsluiting)/.test(text);
  const synced = /(terwijl ik|zodra ik|houd die pose|verschijnen terwijl|teksten alvast)/.test(text);
  const overlap = (/(tussendoor|ondertussen|blijven staan|meteen verschijnen|sprekend in beeld)/.test(text) && /(eindtekst|teksten|afsluiting|samen)/.test(text))
    || /(afsluiting iets korter|iets korter zodat|teksten mogen tegelijk|tegelijk verschijnen)/.test(text);
  if (!pose && !close && !synced && !overlap) return null;
  const scope = scopeOf(text);
  const questions: string[] = [];
  let spoken: string | null = null;
  const quoted = message.match(/"([^"]{8,})"/);
  if (quoted) spoken = quoted[1].trim();
  if ((close || synced) && !spoken && !overlap) {
    questions.push("Welke zin moet er aan het einde letterlijk gezegd worden?");
  }
  const acting = pose
    ? "Deze aflevering: zelfverzekerde houding, ontspannen gekruiste armen, korte stilte en een kleine hoofdbeweging bij de weigering. Geen brede lach en geen dans."
    : null;
  const kind: DirectionKind = overlap ? "overlapping-close" : synced ? "synced-close" : close ? "spoken-close" : "acting";
  const summary = [
    scope === "scene" ? "Dit geldt voor deze scène." : "Dit geldt voor deze aflevering. De vaste uitstraling blijft de vaste uitstraling.",
    acting,
    overlap
      ? "Na de punchline begint de eindtekst meteen, tijdens een korte stilte. Jij vertelt ondertussen. Je komt tussendoor even sprekend in beeld; daarvoor en daarna loopt je stem door. Het samenbeeld vervangt de aparte groepsbeweging en de aparte eindkaart. De teksten mogen tegelijk blijven staan. Een kortere zin maakt het filmpje korter. De stem wordt niet versneld. De duur is het laatste einde van de sporen, niet de som van de lagen. Er is geen zwart beeld en er is niets besteld."
      : "",
    !overlap && (close || synced) ? "Na de punchline volgt een korte stilte, daarna een blik naar de camera en een gesproken afsluiting." : "",
    !overlap && synced ? "De teksten verschijnen tijdens het spreken. Bij het genoemde woord komt het samenbeeld, en die pose blijft even staan." : "",
    pose ? "Voor gekruiste armen is een nieuwe bronplaat nodig als die pose nog niet bestaat. Die plaat is nog niet besteld." : "",
  ].filter(Boolean).join(" ");
  return {
    kind,
    scope,
    summary,
    acting,
    spoken,
    holdSeconds: overlap ? null : synced ? 2.5 : null,
    needsNewPlate: pose,
    questions,
  };
}

export function episodeVoiceChange(message: string): { voiceNote: string; keepsDefault: true } | null {
  const text = message.toLocaleLowerCase("nl");
  if (!/(stem|voice)/.test(text)) return null;
  if (!/(deze keer|eenmalig|alleen deze|deze aflevering)/.test(text)) return null;
  return { voiceNote: "Alleen deze aflevering een andere stem. De standaardstem blijft voor de andere afleveringen.", keepsDefault: true };
}
