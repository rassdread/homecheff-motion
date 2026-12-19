/**
 * Layers a production keeps so a later edit does not depend on one mixed file.
 * Paths are relative to the private comedy media root. This list does not copy files.
 */

export type SourceLayerKind =
  | "upload"
  | "character"
  | "picture"
  | "scene-plate"
  | "motion"
  | "lipsync"
  | "voice-line"
  | "voice-recording"
  | "voice-clone"
  | "music"
  | "effect"
  | "ambience"
  | "subtitle"
  | "text"
  | "logo"
  | "end-card"
  | "timeline"
  | "direction"
  | "final-mixed";

export type SourceLayerRef = {
  kind: SourceLayerKind;
  path: string;
  label: string;
  separateFromMix: boolean;
};

export const COMEDY_SOURCE_LAYERS: SourceLayerRef[] = [
  { kind: "final-mixed", path: "phase4f9/film/4f19/definitief.mp4", label: "4F.19", separateFromMix: false },
  { kind: "picture", path: "phase4f9/film/4f17/definitief.mp4", label: "4F.17 schoon beeld", separateFromMix: false },
  { kind: "picture", path: "phase4f9/film/4f18/definitief.mp4", label: "4F.18 afgekeurde positie", separateFromMix: false },
  { kind: "music", path: "phase4f9/film/4f13/reggae-instrumental.mp3", label: "Gegenereerde reggae", separateFromMix: true },
  { kind: "music", path: "phase4f9/film/reggae-cc0-oga.mp3", label: "Reggae", separateFromMix: true },
  { kind: "voice-line", path: "phase4f9/audio/cheff-produce.mp3", label: "CHEFF opgenomen regel", separateFromMix: true },
  { kind: "voice-line", path: "phase4f9/audio/rasta-grown.mp3", label: "Rasta opgenomen regel", separateFromMix: true },
  { kind: "voice-recording", path: "sergio-nl-voice/sergio-nl-training.mp3", label: "Sergio lokale opname", separateFromMix: true },
  { kind: "voice-clone", path: "sergio-nl-voice/sergio-nl-clone.json", label: "Sergio bestaande kloon", separateFromMix: true },
  { kind: "timeline", path: "phase4f9/film/timeline.json", label: "Tijdlijn", separateFromMix: true },
  { kind: "logo", path: "phase4f9/film/4f17/parts/logo.png", label: "Logo", separateFromMix: true },
  { kind: "end-card", path: "phase4f9/film/4f14/parts/endcard.png", label: "Eindkaart", separateFromMix: true },
  { kind: "scene-plate", path: "phase4f9/cheff-garden-plate-v3.png", label: "Tuin", separateFromMix: true },
  { kind: "character", path: "sergio-references/HomeCheff-The-Journey-CHEFF-source.jpg", label: "CHEFF", separateFromMix: true },
  { kind: "character", path: "ref-rasta.png", label: "Rasta", separateFromMix: true },
  { kind: "character", path: "sergio-references/sergio-face-master.png", label: "Sergio", separateFromMix: true },
  { kind: "character", path: "phase4f4m/rasta-outfit.png", label: "Rasta kleding", separateFromMix: true },
  { kind: "lipsync", path: "phase4f9/lipsync/sergio-dry-4f13.json", label: "Sergio lipsync", separateFromMix: true },
  { kind: "motion", path: "phase4f9/motion/group-dance-4f13.json", label: "Groepsdans", separateFromMix: true },
  { kind: "subtitle", path: "phase4f9/film/4f14/parts/sub-punch.png", label: "Ondertitel", separateFromMix: true },
];

export const FUTURE_PRODUCTION_LAYERS: SourceLayerKind[] = [
  "upload",
  "character",
  "picture",
  "scene-plate",
  "motion",
  "lipsync",
  "voice-line",
  "music",
  "effect",
  "ambience",
  "subtitle",
  "text",
  "logo",
  "end-card",
  "timeline",
  "direction",
];
