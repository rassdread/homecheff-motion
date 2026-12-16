/**
 * Sparse facial preparation. A viewpoint can exist without every mouth shape.
 * Rear views do not store speech shapes. Nothing here starts a paid generation.
 */

export const FACIAL_VIEWPOINTS = [
  "front",
  "threeQuarterLeft",
  "threeQuarterRight",
  "profileLeft",
  "profileRight",
  "slightUp",
  "slightDown",
] as const;

export type FacialViewpoint = (typeof FACIAL_VIEWPOINTS)[number];

export const SPEECH_SHAPES = ["A", "B", "C", "D", "E", "F", "G", "H", "X"] as const;

export type SpeechShape = (typeof SPEECH_SHAPES)[number];

export type MouthAssetStatus = "approved" | "local_candidate" | "provider_candidate" | "missing" | "unsupported";

export type PoseMouthAsset = {
  viewpoint: FacialViewpoint;
  shape: SpeechShape;
  status: MouthAssetStatus;
  ownerId: string;
};

export type CharacterFaceCalibration = {
  characterId: string;
  maxJawDropPx: number;
  cheekShare: number;
  mouthWidthPx: number;
};

export const CHEFF_FACE_CALIBRATION: CharacterFaceCalibration = {
  characterId: "cheff",
  maxJawDropPx: 25,
  cheekShare: 0.25,
  mouthWidthPx: 57,
};

export const RASTA_FACE_CALIBRATION: CharacterFaceCalibration = {
  characterId: "rasta",
  maxJawDropPx: 18,
  cheekShare: 0.15,
  mouthWidthPx: 48,
};

/** A rear view is not stored here. The mouth is not visible, so it needs no speech shapes. */
export function selectSpeechAsset(input: {
  assets: PoseMouthAsset[];
  viewpoint: FacialViewpoint;
  shape: SpeechShape;
  ownerId: string;
}): PoseMouthAsset | null {
  return input.assets.find((asset) =>
    asset.ownerId === input.ownerId &&
    asset.viewpoint === input.viewpoint &&
    asset.shape === input.shape &&
    asset.status === "approved"
  ) ?? null;
}

export function missingApprovedShapes(input: {
  assets: PoseMouthAsset[];
  viewpoint: FacialViewpoint;
  ownerId: string;
}): SpeechShape[] {
  return SPEECH_SHAPES.filter((shape) => !selectSpeechAsset({ ...input, shape }));
}

/** Mirroring is unsafe for this stylized pair: the hat light and the apron are not symmetric. */
export function safeToMirrorCharacter(characterId: string): boolean {
  if (characterId === "cheff" || characterId === "rasta") return false;
  return false;
}
