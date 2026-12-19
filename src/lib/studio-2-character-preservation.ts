/**
 * A production keeps the references that were approved for it.
 * Later library edits do not change that frozen set.
 * Text in a prompt is not evidence that the picture matches.
 */

export type PreservationReferenceRole =
  | "face"
  | "body"
  | "hair"
  | "facial-hair"
  | "top"
  | "trousers"
  | "shoes"
  | "accessories"
  | "movement"
  | "voice";

export type FrozenCharacter = {
  characterId: string;
  references: Partial<Record<PreservationReferenceRole, string>>;
};

export type FrozenProduction = {
  productionId: string;
  lockedAt: string;
  characters: FrozenCharacter[];
};

export type Rgb = { r: number; g: number; b: number; y: number };

export type ReviewState = "PASS" | "NEEDS_REVIEW" | "REJECTED";

export type CostKind =
  | "STUDIO_PRODUCTION_ERROR"
  | "CUSTOMER_CREATIVE_CHANGE"
  | "PROVIDER_TECHNICAL_FAILURE"
  | "QUALITY_REVIEW_REQUIRED";

export function freezeProduction(input: {
  productionId: string;
  lockedAt: string;
  characters: FrozenCharacter[];
}): FrozenProduction {
  return {
    productionId: input.productionId,
    lockedAt: input.lockedAt,
    characters: input.characters.map((character) => ({
      characterId: character.characterId,
      references: { ...character.references },
    })),
  };
}

/** Named photo roles from an ordinary sentence. A missing role is not dropped. */
export function referenceAssignments(text: string): { role: string; source: string }[] {
  const lower = text.toLocaleLowerCase("nl");
  const roles: Array<{ role: string; pattern: RegExp }> = [
    { role: "face", pattern: /gezicht|\bface\b/ },
    { role: "hair", pattern: /kapsel|\bhair\b/ },
    { role: "facial-hair", pattern: /baard|snor|facial hair/ },
    { role: "body", pattern: /lichaam|\bbody\b/ },
    { role: "clothing", pattern: /kleding|outfit|\bclothes\b/ },
    { role: "shoes", pattern: /schoen|\bshoes?\b/ },
    { role: "accessories", pattern: /accessoire/ },
    { role: "posture", pattern: /houding|posture/ },
    { role: "location", pattern: /\btuin\b|\blocatie\b|\blocation\b/ },
    { role: "style", pattern: /visuele stijl|visual style/ },
  ];
  return roles
    .filter((item) => item.pattern.test(lower) && /(foto|photo)/.test(lower))
    .map((item) => ({ role: item.role, source: "genoemde foto" }));
}

/** A paid call is blocked when a required file would not be in the payload. */
export function missingPayloadReferences(input: {
  required: string[];
  attached: string[];
}): string[] {
  const attached = new Set(input.attached);
  return input.required.filter((role) => !attached.has(role));
}

export function paidGenerationAllowed(missing: string[]): boolean {
  return missing.length === 0;
}

function isDenim(pixel: Rgb): boolean {
  const lum = (pixel.r + pixel.g + pixel.b) / 3;
  const oliveOrGrass = pixel.r > pixel.b + 12 || (pixel.g > pixel.r + 15 && pixel.g > pixel.b + 8);
  return !oliveOrGrass && lum > 25 && lum < 130 && Math.abs(pixel.r - pixel.g) < 28;
}

/** Grey and blue denim, and a light sole, from the pixels of the lower body. */
export function classifyLowerBody(samples: Rgb[]): {
  trousers: "grey" | "blue" | "unknown";
  sole: "dark" | "light" | "unknown";
} {
  const denim = samples.filter((pixel) => isDenim(pixel) && pixel.y < 0.78);
  const blueShift = denim.length
    ? denim.reduce((sum, pixel) => sum + (pixel.b - pixel.r), 0) / denim.length
    : 0;
  const trousers = denim.length < 12 ? "unknown" : blueShift >= 7 ? "blue" : "grey";
  const feet = samples.filter((pixel) => pixel.y >= 0.82);
  const bright = feet.filter((pixel) => (pixel.r + pixel.g + pixel.b) / 3 > 170).length;
  const sole = feet.length < 8 ? "unknown" : bright / feet.length > 0.12 ? "light" : "dark";
  return { trousers, sole };
}

/**
 * A matching first frame is not continuity.
 * The same garment has to hold at the start, the middle and the end.
 */
