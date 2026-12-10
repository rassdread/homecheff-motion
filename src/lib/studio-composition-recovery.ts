/**
 * Aspect-aware framing and the free-before-paid recovery order for a still
 * that does not match the requested export aspect.
 */

export type StillCropWindow = {
  cropWidth: number;
  cropHeight: number;
  sideLossPx: number;
  axis: "horizontal" | "vertical";
};

export type CompositionRecoveryAction =
  | "reuse"
  | "centered_crop"
  | "shifted_crop"
  | "reframe"
  | "image_edit"
  | "regenerate";

export type CompositionRecoveryStep = {
  action: CompositionRecoveryAction;
  paid: boolean;
  /** Null until the existing scene-image quote is read. Do not invent a price. */
  credits: number | null;
  available: boolean;
  reason: string;
};

export function cropWindowForAspect(input: {
  aspect: string;
  stillWidth: number;
  stillHeight: number;
}): StillCropWindow | null {
  const match = input.aspect.trim().match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/);
  if (!match || input.stillWidth <= 0 || input.stillHeight <= 0) {
    return null;
  }
  const aspectWidth = Number(match[1]);
  const aspectHeight = Number(match[2]);
  if (!(aspectWidth > 0) || !(aspectHeight > 0)) {
    return null;
  }
  const target = aspectWidth / aspectHeight;
  const source = input.stillWidth / input.stillHeight;
  if (Math.abs(target - source) < 0.02) {
    return null;
  }
  if (source > target) {
    const cropWidth = Math.round(input.stillHeight * target);
    if (cropWidth >= input.stillWidth) {
      return null;
    }
    return {
      cropWidth,
      cropHeight: input.stillHeight,
      sideLossPx: Math.round((input.stillWidth - cropWidth) / 2),
      axis: "horizontal",
    };
  }
  const cropHeight = Math.round(input.stillWidth / target);
  if (cropHeight >= input.stillHeight) {
    return null;
  }
  return {
    cropWidth: input.stillWidth,
    cropHeight,
    sideLossPx: Math.round((input.stillHeight - cropHeight) / 2),
    axis: "vertical",
  };
}

export function compositionSafeFrameNote(input: {
  aspect: string;
  stillWidth: number;
  stillHeight: number;
}): string {
  const crop = cropWindowForAspect(input);
  if (!crop) {
    return "";
  }
  const innerMargin = Math.max(24, Math.round(Math.min(crop.cropWidth, crop.cropHeight) * 0.06));
  return (
    `Keep every face and important action inside the center ${crop.cropWidth}×${crop.cropHeight} pixel window` +
    ` of this ${input.stillWidth}×${input.stillHeight} frame, with at least ${innerMargin} pixels of background` +
    ` inside that window. Do not place a person against the outer edge.`
  );
}

export function planCompositionRecovery(input: {
  requestedAspect: string;
  stillWidth: number;
  stillHeight: number;
  safeCrop: boolean;
  identityMatchesPlan: boolean;
  imageEditCredits?: number | null;
  imageGenerationCredits?: number | null;
}): CompositionRecoveryStep[] {
  const crop = cropWindowForAspect({
    aspect: input.requestedAspect,
    stillWidth: input.stillWidth,
    stillHeight: input.stillHeight,
  });
  const cropPossible = crop != null && input.safeCrop && input.identityMatchesPlan;
  return [
    {
      action: "reuse",
      paid: false,
      credits: 0,
      available: input.safeCrop && input.identityMatchesPlan,
      reason: input.identityMatchesPlan
        ? "Use the existing still when the export window already keeps the cast."
        : "The still does not match the planned cast.",
    },
    {
      action: "centered_crop",
      paid: false,
      credits: 0,
      available: cropPossible,
      reason: crop
        ? `Centered ${crop.cropWidth}×${crop.cropHeight} crop drops ${crop.sideLossPx}px per side.`
        : "The still already matches the requested aspect.",
    },
    {
      action: "shifted_crop",
      paid: false,
      credits: 0,
      available: cropPossible,
      reason: "Shift the same window only when the centered window cuts a subject.",
    },
    {
      action: "reframe",
      paid: false,
      credits: 0,
      available: false,
      reason: "No canvas-extend or outpaint implementation is available.",
    },
    {
      action: "image_edit",
      paid: true,
      credits: input.imageEditCredits ?? null,
      available: !cropPossible,
      reason: "Existing image_edit registry price. No central HC catalog row exists for this action.",
    },
    {
      action: "regenerate",
      paid: true,
      credits: input.imageGenerationCredits ?? null,
      available: !input.identityMatchesPlan,
      reason: "Existing image_generation registry price when the still must be generated again.",
    },
  ];
}
