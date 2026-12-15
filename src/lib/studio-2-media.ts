/**
 * Customer media intake. Technical checks only.
 * Paid understanding is planned here and is not started.
 */

import { createHash } from "node:crypto";
import { HOMECHEFF_VIDEO_MAX_BYTES } from "@/lib/photo-video/encode-capability";
import { SHOWCASE_MAX_IMAGE_BYTES } from "@/lib/showcase-media-rules";
import {
  STUDIO_AUDIO_UPLOAD_MAX_BYTES,
  validateStudioAudioUpload,
} from "@/lib/studio-audio-upload-validation";

export const MEDIA_IMAGE_MAX_BYTES = SHOWCASE_MAX_IMAGE_BYTES;
export const MEDIA_VIDEO_MAX_BYTES = HOMECHEFF_VIDEO_MAX_BYTES;
export const MEDIA_AUDIO_MAX_BYTES = STUDIO_AUDIO_UPLOAD_MAX_BYTES;

const IMAGE_EXT = new Map([
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["png", "image/png"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
]);

const VIDEO_EXT = new Map([
  ["mp4", "video/mp4"],
  ["mov", "video/quicktime"],
  ["webm", "video/webm"],
]);

export type ClassifiedMedia = {
  kind: "image" | "video" | "audio";
  extension: string;
  mimeType: string;
  playback: "image" | "likely" | "unknown";
};

export type MediaRejection = { ok: false; code: string; messageNl: string };

export type MediaAcceptance = { ok: true; media: ClassifiedMedia };

export function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function extensionOf(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return ext.replace(/[^a-z0-9]/g, "");
}

function headerMatches(kind: ClassifiedMedia["kind"], extension: string, bytes: Buffer): boolean {
  if (bytes.length < 12) return false;
  if (kind === "image" && (extension === "jpg" || extension === "jpeg")) {
    return bytes[0] === 0xff && bytes[1] === 0xd8;
  }
  if (kind === "image" && extension === "png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (kind === "image" && extension === "gif") {
    return bytes.toString("ascii", 0, 3) === "GIF";
  }
  if (kind === "image" && extension === "webp") {
    return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  }
  if (kind === "video" && (extension === "mp4" || extension === "mov")) {
    return bytes.toString("ascii", 4, 8) === "ftyp";
  }
  if (kind === "video" && extension === "webm") {
    return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  }
  if (kind === "audio") return true;
  return false;
}

export function classifyCustomerMedia(input: {
  fileName: string;
  bytes: Buffer;
}): MediaAcceptance | MediaRejection {
  if (input.bytes.length <= 0) {
    return { ok: false, code: "EMPTY_FILE", messageNl: "Dit bestand is leeg." };
  }
  const extension = extensionOf(input.fileName);
  if (extension === "heic" || extension === "avif") {
    return {
      ok: false,
      code: "UNSUPPORTED_TYPE",
      messageNl: "HEIC en AVIF kunnen we nog niet inlezen. Gebruik JPG, PNG of WEBP.",
    };
  }
  const imageMime = IMAGE_EXT.get(extension);
  const videoMime = VIDEO_EXT.get(extension);
  if (imageMime) {
    if (input.bytes.length > MEDIA_IMAGE_MAX_BYTES) {
      return { ok: false, code: "FILE_TOO_LARGE", messageNl: "Deze foto is groter dan 10 MB." };
    }
    const media: ClassifiedMedia = { kind: "image", extension, mimeType: imageMime, playback: "image" };
    if (!headerMatches("image", extension, input.bytes)) {
      return { ok: false, code: "INVALID_FILE", messageNl: "Deze foto is beschadigd of geen echte afbeelding." };
    }
    return { ok: true, media };
  }
  if (videoMime) {
    if (input.bytes.length > MEDIA_VIDEO_MAX_BYTES) {
      return { ok: false, code: "FILE_TOO_LARGE", messageNl: "Deze video is groter dan 50 MB." };
    }
    const media: ClassifiedMedia = {
      kind: "video",
      extension,
      mimeType: videoMime,
      playback: extension === "mov" ? "unknown" : "likely",
    };
    if (!headerMatches("video", extension, input.bytes)) {
      return { ok: false, code: "INVALID_FILE", messageNl: "Deze video is beschadigd of geen ondersteund videobestand." };
    }
    return { ok: true, media };
  }
  const audio = validateStudioAudioUpload({ buffer: input.bytes, fileName: input.fileName });
  if (audio.ok) {
    return {
      ok: true,
      media: { kind: "audio", extension: audio.extension, mimeType: audio.contentType, playback: "likely" },
    };
  }
  if (audio.code === "FILE_TOO_LARGE") {
    return { ok: false, code: audio.code, messageNl: "Dit audiobestand is groter dan 25 MB." };
  }
  return {
    ok: false,
    code: "UNSUPPORTED_TYPE",
    messageNl: "Gebruik een foto (JPG, PNG, WEBP, GIF), een video (MP4, MOV, WEBM) of audio (MP3, WAV, M4A).",
  };
}

export function readImageSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG") {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length > 10 && bytes.toString("ascii", 0, 3) === "GIF") {
    return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      const size = bytes.readUInt16BE(offset + 2);
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) };
      }
      if (size < 2) break;
      offset += 2 + size;
    }
  }
  return null;
}

