/**
 * Customer edit recipe for an uploaded photo or video.
 * The original file stays. Timing here is the same data the preview and the export use.
 */

import { containedAnchor, ffmpegTextPaint, fontPixels, frameForFormat, measureCustomerText } from "@/lib/studio-2-text-measure";

export type StudioEditLayer = {
  id: string;
  kind: "text" | "subtitle";
  text: string;
  x: number;
  y: number;
  start: number;
  end: number;
  size: number;
  color?: string;
  align?: "left" | "center" | "right";
  shadow?: boolean;
  cta?: boolean;
  endCard?: "solid" | "studio";
  cardSeconds?: number;
  locked?: boolean;
  language?: string;
};

export type StudioEditLogo = {
  assetId: string;
  x: number;
  y: number;
  start: number;
  end: number;
  scale: number;
  locked?: boolean;
};

export type StudioSpeechWindow = { start: number; end: number };

export type StudioSubject = {
  x: number;
  y: number;
  w: number;
  h: number;
  start: number;
  end: number;
};

export type StudioMediaEdit = {
  version: 1;
  trimStart: number;
  trimEnd: number | null;
  freezeSeconds: number;
  loopMusic: boolean;
  fadeIn: number;
  fadeOut: number;
  originalVolume: number;
  musicAssetId: string | null;
  musicStart: number;
  musicEnd: number | null;
  musicVolume: number;
  voiceAssetId: string | null;
  voiceVolume: number;
  voiceStart: number;
  voiceLanguage: string;
  overlayLanguage: string;
  subtitleLanguage: string;
  duckMusic: boolean;
  placement: "auto" | "manual";
  logo: StudioEditLogo | null;
  speech: StudioSpeechWindow[];
  subjects: StudioSubject[];
  voiceChoice: string;
  textStyle: string;
  format: "original" | "16:9" | "9:16" | "1:1" | "4:5";
  analysisSource: "none" | "supplied" | "detected";
  analysisKey: string;
  backgroundLuma: number | null;
  timingBasis: string;
  placementNote: string;
  layers: StudioEditLayer[];
};

export type StudioEditExport = {
  id: string;
  key: string;
  clean: boolean;
  title: string;
};

const LAYER_KINDS = new Set(["text", "subtitle"]);