/** A still plate never proves the clothes hold through a moving shot or the finished film. */
export function clothingContinuity(input: {
  stage: "plate" | "motion" | "lipsync" | "export";
  frames: Array<"grey" | "blue" | "unknown">;
  locked: "grey" | "blue";
}): ReviewState {
  if (input.stage === "plate") return "NEEDS_REVIEW";
  return clothingAcrossFrames(input.frames, input.locked);
}

export function clothingAcrossFrames(
  frames: Array<"grey" | "blue" | "unknown">,
  locked: "grey" | "blue",
): ReviewState {
  if (frames.length < 3) return "NEEDS_REVIEW";
  if (frames.some((frame) => frame === "unknown")) return "NEEDS_REVIEW";
  if (frames.some((frame) => frame !== locked)) return "REJECTED";
  return "PASS";
}

export function clothingReview(locked: { trousers: string; sole: string }, seen: { trousers: string; sole: string }): ReviewState {
  if (locked.trousers === "unknown" || seen.trousers === "unknown" || locked.sole === "unknown" || seen.sole === "unknown") {
    return "NEEDS_REVIEW";
  }
  if (locked.trousers !== seen.trousers || locked.sole !== seen.sole) return "REJECTED";
  return "PASS";
}

/** A rejected or uncertain plate does not continue into paid motion or lipsync. */
export function mayOrderMotion(state: ReviewState): boolean {
  return state === "PASS";
}

export type RestorationDecision = {
  customerPays: boolean;
  releaseReservation: boolean;
  quoteBeforeSpend: boolean;
  automaticRetries: number;
  needsReview: boolean;
};

export function restorationFor(kind: CostKind): RestorationDecision {
  if (kind === "CUSTOMER_CREATIVE_CHANGE") {
    return { customerPays: true, releaseReservation: false, quoteBeforeSpend: true, automaticRetries: 0, needsReview: false };
  }
  if (kind === "QUALITY_REVIEW_REQUIRED") {
    return { customerPays: false, releaseReservation: false, quoteBeforeSpend: false, automaticRetries: 0, needsReview: true };
  }
  return { customerPays: false, releaseReservation: true, quoteBeforeSpend: false, automaticRetries: 1, needsReview: false };
}

export type RepairLedger = {
  customerCaptured: number;
  released: number;
  internalRepairUsd: number;
  retries: number;
};

/** In-memory reservation outcome. It does not call the wallet. */
export type EditDuty = "change" | "keep" | "remove" | "add" | "vary";

export type ProtectedPart = {
  id: string;
  kind: "character" | "person" | "face" | "product" | "logo" | "clothing" | "hair" | "accessory" | "background" | "location" | "object" | "count" | "camera" | "style";
  duty: EditDuty;
};

/** What an edit may change, and what it must still contain afterwards. */
export function editContract(parts: ProtectedPart[]): {
  change: string[];
  keep: string[];
  remove: string[];
  add: string[];
  vary: string[];
} {
  const bucket = (duty: EditDuty) => parts.filter((part) => part.duty === duty).map((part) => part.id);
  return { change: bucket("change"), keep: bucket("keep"), remove: bucket("remove"), add: bucket("add"), vary: bucket("vary") };
}

/**
 * A required person or object that is absent after the edit.
 * This is a human or named observation, not a pixel count.
 * The disappeared DESIGNER on the first meeting repair is the regression.
 */
export function missingProtectedParts(input: { required: string[]; observed: string[] }): {
  missing: string[];
  reliability: "manual";
  mayOrderMotion: boolean;
} {
  const observed = new Set(input.observed);
  const missing = input.required.filter((id) => !observed.has(id));
  return { missing, reliability: "manual", mayOrderMotion: missing.length === 0 };
}

export type RepairCause = "creative-wish" | "earlier-wish" | "studio-error" | "provider-error" | "lost-protected-part" | "technical-failure";

/** A lost character is recorded internally and is not billed to the customer again. No automatic extra round. */
export function classifyRepair(cause: RepairCause): { customerPays: boolean; internalUsdRecorded: boolean; automaticRetries: 0 } {
  const customerPays = cause === "creative-wish";
  return { customerPays, internalUsdRecorded: true, automaticRetries: 0 };
}

export function applyRestoration(input: {
  kind: CostKind;
  reservedHc: number;
  repairUsd: number;
  alreadyRetried: boolean;
}): RepairLedger {
  const decision = restorationFor(input.kind);
  const retry = decision.automaticRetries > 0 && !input.alreadyRetried;
  return {
    customerCaptured: decision.customerPays ? input.reservedHc : 0,
    released: decision.releaseReservation ? input.reservedHc : 0,
    internalRepairUsd: decision.customerPays ? 0 : input.repairUsd,
    retries: retry ? 1 : 0,
  };
}