export function aspectLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return "";
  const divisor = gcd(width, height);
  return `${Math.round(width / divisor)}:${Math.round(height / divisor)}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export type TechnicalShot = { start: number; end: number };

/** Luminance cuts are not a storyboard. One span means no internal cut was found. */
export function shotsFromCutTimes(durationSeconds: number, cutTimes: number[]): {
  shots: TechnicalShot[];
  coverage: "full_span" | "partial";
} {
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;
  const cuts = [...new Set(cutTimes.map((value) => Number(value.toFixed(3))))]
    .filter((value) => value > 0.05 && (duration === 0 || value < duration - 0.05))
    .sort((a, b) => a - b);
  const points = [0, ...cuts, duration || cuts[cuts.length - 1] || 0];
  const shots: TechnicalShot[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]!;
    const end = points[index + 1]!;
    if (end - start >= 0.05) shots.push({ start, end });
  }
  if (shots.length === 0 && duration > 0) shots.push({ start: 0, end: duration });
  const covered = shots.reduce((sum, shot) => sum + (shot.end - shot.start), 0);
  return { shots, coverage: duration > 0 && covered + 0.2 >= duration ? "full_span" : "partial" };
}

export type AnalysisPlan = {
  technicalHc: 0;
  semanticHc: null;
  semanticStatus: "not_offered";
  reuseKey: string;
  messageNl: string;
};

/** Same file and same technical pass must not be priced again. Semantic work has no tariff yet. */
export function planMediaAnalysis(contentHash: string): AnalysisPlan {
  return {
    technicalHc: 0,
    semanticHc: null,
    semanticStatus: "not_offered",
    reuseKey: `${contentHash}:technical:v1`,
    messageNl: "Technische gegevens zijn lokaal gelezen. Inhoudelijke analyse start niet vanzelf en heeft nog geen prijs.",
  };
}

export function mediaUseDestinations(kind: "image" | "video" | "audio"): { id: string; role: string; nl: string; en: string }[] {
  if (kind === "audio") {
    return [{ id: "audio", role: "MUSIC_REFERENCE", nl: "Geluid bij een video", en: "Sound for a video" }];
  }
  if (kind === "video") {
    return [
      { id: "reference", role: "REFERENCE_ONLY", nl: "Bewaren als voorbeeld", en: "Keep as an example" },
      { id: "place", role: "ENVIRONMENT_REFERENCE", nl: "Als omgeving", en: "As a place" },
    ];
  }
  return [
    { id: "primary", role: "PRIMARY_CHARACTER", nl: "Foto van jezelf", en: "Photo of you" },
    { id: "clothing", role: "CLOTHING_REFERENCE", nl: "Als kleding", en: "As clothing" },
    { id: "place", role: "ENVIRONMENT_REFERENCE", nl: "Als omgeving", en: "As a place" },
    { id: "product", role: "PRODUCT_REFERENCE", nl: "Als product", en: "As a product" },
    { id: "second", role: "SECONDARY_CHARACTER", nl: "Als andere persoon", en: "As another person" },
  ];
}