export function emptyMediaEdit(): StudioMediaEdit {
  return {
    version: 1,
    trimStart: 0,
    trimEnd: null,
    freezeSeconds: 0, loopMusic: false, fadeIn: 0, fadeOut: 0,
    originalVolume: 1,
    musicAssetId: null,
    musicStart: 0, musicEnd: null,
    musicVolume: 0.35,
    voiceAssetId: null,
    voiceVolume: 1,
    voiceStart: 0,
    voiceLanguage: "nl",
    overlayLanguage: "nl",
    subtitleLanguage: "nl",
    duckMusic: false,
    placement: "manual",
    logo: null,
    speech: [],
    subjects: [],
    voiceChoice: "original",
    textStyle: "",
    format: "original",
    analysisSource: "none",
    analysisKey: "",
    backgroundLuma: null,
    timingBasis: "",
    placementNote: "",
    layers: [],
  };
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function parseMediaEdit(value: unknown): StudioMediaEdit {
  const base = emptyMediaEdit();
  if (!value || typeof value !== "object" || Array.isArray(value)) return base;
  const row = value as Record<string, unknown>;
  const layers = Array.isArray(row.layers) ? row.layers : [];
  return {
    version: 1,
    trimStart: num(row.trimStart, 0, 0, 600),
    trimEnd: row.trimEnd == null || row.trimEnd === "" ? null : num(row.trimEnd, 0, 0, 600),
    freezeSeconds: num(row.freezeSeconds, 0, 0, 30),
    loopMusic: row.loopMusic === true,
    fadeIn: num(row.fadeIn, 0, 0, 10),
    fadeOut: num(row.fadeOut, 0, 0, 10),
    originalVolume: num(row.originalVolume, 1, 0, 1),
    musicAssetId: typeof row.musicAssetId === "string" && row.musicAssetId ? row.musicAssetId : null,
    musicStart: num(row.musicStart,0,0,650),
    musicEnd: row.musicEnd == null ? null : num(row.musicEnd,0,0,650),
    musicVolume: num(row.musicVolume, 0.35, 0, 1),
    voiceAssetId: typeof row.voiceAssetId === "string" && row.voiceAssetId ? row.voiceAssetId : null,
    voiceVolume: num(row.voiceVolume, 1, 0, 1),
    voiceStart: num(row.voiceStart, 0, 0, 600),
    layers: layers.slice(0, 8).flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const layer = item as Record<string, unknown>;
      const kind = layer.kind === "subtitle" ? "subtitle" : layer.kind === "text" ? "text" : null;
      if (!kind || !LAYER_KINDS.has(kind)) return [];
      const start = num(layer.start, 0, 0, 600);
      const end = Math.max(start + 0.2, num(layer.end, start + 3, 0, 600));
      return [{
        id: typeof layer.id === "string" && layer.id ? layer.id.slice(0, 40) : `laag-${start}`,
        kind,
        text: typeof layer.text === "string" ? layer.text.replace(/[\r\n]/g, " ").slice(0, 180) : "",
        x: num(layer.x, 0.5, 0, 1),
        y: num(layer.y, kind === "subtitle" ? 0.82 : 0.22, 0, 1),
        start,
        end,
        size: num(layer.size, kind === "subtitle" ? 3 : 4, 1, 8),
        color: typeof layer.color === "string" && /^#[0-9a-f]{6}$/i.test(layer.color) ? layer.color : undefined,
        align: layer.align === "left" || layer.align === "right" ? layer.align : "center",
        shadow: typeof layer.shadow === "boolean" ? layer.shadow : undefined,
        cta: layer.cta === true,
        endCard: layer.endCard === "studio" || layer.endCard === "solid" ? layer.endCard : undefined,
        cardSeconds: num(layer.cardSeconds, 2, 0.5, 15),
        locked: layer.locked === true,
        language: typeof layer.language === "string" ? layer.language.slice(0, 12) : undefined,
      }];
    }),
    voiceLanguage: typeof row.voiceLanguage === "string" ? row.voiceLanguage.slice(0, 12) : "nl",
    overlayLanguage: typeof row.overlayLanguage === "string" ? row.overlayLanguage.slice(0, 12) : "nl",
    subtitleLanguage: typeof row.subtitleLanguage === "string" ? row.subtitleLanguage.slice(0, 12) : "nl",
    duckMusic: row.duckMusic === true,
    placement: row.placement === "auto" ? "auto" : "manual",
    voiceChoice: typeof row.voiceChoice === "string" ? row.voiceChoice.slice(0, 40) : "original",
    logo: logoFrom(row.logo),
    speech: windowsFrom(row.speech),
    subjects: subjectsFrom(row.subjects),
    textStyle: typeof row.textStyle === "string" ? row.textStyle.slice(0, 24) : "",
    format: row.format === "16:9" || row.format === "9:16" || row.format === "1:1" || row.format === "4:5" ? row.format : "original",
    analysisSource: row.analysisSource === "detected" || row.analysisSource === "supplied" ? row.analysisSource : "none",
    analysisKey: typeof row.analysisKey === "string" ? row.analysisKey.slice(0, 80) : "",
    backgroundLuma: typeof row.backgroundLuma === "number" && Number.isFinite(row.backgroundLuma) ? num(row.backgroundLuma, 40, 0, 255) : null,
    timingBasis: typeof row.timingBasis === "string" ? row.timingBasis.slice(0, 40) : "",
    placementNote: typeof row.placementNote === "string" ? row.placementNote.slice(0, 180) : "",
  };
}

function logoFrom(value: unknown): StudioEditLogo | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.assetId !== "string" || !row.assetId) return null;
  const start = num(row.start, 0, 0, 600);
  return {
    assetId: row.assetId,
    x: num(row.x, 0.82, 0, 1),
    y: num(row.y, 0.16, 0, 1),
    start,
    end: Math.max(start + 0.2, num(row.end, 600, 0, 600)),
    scale: num(row.scale, 0.18, 0.05, 0.5),
    locked: row.locked === true,
  };
}

function windowsFrom(value: unknown): StudioSpeechWindow[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const start = num(row.start, 0, 0, 600);
    return [{ start, end: Math.max(start + 0.2, num(row.end, start + 1, 0, 600)) }];
  });
}

function subjectsFrom(value: unknown): StudioSubject[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 24).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const start = num(row.start, 0, 0, 600);
    return [{
      x: num(row.x, 0, 0, 1),
      y: num(row.y, 0, 0, 1),
      w: num(row.w, 0.2, 0.02, 1),
      h: num(row.h, 0.3, 0.02, 1),
      start,
      end: Math.max(start + 0.2, num(row.end, start + 1, 0, 600)),
    }];
  });
}

export function hasCaption(text: string) {
  return !!text.trim() && !/^(tekst|text|ondertitel|subtitle)$/i.test(text.trim());
}

export function timedLayers(layers: StudioEditLayer[], start: number, end: number) {
  const card = layers.find(layer => layer.endCard && hasCaption(layer.text));
  const visible = layers.filter(layer => !layer.endCard && hasCaption(layer.text) && layer.end > start && layer.start < end)
    .map(layer => ({ ...layer, start: Math.max(start, layer.start), end: Math.min(layer.end, end) }));
  if (card) visible.push({ ...card, start: end, end: end + (card.cardSeconds ?? 3) });
  return visible;
}

