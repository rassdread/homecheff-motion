/**
 * Versioned facial rig for one character pose.
 * Stored beside the Character Library. It does not create a second library.
 * A new reference creates a new version. Older videos keep the version they used.
 */

export const FACIAL_ANCHORS = [
  "mouthLeft",
  "mouthRight",
  "upperLip",
  "lowerLip",
  "mouthOpen",
  "teeth",
  "tongue",
  "jaw",
  "chin",
  "nose",
  "cheekLeft",
  "cheekRight",
  "eyeLeft",
  "eyeRight",
  "eyelidLeft",
  "eyelidRight",
  "browLeft",
  "browRight",
  "faceOrientation",
  "headRotation",
] as const;

export type FacialAnchorId = (typeof FACIAL_ANCHORS)[number];

export const FACE_POSES = [
  "frontal",
  "threeQuarterLeft",
  "threeQuarterRight",
  "slightUp",
  "slightDown",
  "profile",
] as const;

export type FacePose = (typeof FACE_POSES)[number];

export type AnchorPoint = {
  x: number;
  y: number;
};

export type FaceBox = [number, number, number, number];

export type FacialRig = {
  characterId: string;
  characterVersion: string;
  referenceId: string;
  variantId: string;
  pose: FacePose;
  /** Profile has not been tested on these stylized faces. */
  poseSupport: "ready" | "untested";
  mouthAssetSetId: string;
  expressionSetId: string;
  preparationStatus: "missing" | "calibrated" | "assets_ready" | "approved";
  approvalStatus: "unapproved" | "approved";
  calibration: "manual" | "automatic";
  /** True only for a general landmark tracker. A fixed CHEFF crop is not that. */
  generalTracking: boolean;
  frameWidth: number;
  frameHeight: number;
  anchors: Partial<Record<FacialAnchorId, AnchorPoint>>;
};

const REQUIRED_FOR_CALIBRATION: FacialAnchorId[] = [
  "mouthLeft",
  "mouthRight",
  "upperLip",
  "lowerLip",
  "jaw",
  "chin",
];

export function missingCalibrationAnchors(rig: FacialRig): FacialAnchorId[] {
  return REQUIRED_FOR_CALIBRATION.filter((id) => !rig.anchors[id]);
}

export function withManualAnchors(
  rig: FacialRig,
  anchors: Partial<Record<FacialAnchorId, AnchorPoint>>,
): FacialRig {
  const next: FacialRig = {
    ...rig,
    anchors: { ...rig.anchors, ...anchors },
    calibration: "manual",
    generalTracking: false,
  };
  if (missingCalibrationAnchors(next).length === 0 && next.preparationStatus === "missing") {
    next.preparationStatus = "calibrated";
  }
  return next;
}

/** A changed reference does not rewrite the previous rig. */
export function reviseReference(previous: FacialRig, next: { characterVersion: string; referenceId: string }): FacialRig {
  return {
    ...previous,
    characterVersion: next.characterVersion,
    referenceId: next.referenceId,
    preparationStatus: "missing",
    approvalStatus: "unapproved",
    mouthAssetSetId: "",
    anchors: {},
  };
}

/**
 * A mouth set drawn for one pose cannot be pasted onto another pose
 * until a perspective warp for that pair exists.
 */
export function canCompositeMouth(input: {
  assetPose: FacePose;
  targetPose: FacePose;
  perspectiveWarpReady: boolean;
}): { ok: boolean; reason: string } {
  if (input.assetPose === input.targetPose) {
    return { ok: true, reason: "same-pose" };
  }
  if (input.perspectiveWarpReady) {
    return { ok: true, reason: "warped" };
  }
  return {
    ok: false,
    reason: "A mouth drawn for one angle cannot be pasted onto a turned face without a perspective correction.",
  };
}

/** Moves calibrated anchors by the same delta as an existing face box. This is not landmark tracking. */
export function followFaceBox(anchors: FacialRig["anchors"], from: FaceBox, to: FaceBox): FacialRig["anchors"] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const moved: FacialRig["anchors"] = {};
  for (const [id, point] of Object.entries(anchors) as Array<[FacialAnchorId, AnchorPoint]>) {
    moved[id] = { x: point.x + dx, y: point.y + dy };
  }
  return moved;
}
