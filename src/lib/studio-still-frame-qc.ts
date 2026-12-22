/**
 * Still-frame selection for end poses, thumbnails and extended holds.
 * Closed eyes, blinks and weak expressions never become an automatic pass.
 * Uncertain measurements wait for a person.
 */

export type StillFrameVerdict = "PASS" | "FAIL" | "NEEDS_REVIEW";

export type StillFrameObservation = {
  timeSeconds: number;
  blurScore?: number | null;
  motionBlur?: boolean | null;
  eyesClosed?: boolean | null;
  eyesHalfClosed?: boolean | null;
  blink?: boolean | null;
  unnaturalMouth?: boolean | null;
  grimace?: boolean | null;
  unfavorableExpression?: boolean | null;
  confidence?: number | null;
};

export type StillFrameEvaluation = {
  timeSeconds: number;
  verdict: StillFrameVerdict;
  score: number;
  reasons: string[];
  autoApproved: boolean;
};

export type StillFrameSelection = {
  selected: StillFrameEvaluation | null;
  ranked: StillFrameEvaluation[];
  autoApproved: boolean;
  verdict: StillFrameVerdict;
};

const MIN_BLUR_SCORE = 40;
const MIN_CONFIDENCE = 0.72;

function knownFlag(value: boolean | null | undefined): value is boolean {
  return value === true || value === false;
}

export function evaluateStillFrame(observation: StillFrameObservation): StillFrameEvaluation {
  const reasons: string[] = [];
  let score = 100;
  let uncertain = false;

  if (observation.eyesClosed === true) {
    reasons.push("closed-eyes");
    score -= 80;
  } else if (!knownFlag(observation.eyesClosed)) {
    reasons.push("eyes-unverified");
    uncertain = true;
    score -= 20;
  }

  if (observation.eyesHalfClosed === true) {
    reasons.push("half-closed-eyes");
    score -= 50;
  } else if (!knownFlag(observation.eyesHalfClosed)) {
    reasons.push("half-closed-unverified");
    uncertain = true;
    score -= 10;
  }

  if (observation.blink === true) {
    reasons.push("blink");
    score -= 70;
  } else if (!knownFlag(observation.blink)) {
    reasons.push("blink-unverified");
    uncertain = true;
    score -= 10;
  }

  if (observation.unnaturalMouth === true) {
    reasons.push("unnatural-mouth");
    score -= 40;
  } else if (!knownFlag(observation.unnaturalMouth)) {
    reasons.push("mouth-unverified");
    uncertain = true;
    score -= 8;
  }

  if (observation.grimace === true) {
    reasons.push("grimace");
    score -= 45;
  } else if (!knownFlag(observation.grimace)) {
    reasons.push("grimace-unverified");
    uncertain = true;
    score -= 8;
  }

  if (observation.unfavorableExpression === true) {
    reasons.push("unfavorable-expression");
    score -= 35;
  } else if (!knownFlag(observation.unfavorableExpression)) {
    reasons.push("expression-unverified");
    uncertain = true;
    score -= 8;
  }

  if (observation.motionBlur === true) {
    reasons.push("motion-blur");
    score -= 40;
  } else if (!knownFlag(observation.motionBlur)) {
    reasons.push("motion-blur-unverified");
    uncertain = true;
    score -= 8;
  }

  if (typeof observation.blurScore === "number") {
    if (observation.blurScore < MIN_BLUR_SCORE) {
      reasons.push("soft-focus");
      score -= 30;
    } else {
      score += Math.min(12, observation.blurScore / 40);
    }
  } else {
    reasons.push("blur-unverified");
    uncertain = true;
    score -= 8;
  }

  if (typeof observation.confidence === "number" && observation.confidence < MIN_CONFIDENCE) {
    reasons.push("low-confidence");
    uncertain = true;
    score -= 15;
  } else if (observation.confidence == null) {
    reasons.push("confidence-unverified");
    uncertain = true;
    score -= 8;
  }

  const failed = reasons.some((reason) =>
    [
      "closed-eyes",
      "half-closed-eyes",
      "blink",
      "unnatural-mouth",
      "grimace",
      "unfavorable-expression",
      "motion-blur",
      "soft-focus",
    ].includes(reason),
  );

  const verdict: StillFrameVerdict = failed ? "FAIL" : uncertain ? "NEEDS_REVIEW" : "PASS";
  return {
    timeSeconds: observation.timeSeconds,
    verdict,
    score: Math.max(0, Math.round(score)),
    reasons,
    autoApproved: verdict === "PASS",
  };
}

export function selectBestStillFrame(candidates: StillFrameObservation[]): StillFrameSelection {
  const ranked = candidates
    .map((candidate) => evaluateStillFrame(candidate))
    .sort((left, right) => right.score - left.score || left.timeSeconds - right.timeSeconds);
  const passing = ranked.filter((item) => item.verdict === "PASS");
  const selected = passing[0] ?? ranked[0] ?? null;
  const autoApproved = Boolean(selected?.autoApproved);
  return {
    selected,
    ranked,
    autoApproved,
    verdict: selected?.verdict ?? "NEEDS_REVIEW",
  };
}

export function stillFrameAutoPassAllowed(selection: StillFrameSelection): boolean {
  return selection.autoApproved && selection.verdict === "PASS";
}
