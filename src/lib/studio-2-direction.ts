/**
 * Local direction for an uploaded video.
 * Placement uses safe areas and known regions. Timing uses duration and reading time.
 * It does not claim to understand the scene.
 */

import { resolveSafeAreaSpec } from "@/lib/homecheff-presentation-foundation";
import { duckingMusicMultiplier } from "@/lib/studio-audio-mix-timeline";
import {
  emptyMediaEdit,
  type StudioEditLayer,
  type StudioMediaEdit,
} from "@/lib/studio-2-media-edit";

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
];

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

export function chooseTextPosition(input: {
  start: number;
  end: number;
  blocked: DirectionRegion[];
  margin?: number;
}): { x: number; y: number; clear: boolean } {
  const margin = input.margin ?? safeMargin();
  const active = input.blocked.filter((region) => intervalsOverlap(input.start, input.end, region.start, region.end));
  for (const candidate of CANDIDATES) {
    const box = textBox(candidate.x, candidate.y);
    const inside = box.x >= margin && box.y >= margin && box.x + box.w <= 1 - margin && box.y + box.h <= 0.7;
    if (!inside) continue;
    if (active.some((region) => overlaps(box, region))) continue;
    return { ...candidate, clear: true };
  }
  return { x: 0.5, y: 0.18, clear: false };
}

export function timeCustomerLines(duration: number, lines: string[]): Array<{
  text: string;
  start: number;
  end: number;
  basis: "duration_and_reading_time";
}> {
  const usable = lines.map((line) => line.trim()).filter(Boolean).slice(0, 4);
  const span = Math.max(1, duration);
  if (usable.length === 0) return [];
  const weights = usable.map((line) => Math.min(6, Math.max(2, line.length / 14)));
  const weightSum = weights.reduce((sum, value) => sum + value, 0);
  let cursor = 0;
  return usable.map((text, index) => {
    const share = (weights[index]! / weightSum) * span;
    const start = cursor;
    const end = index === usable.length - 1 ? span : Math.min(span, cursor + share);
    cursor = end;
    return { text, start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), basis: "duration_and_reading_time" as const };
  });
}

export function applyOwnLines(input: {
  edit: StudioMediaEdit;
  lines: string[];
  duration: number;
  blocked?: DirectionRegion[];
}): StudioMediaEdit {
  const kept = input.edit.layers.filter((layer) => layer.kind === "subtitle" || layer.locked);
  const timed = timeCustomerLines(input.duration, input.lines);
  const occupied = [...(input.blocked ?? []), ...input.edit.subjects];
  for (const layer of kept) {
    occupied.push({ x: layer.x - 0.16, y: layer.y - 0.06, w: 0.32, h: 0.12, start: layer.start, end: layer.end });
  }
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
  const created: StudioEditLayer[] = timed.map((line, index) => {
    const place = chooseTextPosition({ start: line.start, end: line.end, blocked: occupied });
    occupied.push({ x: place.x - 0.16, y: place.y - 0.06, w: 0.32, h: 0.12, start: line.start, end: line.end });
    return {
      id: `auto-${index + 1}`,
      kind: "text",
      text: line.text,
      x: place.x,
      y: place.y,
      start: line.start,
      end: Math.max(line.start + 0.4, line.end),
      size: 4,
      locked: false,
      language: input.edit.overlayLanguage,
    };
  });
  return { ...input.edit, placement: "auto", layers: [...kept, ...created] };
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

export function applyEditCommand(edit: StudioMediaEdit, command: string, duration: number): StudioMediaEdit {
  const value = command.toLocaleLowerCase("nl");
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
  }
  if (/naar rechts/.test(value)) {
    next.layers = next.layers.map((layer, index) => (
      layer.kind === "text" && index === next.layers.findIndex((item) => item.kind === "text")
        ? { ...layer, x: 0.78, locked: true }
        : layer
    ));
    next.placement = "manual";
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
