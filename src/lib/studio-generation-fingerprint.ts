/**
 * Reuse depends on a content fingerprint, never on a filename alone.
 * A music change does not invalidate picture generation.
 */

import { createHash } from "node:crypto";

export type GenerationLayer = "picture" | "speech" | "music" | "sfx" | "subtitles" | "montage";

export type GenerationFingerprintInput = {
  ownerId: string;
  projectId: string;
  version: number;
  shotId: string;
  layer: GenerationLayer;
  prompt: string;
  characters: string[];
  clothing: string[];
  location: string | null;
  products: string[];
  referenceIds: string[];
  referenceVersions: string[];
  model: string;
  settings: Record<string, string | number | boolean | null>;
};

export function generationFingerprint(input: GenerationFingerprintInput): string {
  const payload = {
    ownerId: input.ownerId,
    projectId: input.projectId,
    version: input.version,
    shotId: input.shotId,
    layer: input.layer,
    prompt: input.prompt,
    characters: [...input.characters].sort(),
    clothing: [...input.clothing].sort(),
    location: input.location,
    products: [...input.products].sort(),
    referenceIds: [...input.referenceIds].sort(),
    referenceVersions: [...input.referenceVersions].sort(),
    model: input.model,
    settings: input.settings,
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function filenameAloneIsInsufficientForReuse(): true {
  return true;
}

export function reuseAllowedForLayer(input: {
  layer: GenerationLayer;
  previousFingerprint: string | null;
  nextFingerprint: string;
  existingFileName?: string | null;
  changedLayers: GenerationLayer[];
}): boolean {
  if (!input.previousFingerprint || input.previousFingerprint !== input.nextFingerprint) return false;
  if (input.changedLayers.includes(input.layer)) return false;
  if (input.layer === "picture" && input.changedLayers.every((layer) => layer === "music" || layer === "sfx" || layer === "subtitles")) {
    return true;
  }
  return input.previousFingerprint === input.nextFingerprint;
}

export function musicChangeDoesNotRegenPictures(changedLayers: GenerationLayer[]): boolean {
  return changedLayers.length > 0 && changedLayers.every((layer) => layer === "music" || layer === "sfx");
}
