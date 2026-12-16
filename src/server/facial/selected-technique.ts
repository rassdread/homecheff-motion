/**
 * Technique choice for stylized recurring characters.
 * MediaPipe found no usable landmarks on CHEFF. The geometric cover was tried
 * on the isolate and rejected. The selected path needs pose-matched drawings.
 */

export type TechniqueId =
  | "mouth-asset-composite"
  | "mesh-deformation"
  | "landmark-tracking"
  | "optical-flow"
  | "piecewise-affine"
  | "character-rig"
  | "blendshapes"
  | "two-and-half-d"
  | "hybrid"
  | "pose-matched-viseme-composite";

export type TechniqueVerdict = {
  id: TechniqueId;
  selected: boolean;
  stylizedFaces: "yes" | "no" | "untested";
  nonHumanMascots: "yes" | "no" | "untested";
  movingVideo: "yes" | "no" | "untested";
  keepsIdentity: "yes" | "no" | "untested";
  headRotation: "yes" | "no" | "untested";
  perspective: "yes" | "no" | "untested";
  gpu: "none" | "required" | "unknown";
  commercialLicense: "permissive" | "blocked" | "unknown";
  note: string;
};

export const TECHNIQUE_VERDICTS: TechniqueVerdict[] = [
  {
    id: "landmark-tracking",
    selected: false,
    stylizedFaces: "no",
    nonHumanMascots: "no",
    movingVideo: "untested",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "unknown",
    commercialLicense: "permissive",
    note: "MediaPipe returned no usable landmarks for CHEFF. It is not the basis of this rig.",
  },
  {
    id: "mouth-asset-composite",
    selected: false,
    stylizedFaces: "yes",
    nonHumanMascots: "yes",
    movingVideo: "untested",
    keepsIdentity: "no",
    headRotation: "no",
    perspective: "no",
    gpu: "none",
    commercialLicense: "permissive",
    note: "The library already has four mouth slots and a 350 ms cycle. Those slots do not match this open smile, and the cycle is not speech.",
  },
  {
    id: "piecewise-affine",
    selected: false,
    stylizedFaces: "untested",
    nonHumanMascots: "untested",
    movingVideo: "untested",
    keepsIdentity: "no",
    headRotation: "untested",
    perspective: "untested",
    gpu: "none",
    commercialLicense: "permissive",
    note: "A same-frame ellipse fill left the original smile visible and broke the cheek. It is not a mouth.",
  },
  {
    id: "optical-flow",
    selected: false,
    stylizedFaces: "untested",
    nonHumanMascots: "untested",
    movingVideo: "untested",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "none",
    commercialLicense: "unknown",
    note: "Not used. There is no second pose of this close-up to flow from.",
  },
  {
    id: "blendshapes",
    selected: false,
    stylizedFaces: "untested",
    nonHumanMascots: "untested",
    movingVideo: "untested",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "unknown",
    commercialLicense: "unknown",
    note: "No mesh of CHEFF exists. Blendshapes would be a new character pipeline.",
  },
  {
    id: "mesh-deformation",
    selected: false,
    stylizedFaces: "untested",
    nonHumanMascots: "untested",
    movingVideo: "untested",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "unknown",
    commercialLicense: "unknown",
    note: "No mesh. Not the first method.",
  },
  {
    id: "two-and-half-d",
    selected: false,
    stylizedFaces: "untested",
    nonHumanMascots: "untested",
    movingVideo: "untested",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "unknown",
    commercialLicense: "unknown",
    note: "Not tested on this mascot.",
  },
  {
    id: "character-rig",
    selected: false,
    stylizedFaces: "yes",
    nonHumanMascots: "yes",
    movingVideo: "untested",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "none",
    commercialLicense: "permissive",
    note: "The anchor record is the calibration layer. It does not draw the mouth by itself.",
  },
  {
    id: "pose-matched-viseme-composite",
    selected: true,
    stylizedFaces: "yes",
    nonHumanMascots: "yes",
    movingVideo: "untested",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "none",
    commercialLicense: "permissive",
    note: "Draw A–F and X on this pose, once, then composite them with the manual anchors. Expression stays a separate layer so the shapes are not multiplied by emotion.",
  },
  {
    id: "hybrid",
    selected: false,
    stylizedFaces: "yes",
    nonHumanMascots: "yes",
    movingVideo: "yes",
    keepsIdentity: "untested",
    headRotation: "untested",
    perspective: "untested",
    gpu: "none",
    commercialLicense: "permissive",
    note: "Vidu keeps the body. Native visemes replace only the mouth after the drawings exist. That composite is not running.",
  },
];

export function selectedTechnique(): TechniqueVerdict {
  const selected = TECHNIQUE_VERDICTS.find((item) => item.selected);
  if (!selected) throw new Error("No facial technique selected");
  return selected;
}