// Reuse the Beach Party closing layout without embedding private footage or audio.
export function closingArtwork(layer: StudioEditLayer, width: number, height: number) {
  const studio = layer.endCard === "studio";
  const en = layer.language === "en";
  const fr = layer.language === "fr";
  const escape = (line: string) => line.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const h = Math.round(720 * height / width);
  const scale = Math.min(1, h / 860);
  const lines = measureCustomerText({ text: layer.text, size: 7, frameW: 360, frameH: 640, maxWidth: .78 }).lines;
  const font = Math.min(60, 990 / Math.max(1, ...lines.map(line => line.length)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 720 ${h}">
    <defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#10372b"/><stop offset="1" stop-color="#071f15"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="${studio ? "url(#bg)" : "#142033"}"/>
    <g transform="translate(360 ${h/2}) scale(${scale})" font-family="DejaVu Sans,Arial,sans-serif" font-weight="bold" text-anchor="middle" fill="#fffbed">
    ${studio ? `<path stroke="#ffda54" stroke-width="5" d="M-66 -360h35"/><path stroke="#7cf9ce" stroke-width="5" d="M-18 -360h36"/><path stroke="#ff8887" stroke-width="5" d="M31 -360h35"/>
    <text y="-275" font-size="38">${en ? "Enjoyed watching?" : fr ? "Ça vous a plu ?" : "Leuk om te zien?"}</text>
    <text y="-60" font-size="44">${en ? "Transform your own." : fr ? "Transformez les vôtres." : "Maak je eigen video."}</text>
    <text y="38" font-size="30"><tspan fill="#91ebaf">${en ? "Music" : fr ? "Musique" : "Muziek"}</tspan><tspan fill="#7cf9ce"> · Voice-over · </tspan><tspan fill="#ff9090">Video editing</tspan></text>
    <path d="M-265 115h530" stroke="#396659" stroke-width="2"/>
    <text y="225" font-size="50">HomeCheff Studio</text>
    <rect x="-223" y="278" rx="40" width="446" height="80" fill="#7cf9ce"/>
    <text y="330" fill="#08291e" font-size="32">studio.homecheff.eu</text>` : ""}
    ${lines.map((line, i) => `<text fill="${studio ? "#ffdf63" : "#ffffff"}" font-size="${font}" y="${(studio ? -155 : 0) + (i-(lines.length-1)/2)*font*1.1}">${escape(line)}</text>`).join("")}
    </g></svg>`;
}

export function layerColor(layer: StudioEditLayer, style: string) {
  return layer.color ?? (layer.endCard ? "#ffffff" :
    ({ social: "#ffda45", cta: "#4affaa", story: "#ffdfbd", quote: "#d6ebff" } as Record<string, string>)[style]);
}

export function layerVisibleAt(layer: Pick<StudioEditLayer, "start" | "end">, timeSeconds: number): boolean {
  return timeSeconds >= layer.start && timeSeconds < layer.end;
}

export function outputWindow(input: {
  trimStart: number;
  trimEnd: number | null;
  duration: number;
}): { start: number; end: number; seconds: number } {
  const duration = Math.max(0, input.duration);
  const start = Math.min(Math.max(0, input.trimStart), duration);
  const requested = input.trimEnd == null ? duration : input.trimEnd;
  const end = Math.min(duration, Math.max(start, requested));
  const seconds = Math.max(0, end - start);
  return { start, end, seconds: seconds < 0.4 && duration >= 0.4 ? Math.min(duration - start, Math.max(seconds, 0.4)) : seconds };
}

export function layerOnOutput(
  layer: Pick<StudioEditLayer, "start" | "end">,
  trimStart: number,
  trimEnd: number
): { start: number; end: number } | null {
  const start = Math.max(layer.start, trimStart);
  const end = Math.min(layer.end, trimEnd);
  if (end - start < 0.15) return null;
  return { start: start - trimStart, end: end - trimStart };
}

export function editIntentFromPrompt(prompt: string): "text" | "subtitle" | "trim" | "logo" | "music" | null {
  const value = prompt.toLocaleLowerCase("nl");
  if (/ondertitel/.test(value)) return "subtitle";
  if (/tekst|titel/.test(value)) return "text";
  if (/korter|inkort|snij/.test(value)) return "trim";
  if (/logo/.test(value)) return "logo";
  if (/muziek|music|soundtrack/.test(value)) return "music";
  return null;
}

export function cropRectFrom(input: {
  left: unknown;
  top: unknown;
  width: unknown;
  height: unknown;
  imageWidth: number;
  imageHeight: number;
}): { left: number; top: number; width: number; height: number } | null {
  const left = Math.floor(num(input.left, -1, 0, input.imageWidth));
  const top = Math.floor(num(input.top, -1, 0, input.imageHeight));
  const width = Math.floor(num(input.width, 0, 1, input.imageWidth));
  const height = Math.floor(num(input.height, 0, 1, input.imageHeight));
  if (input.left == null || input.top == null || input.width == null || input.height == null) return null;
  if (left + width > input.imageWidth || top + height > input.imageHeight) return null;
  if (width < 8 || height < 8) return null;
  return { left, top, width, height };
}

export function findExportByKey(rows: StudioEditExport[], key: string): StudioEditExport | null {
  return rows.find((row) => row.key === key) ?? null;
}

function escapeDrawtext(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "'\\''").replace(/%/g, "\\%");
}

function escapeFilterPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "'\\''");
}

function formatFilter(format: string): string {
  if (format === "16:9") return "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720";
  if (format === "9:16") return "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280";
  if (format === "1:1") return "scale=720:720:force_original_aspect_ratio=increase,crop=720:720";
  if (format === "4:5") return "scale=720:900:force_original_aspect_ratio=increase,crop=720:900";
  return "scale=trunc(iw/2)*2:trunc(ih/2)*2";
}

export function drawtextChain(input: {
  layers: StudioEditLayer[];
  trimStart: number;
  trimEnd: number;
  fontPath: string;
  clean: boolean;
  frameW?: number;
  frameH?: number;
  textStyle?: string;
  format?: string;
  backgroundLuma?: number | null;
  textFile?: (line: string) => string;
}): string {
  const format = input.format ?? "original";
  if (input.clean) return formatFilter(format);
  const font = escapeFilterPath(input.fontPath);
  const frame = frameForFormat(format, input.frameW ?? 1280, input.frameH ?? 720);

  const parts = [formatFilter(format)];
  for (const layer of timedLayers(input.layers, input.trimStart, input.trimEnd)) {
    if (layer.endCard) continue;
    const style = layer.kind === "text" ? input.textStyle ?? "" : "";
    const paint = ffmpegTextPaint(style, input.backgroundLuma ?? 40);
    const color = layerColor(layer, style);
    if (color && /^#[0-9a-f]{6}$/i.test(color)) paint.fontcolor = color.replace("#", "0x");
    if (layer.shadow != null) paint.shadow = layer.shadow ? ":shadowcolor=black@0.8:shadowx=2:shadowy=2" : "";
    const text = layer.text.trim();
    const window = layerOnOutput(layer, input.trimStart, input.trimEnd);
    if (!text || !window) continue;
    const measured = measureCustomerText({ text, size: layer.size, frameW: frame.w, frameH: frame.h, maxWidth: layer.kind === "subtitle" ? 0.84 : 0.62 });
    const anchor = containedAnchor(
      layer.x,
      layer.kind === "subtitle" ? Math.max(layer.y, 0.72) : layer.y,
      measured.width,
      measured.height,
    );
    const size = fontPixels(layer.size, frame.w, frame.h);
    const start = window.start.toFixed(2);
    const fade = `min(1\\,min((t-${start})/0.25\\,(${window.end.toFixed(2)}-t)/0.25))`;
    const yBase = `(h*${anchor.y.toFixed(3)}-text_h/2)`;
    const yExpr = paint.animation === "slide"
      ? `'if(lt(t-${start}\\,0.25)\\,${yBase}+h*0.035*(1-(t-${start})/0.25)\\,${yBase})'`
      : yBase;
    const x = layer.align === "left" ? `w*${(anchor.x - measured.width / 2).toFixed(4)}`
      : layer.align === "right" ? `w*${(anchor.x + measured.width / 2).toFixed(4)}-text_w` : `w*${anchor.x.toFixed(4)}-text_w/2`;
    const lines = input.textFile ? measured.lines : [measured.lines.join("\n")];
    lines.forEach((line, index) => {
      const source = input.textFile ? `textfile='${escapeFilterPath(input.textFile(line))}':expansion=none` : `text='${escapeDrawtext(line)}'`;
      const offset = (index - (lines.length - 1) / 2) * size * 1.25;
      parts.push(
        `drawtext=fontfile='${font}':${source}:fontsize=${size}:fontcolor=${paint.fontcolor}:borderw=${paint.borderw}:bordercolor=${paint.bordercolor}${paint.box}${paint.shadow}:alpha='${fade}':x=(${x}):y=${yExpr}+(${offset}):enable='between(t\\,${start}\\,${window.end.toFixed(2)})*lt(t\\,${window.end.toFixed(2)})'`
      );
    });
  }
  return parts.join(",");
}
