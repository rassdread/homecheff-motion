/**
 * Temporary 5.75 test authorization.
 * Public paid chat and public paid generation stay closed.
 * Only the internal Steve account may use the scoped flags, and only before expiry.
 * Chat and media budgets stay separate. HC is not debited in this test mode.
 */

import { fase573fShieldedQuote, type Fase573fShieldedQuote } from "@/lib/studio-fase573f-paid-test";

export const FASE_575_TEST_EMAIL = "steve@homecheff.eu";
export const FASE_575_LLM_FLAG = "STUDIO_CUSTOMER_LLM_TEST_575";
export const FASE_575_LLM_EXPIRES = "STUDIO_CUSTOMER_LLM_TEST_575_EXPIRES";
export const FASE_575_PAID_FLAG = "STUDIO_PAID_TEST_575";
export const FASE_575_PAID_EXPIRES = "STUDIO_PAID_TEST_575_EXPIRES";
export const FASE_575_CHAT_CEILING_USD = 0.5;
export const FASE_575_MEDIA_CEILING_USD = 2.5;
export const FASE_575_CUMULATIVE_CEILING_USD = 3;
export const FASE_575C_ADDITIONAL_USD = 0.587;

const FASE_575_PAID_KINDS = new Set(["plate", "vision", "motion"]);

function emailAllowed(email?: string | null): boolean {
  return (email ?? "").trim().toLowerCase() === FASE_575_TEST_EMAIL;
}

function flagOpen(flag: string, expiresKey: string, env: NodeJS.ProcessEnv, now: number): boolean {
  if (env[flag] !== "1") return false;
  const expires = env[expiresKey]?.trim() ?? "";
  const expiresAt = Date.parse(expires);
  return Boolean(expires) && Number.isFinite(expiresAt) && expiresAt > now;
}

export function fase575CustomerLlmAllowed(
  email?: string | null,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): boolean {
  return flagOpen(FASE_575_LLM_FLAG, FASE_575_LLM_EXPIRES, env, now) && emailAllowed(email);
}

export function fase575PaidTestAllowed(
  email?: string | null,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): boolean {
  return flagOpen(FASE_575_PAID_FLAG, FASE_575_PAID_EXPIRES, env, now) && emailAllowed(email);
}

export function fase575PaidKindAllowed(kind: string): boolean {
  return FASE_575_PAID_KINDS.has(kind);
}

export function fase575ChatCeilings(email?: string | null, env: NodeJS.ProcessEnv = process.env): {
  totalUsd: number;
  dailyUsd: number;
} | null {
  if (!fase575CustomerLlmAllowed(email, env)) return null;
  return { totalUsd: FASE_575_CHAT_CEILING_USD, dailyUsd: FASE_575_CHAT_CEILING_USD };
}

export function fase575ShieldedQuote(shots: Array<{ seconds: number; lipsync: boolean; speech?: string | null }>): Fase573fShieldedQuote {
  const quote = fase573fShieldedQuote(shots);
  return {
    ...quote,
    note: "Afgeschermde 5.75-testquote. Publieke catalogusprijzen blijven ongewijzigd. Deze proef schrijft geen HC af.",
  };
}

export function fase575TransformationOnly(messages: string[]): boolean {
  const text = messages.join("\n").toLocaleLowerCase("nl");
  return /cheff/.test(text) && /(transform|mascottevorm|fotorealist)/.test(text);
}

export function fase575CheffOpeningShot(input: {
  originalName: string;
  realisticName: string;
}): {
  id: string;
  seconds: number;
  speaker: null;
  speech: null;
  subtitle: null;
  lipsync: false;
  offScreen: true;
  prompt: string;
  endPrompt: string;
  characters: string[];
  endCharacters: string[];
  locationId: string;
  motionMode: "start_end";
} {
  return {
    id: "scene-1",
    seconds: 5,
    speaker: null,
    speech: null,
    subtitle: null,
    lipsync: false,
    offScreen: true,
    characters: [input.originalName],
    endCharacters: [input.realisticName],
    locationId: "cheff-opening",
    motionMode: "start_end",
    prompt: [
      "Vertical 9:16 cinematic opening still.",
      "The official original CHEFF mascot stands in a mysterious professional kitchen at the start of a transformation.",
      "Keep adult human scale and full-size proportions.",
      "Keep the canonical CHEFF identity, white chef hat, white jacket, green tie, blank green apron, navy trousers, black shoes and white gloves.",
      "The apron and hat stay neutral: no CHEF, no CHEFF, no HomeCheff, no HomeChef, no clothing text and no clothing logo.",
      "Do not invent, redraw or respell any brand name. No extra people, no invented logos, mouth closed.",
    ].join(" "),
    endPrompt: [
      "Vertical 9:16 cinematic opening still.",
      "The same CHEFF after a conscious transformation into the approved photorealistic CHEFF variant.",
      "Keep adult human scale and full-size proportions.",
      "Keep the canonical CHEFF identity, clothing colors and accessories. Do not invent a generic unrelated man.",
      "Use the same neutral clothing: white chef hat, white jacket, green tie, blank green apron, navy trousers and black shoes.",
      "The apron and hat stay neutral: no CHEF, no CHEFF, no HomeCheff, no HomeChef, no clothing text and no clothing logo.",
      "Same kitchen, same camera axis, no extra people, no invented logos, mouth closed.",
    ].join(" "),
  };
}

export function fase575CheffTransformationMotionPrompt(): string {
  return [
    "Cinematic 5-second transformation.",
    "The official CHEFF mascot steps through a mysterious magical passage and gradually becomes the approved photorealistic CHEFF.",
    "Show the transformation continuously in face, skin, hair and clothing materials.",
    "Keep identity, blank green apron, white chef hat, white jacket, green tie, navy trousers and black shoes.",
    "No clothing text, no CHEF, no CHEFF, no HomeCheff lettering.",
    "Volumetric light, energy, light particles, subtle environment distortion, natural body movement, smooth camera, cinematic depth.",
    "No hard cut, no simple crossfade, no sudden replacement by another person. No extra people. No speech.",
  ].join(" ");
}
