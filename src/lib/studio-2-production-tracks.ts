/**
 * Which existing source files can be edited separately, and which tracks a sentence touches.
 * Paths stay references. This module does not copy media or call a provider.
 */

export type SourceLayer = {
  kind: string;
  path?: string;
  label?: string;
  present?: boolean;
  separateFromMix?: boolean;
};

export type Recovery = "full" | "partial" | "export-only";

export type EditableTrack = {
  kind: "video" | "voice" | "music" | "subtitle" | "logo" | "end-card";
  label: string;
  separate: boolean;
};

function ownFile(layer: SourceLayer, kinds: string[]): boolean {
  const named = kinds.some((kind) => layer.kind === kind || layer.kind.startsWith(`${kind}-`) || layer.kind.startsWith(kind));
  if (!named) return false;
  if (layer.separateFromMix === false) return false;
  return layer.separateFromMix === true || Boolean(layer.path);
}

export function recoverTracks(layers: SourceLayer[]): { recovery: Recovery; tracks: EditableTrack[] } {
  const present = layers.filter((layer) => layer.present !== false && layer.kind);
  const tracks: EditableTrack[] = [
    { kind: "video", label: "Beeld", separate: present.some((layer) => ownFile(layer, ["picture", "clip", "video"])) },
    { kind: "voice", label: "Stem", separate: present.some((layer) => ownFile(layer, ["voice"])) },
    { kind: "music", label: "Muziek", separate: present.some((layer) => ownFile(layer, ["music"])) },
    { kind: "subtitle", label: "Ondertiteling", separate: present.some((layer) => ownFile(layer, ["timeline", "subtitle"])) },
    { kind: "logo", label: "Logo", separate: present.some((layer) => ownFile(layer, ["logo"])) },
    { kind: "end-card", label: "Eindkaart", separate: present.some((layer) => ownFile(layer, ["end-card"])) },
  ];
  const separateCount = tracks.filter((track) => track.separate).length;
  const recovery: Recovery = tracks.every((track) => track.separate)
    ? "full"
    : separateCount > 0
      ? "partial"
      : "export-only";
  return { recovery, tracks };
}

export type TrackPlan = {
  changed: string[];
  reused: string[];
  rerender: string[];
  regenerate: string[];
  local: boolean;
  external: "none" | "speech" | "lipsync";
  confirm: boolean;
};

const KEEP: TrackPlan = {
  changed: [],
  reused: ["beeld", "stem", "muziek", "ondertitel"],
  rerender: [],
  regenerate: [],
  local: false,
  external: "none",
  confirm: false,
};

/** Names the tracks a customer sentence changes. It does not render. */
export function planTrackEdit(message: string): TrackPlan {
  const text = message.toLocaleLowerCase("nl");
  if (/ongedaan|vorige was leuker/.test(text)) return KEEP;
  if (/zonder ondertitel/.test(text)) {
    return { ...KEEP, changed: ["ondertitel"], reused: ["beeld", "stem", "muziek"], rerender: ["export zonder ondertitel"], local: true };
  }
  if (/engelse ondertitel/.test(text)) {
    return { ...KEEP, changed: ["ondertitel"], reused: ["beeld", "stem", "muziek"], rerender: ["ondertitel"], local: true, confirm: true };
  }
  if (/muziek/.test(text) && /(zachter|harder|eerder|later|volume)/.test(text)) {
    return { ...KEEP, changed: ["muziek"], reused: ["beeld", "stem", "ondertitel"], rerender: ["mix"], local: true, confirm: true };
  }
  if (/logo/.test(text)) {
    return { ...KEEP, changed: ["logo"], reused: ["beeld", "stem", "muziek", "ondertitel"], rerender: ["logo"], local: true };
  }
  if (/telefoon|website|eindkaart/.test(text)) {
    return { ...KEEP, changed: ["eindkaart"], reused: ["beeld", "stem", "muziek"], rerender: ["eindkaart"], local: true };
  }
  if (/ondertitel|onderaan|tomaat/.test(text)) {
    return { ...KEEP, changed: ["ondertitel"], reused: ["beeld", "stem", "lipsync", "muziek"], rerender: ["ondertitel"], local: true };
  }
  if (/zeg|in plaats van/.test(text)) {
    return {
      ...KEEP,
      changed: ["stem", "lipsync", "ondertitel"],
      reused: ["beeld", "muziek"],
      rerender: [],
      regenerate: ["spraak", "lipsync"],
      local: false,
      external: "lipsync",
      confirm: true,
    };
  }
  if (/scène|scene/.test(text) && /vorige|versie/.test(text)) {
    return { ...KEEP, changed: ["scène"], reused: ["overige scènes", "stem", "muziek"], rerender: ["scène"], local: true };
  }
  return KEEP;
}
