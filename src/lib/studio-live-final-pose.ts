/**
 * Reusable series ending: required characters together, branding over the pose.
 * A separate black end card does not replace the characters.
 */

export type FinalPosePlan = {
  enabled: boolean;
  characterNames: string[];
  durationSeconds: number;
  lookAtCamera: boolean;
  overlayBrandOnPose: boolean;
  holdLastFrame: boolean;
};

export function homecheffFinalPose(): FinalPosePlan {
  return {
    enabled: true,
    characterNames: ["Sergio", "Rasta", "DESIGNER", "CHEFF"],
    durationSeconds: 3,
    lookAtCamera: true,
    overlayBrandOnPose: true,
    holdLastFrame: true,
  };
}

export function customerFinalPose(characterNames: string[]): FinalPosePlan {
  return {
    enabled: characterNames.length > 0,
    characterNames,
    durationSeconds: 3,
    lookAtCamera: true,
    overlayBrandOnPose: true,
    holdLastFrame: true,
  };
}

export function finalPosePrompt(plan: FinalPosePlan, location: string): string {
  return [
    "Vertical 9:16 series ending group pose.",
    `All required characters visible together in the same place: ${plan.characterNames.join(", ")}.`,
    "Adult series proportions, approved faces, clothing and relative height. No miniature characters, no missing characters, no duplicate characters, no oversized heads, no unnatural eye motion.",
    "Subtle natural movement. Everyone finally looks toward the camera.",
    `Location: ${location}.`,
    "No text overlay in the generated picture. Branding is added later over this pose.",
    "Single continuous photograph, not a collage.",
  ].join(" ");
}

export function finalPoseQc(input: {
  requiredNames: string[];
  visibleNames: string[];
  identityOk?: boolean | null;
  scaleOk?: boolean | null;
  textStyleMatch?: boolean | null;
  brandingVisible?: boolean | null;
  lastFramePreserved?: boolean | null;
}): Array<{ id: string; verdict: "pass" | "fail" | "needs_human" | "not_run"; note: string }> {
  const missing = input.requiredNames.filter((name) => !input.visibleNames.includes(name));
  return [
    { id: "ALL_REQUIRED_CHARACTERS_IN_FINAL_POSE", verdict: missing.length ? "fail" : input.visibleNames.length ? "pass" : "not_run", note: missing.join(", ") || "Alle vereiste personages staan in de eindpose." },
    { id: "FINAL_POSE_CHARACTER_IDENTITY_VERIFIED", verdict: input.identityOk == null ? "needs_human" : input.identityOk ? "pass" : "fail", note: "Identiteit in de eindpose blijft een beeldcontrole." },
    { id: "FINAL_POSE_SCALE_VERIFIED", verdict: input.scaleOk == null ? "needs_human" : input.scaleOk ? "pass" : "fail", note: "Schaal in de eindpose blijft een beeldcontrole." },
    { id: "FINAL_POSE_TEXT_STYLE_MATCH", verdict: input.textStyleMatch == null ? "needs_human" : input.textStyleMatch ? "pass" : "fail", note: "Tekst over de eindpose moet de seriestijl volgen." },
    { id: "FINAL_POSE_BRANDING_VERIFIED", verdict: input.brandingVisible == null ? "needs_human" : input.brandingVisible ? "pass" : "fail", note: "Merktekst hoort over de gezamenlijke pose." },
    { id: "FINAL_POSE_MOBILE_READABILITY", verdict: "needs_human", note: "Leesbaarheid op een telefoon blijft een kijkcontrole." },
    { id: "FINAL_FRAME_PRESERVED", verdict: input.lastFramePreserved == null ? "needs_human" : input.lastFramePreserved ? "pass" : "fail", note: "De speler blijft op het laatste gezamenlijke beeld staan." },
    { id: "SERIES_ENDING_CONSISTENCY_VERIFIED", verdict: missing.length ? "fail" : "needs_human", note: "De serieafsluiting volgt de opgeslagen eindpose." },
  ];
}
