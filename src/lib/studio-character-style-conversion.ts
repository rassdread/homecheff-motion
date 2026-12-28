/**
 * Prepared character style conversion.
 * Identity stays. The original version stays. Paid generation stays off until approval.
 */

import { activeActionHc } from "@/lib/studio-production-price-catalog";

export const PROTECTED_SERIES_CHARACTERS = ["cheff", "designer", "rasta"] as const;

export type CharacterStyleTarget = "photoreal-human" | "stylized-animation" | "stylized-3d" | "cartoon";

export type CharacterStyleConversionPlan = {
  requested: boolean;
  characterName: string | null;
  fromStyle: CharacterStyleTarget | "unknown";
  toStyle: CharacterStyleTarget | null;
  identityPreserved: true;
  originalVersionPreserved: true;
  protectedCharacter: boolean;
  blockedReason: string | null;
  hc: number | null;
  priced: boolean;
  executable: false;
  paidGenerationAllowed: false;
  providerCalls: 0;
  hcReserved: 0;
  hcConsumed: 0;
};

function folded(value: string): string {
  return value.toLocaleLowerCase("nl");
}

export function isProtectedSeriesCharacter(name: string | null | undefined): boolean {
  const value = folded(name ?? "");
  return PROTECTED_SERIES_CHARACTERS.some((item) => value === item || value.includes(item));
}

export function detectCharacterStyleConversion(message: string): {
  requested: boolean;
  toStyle: CharacterStyleTarget | null;
  characterName: string | null;
} {
  const text = folded(message);
  const requested = /realistische versie|fotorealistische versie|fotorealistische variant|realistische variant|animatieversie|cartoonversie|3d-versie|menselijke variant|mascotteversie/.test(text);
  const toStyle: CharacterStyleTarget | null = /realistisch|fotorealist|menselijke/.test(text)
    ? "photoreal-human"
    : /\b3d\b/.test(text)
      ? "stylized-3d"
      : /cartoon/.test(text)
        ? "cartoon"
        : /animatie/.test(text)
          ? "stylized-animation"
          : requested
            ? "photoreal-human"
            : null;
  const named = message.match(/\b(cheff|designer|rasta)\b/i)
    ?? message.match(/\bvan\s+(?:dit personage\s+)?([A-Z][a-z]{2,})\b/)
    ?? message.match(/\b(?:personage|character)\s+([A-Z][a-z]{2,})\b/);
  return {
    requested,
    toStyle,
    characterName: named?.[1] ?? null,
  };
}

export function planCharacterStyleConversion(input: {
  message: string;
  characterName?: string | null;
  currentStyle?: CharacterStyleTarget | "unknown";
  allowProtectedVariant?: boolean;
}): CharacterStyleConversionPlan {
  const detected = detectCharacterStyleConversion(input.message);
  const characterName = input.characterName ?? detected.characterName;
  const protectedCharacter = isProtectedSeriesCharacter(characterName);
  const hc = activeActionHc("image_generation");
  if (!detected.requested) {
    return {
      requested: false,
      characterName,
      fromStyle: input.currentStyle ?? "unknown",
      toStyle: null,
      identityPreserved: true,
      originalVersionPreserved: true,
      protectedCharacter,
      blockedReason: null,
      hc: null,
      priced: false,
      executable: false,
      paidGenerationAllowed: false,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    };
  }
  const protectedBlocked = protectedCharacter && input.allowProtectedVariant !== true;
  return {
    requested: true,
    characterName,
    fromStyle: input.currentStyle ?? "unknown",
    toStyle: detected.toStyle,
    identityPreserved: true,
    originalVersionPreserved: true,
    protectedCharacter,
    blockedReason: protectedBlocked
      ? "Dit beschermde seriepersonage blijft in de oorspronkelijke stijl. Er wordt geen nieuwe variant gemaakt."
      : protectedCharacter
        ? "Er komt een nieuwe realistische variant. Het oorspronkelijke personage blijft staan."
        : "De stijlvariant is voorbereid. Er start geen betaalde generatie zonder jouw akkoord.",
    hc,
    priced: typeof hc === "number",
    executable: false,
    paidGenerationAllowed: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  };
}
