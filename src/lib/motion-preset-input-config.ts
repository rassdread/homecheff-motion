/**
 * One input configuration per creative preset, derived from the preset itself.
 * A new preset participates as soon as it has a creative plan.
 */

import { getAllMotionActionPresets, getMotionActionPreset } from "@/lib/motion-action-presets";
import type { MotionActionPreset, MotionActionPresetId } from "@/types/motion-action-presets";

export type CustomerInputSource =
  | "camera"
  | "gallery"
  | "file"
  | "characters"
  | "library"
  | "locations"
  | "products"
  | "brand"
  | "audio";

export type SemanticInputRole =
  | "PRIMARY_CHARACTER"
  | "SECONDARY_CHARACTER"
  | "IDENTITY_REFERENCE"
  | "BODY_REFERENCE"
  | "CLOTHING_REFERENCE"
  | "ENVIRONMENT_REFERENCE"
  | "PRODUCT_REFERENCE"
  | "LOGO_REFERENCE"
  | "BRAND_REFERENCE"
  | "VOICE_REFERENCE"
  | "MUSIC_REFERENCE"
  | "REFERENCE_ONLY";

export type PresetInputSlot = {
  id: string;
  role: SemanticInputRole;
  required: boolean;
  titleNl: string;
  guidanceNl: string;
  sources: CustomerInputSource[];
  accept: "image" | "audio" | "text" | "character";
  /** Slots that share a group are alternatives. One of them is enough. */
  alternativeGroup: string | null;
};

export type PresetInputConfiguration = {
  presetId: MotionActionPresetId;
  title: string;
  category: string;
  intendedResult: string;
  minimumCustomerInputs: string[];
  minimumProductionInputs: string[];
  photoGuidanceNl: string;
  slots: PresetInputSlot[];
  unsupported: string[];
  safeFallbackNl: string;
};

const COMPANION_PRESETS = new Set([
  "red_carpet_moment",
  "score_goal",
  "goal_celebration",
  "penalty_kick",
  "free_kick",
  "fashion_runway",
  "dance_challenge",
  "moonwalk",
  "luxury_entrance",
]);

const PERSON_SOURCES: CustomerInputSource[] = ["camera", "gallery", "file", "characters", "library"];
const PLACE_SOURCES: CustomerInputSource[] = ["camera", "gallery", "file", "locations", "library"];
const PRODUCT_SOURCES: CustomerInputSource[] = ["camera", "gallery", "file", "products", "library"];

function guidance(preset: MotionActionPreset): string {
  const fit = preset.creativePlan?.inputFit ?? "portrait";
  if (fit === "product") return "Houd het product volledig in beeld.";
  if (fit === "logo") return "Gebruik een scherp logo op een rustige achtergrond.";
  if (fit === "mascot") return "De mascotte moet herkenbaar in beeld staan.";
  if (fit === "full_body") return "Liefst van top tot teen. Eén persoon in beeld.";
  if (preset.id === "score_goal" || preset.id === "free_kick" || preset.id === "penalty_kick") {
    return "Eén persoon in beeld. Een foto met een zichtbaar doel helpt, maar is niet verplicht.";
  }
  return "Gezicht duidelijk zichtbaar. Eén persoon in beeld.";
}

function personSlot(required: boolean): PresetInputSlot {
  return {
    id: "primary",
    role: "PRIMARY_CHARACTER",
    required,
    titleNl: "Foto van jezelf",
    guidanceNl: "Een foto van jou, of een personage dat al in Studio staat.",
    sources: PERSON_SOURCES,
    accept: "image",
    alternativeGroup: "primary",
  };
}

export function resolvePresetInputConfiguration(preset: MotionActionPreset): PresetInputConfiguration {
  const fit = preset.creativePlan?.inputFit ?? "portrait";
  const slots: PresetInputSlot[] = [];
  const unsupported = [
    "Twee foto's worden niet vanzelf een begin- en eindbeeld.",
    "Het gezicht van de hoofdpersoon gaat niet naar figuranten.",
  ];

  if (fit === "product") {
    slots.push({
      id: "product",
      role: "PRODUCT_REFERENCE",
      required: true,
      titleNl: "Welk product wil je laten zien?",
      guidanceNl: "Eén product. Extra hoeken blijven hetzelfde product.",
      sources: PRODUCT_SOURCES,
      accept: "image",
      alternativeGroup: "product",
    });
  } else if (fit === "logo") {
    slots.push({
      id: "logo",
      role: "LOGO_REFERENCE",
      required: true,
      titleNl: "Welk logo moet hetzelfde blijven?",
      guidanceNl: "Gebruik het logo uit je huisstijl, of upload het bestand.",
      sources: ["file", "brand", "library"],
      accept: "image",
      alternativeGroup: "logo",
    });
  } else if (fit === "mascot") {
    slots.push({
      id: "mascot",
      role: "PRIMARY_CHARACTER",
      required: true,
      titleNl: "Welke mascotte speelt mee?",
      guidanceNl: "Kies een bestaand personage of een duidelijke mascottefoto.",
      sources: ["characters", "library", "file", "gallery"],
      accept: "character",
      alternativeGroup: "primary",
    });
  } else {
    slots.push(personSlot(true));
  }

  const cast = preset.creativePlan?.supportingCast ?? [];
  if (cast.some((row) => row.role === "SECONDARY_CHARACTER")) {
    slots.push({
      id: "second",
      role: "SECONDARY_CHARACTER",
      required: false,
      titleNl: "Voeg een tweede persoon toe",
      guidanceNl: "Optioneel. Dit is een ander persoon, geen extra foto van dezelfde.",
      sources: PERSON_SOURCES,
      accept: "image",
      alternativeGroup: null,
    });
    unsupported.push("Een tweede persoon blijft een eigen identiteit en wordt geen kopie van de hoofdpersoon.");
  }
  if (COMPANION_PRESETS.has(preset.id) && !slots.some((slot) => slot.id === "second")) {
    slots.push({
      id: "second",
      role: "SECONDARY_CHARACTER",
      required: false,
      titleNl: "Voeg een tweede persoon toe",
      guidanceNl: "Optioneel. Dit is een ander persoon, geen extra foto van dezelfde.",
      sources: PERSON_SOURCES,
      accept: "image",
      alternativeGroup: null,
    });
  }
  if (preset.id === "luxury_entrance") {
    slots.push({
      id: "vehicle",
      role: "REFERENCE_ONLY",
      required: false,
      titleNl: "Voeg een auto toe",
      guidanceNl: "De auto blijft een voertuig en wordt niet de persoon.",
      sources: ["camera", "gallery", "file", "library"],
      accept: "image",
      alternativeGroup: null,
    });
  }

  const wantsPlace =
    fit === "full_body" ||
    preset.category === "sports" ||
    preset.category === "adventure" ||
    preset.id === "red_carpet_moment";
  if (wantsPlace && fit !== "product" && fit !== "logo") {
    slots.push({
      id: "place",
      role: "ENVIRONMENT_REFERENCE",
      required: false,
      titleNl: preset.category === "sports" ? "Waar wil je spelen?" : "Waar speelt het zich af?",
      guidanceNl: "Niet verplicht. Zonder foto maakt Studio de omgeving. Een tv-foto vraagt een handmatige uitsnede.",
      sources: PLACE_SOURCES,
      accept: "image",
      alternativeGroup: null,
    });
  }

  if (fit === "full_body" || fit === "portrait" || preset.id === "red_carpet_moment") {
    slots.push({
      id: "clothing",
      role: "CLOTHING_REFERENCE",
      required: false,
      titleNl: preset.category === "sports" ? "Wil je een eigen tenue?" : "Heb je een eigen outfit?",
      guidanceNl: "De kleding verandert het gezicht niet.",
      sources: ["camera", "gallery", "file", "library"],
      accept: "image",
      alternativeGroup: null,
    });
  }

  if (fit === "product") {
    slots.push({
      id: "logo",
      role: "LOGO_REFERENCE",
      required: false,
      titleNl: "Logo toevoegen?",
      guidanceNl: "Het logo blijft een aparte laag. Het wordt niet in het product getekend.",
      sources: ["file", "brand", "library"],
      accept: "image",
      alternativeGroup: null,
    });
    slots.push({
      id: "presenter",
      role: "PRIMARY_CHARACTER",
      required: false,
      titleNl: "Wil je zelf in beeld?",
      guidanceNl: "Optioneel. Jouw foto wordt niet het product.",
      sources: PERSON_SOURCES,
      accept: "image",
      alternativeGroup: null,
    });
    slots.push({
      id: "offer",
      role: "REFERENCE_ONLY",
      required: false,
      titleNl: "Prijs of actietekst",
      guidanceNl: "Tekst blijft bewerkbaar. Die wordt niet in de afbeelding gebakken.",
      sources: [],
      accept: "text",
      alternativeGroup: null,
    });
  }

  if (preset.creativePlan?.audio.personalizedName || preset.id === "score_goal" || preset.id === "free_kick") {
    slots.push({
      id: "name",
      role: "VOICE_REFERENCE",
      required: false,
      titleNl: "Hoe mogen we je noemen?",
      guidanceNl: "Eén naamregel is optioneel. Omstanders krijgen geen eigen lipsync.",
      sources: [],
      accept: "text",
      alternativeGroup: null,
    });
  }

  const quiet = fit === "logo" || preset.creativePlan?.resultKind === "camera";
  if (!quiet) {
    slots.push({
      id: "music",
      role: "MUSIC_REFERENCE",
      required: false,
      titleNl: "Wil je eigen muziek gebruiken?",
      guidanceNl: "Kies bestaande muziek, of laat dit leeg. Leeg betekent geen extra muziekregel.",
      sources: ["audio", "library"],
      accept: "audio",
      alternativeGroup: null,
    });
  }

  const production = [...slots.filter((slot) => slot.required).map((slot) => slot.role)];
  if (fit === "full_body") production.push("BODY_REFERENCE");
  if (wantsPlace) production.push("ENVIRONMENT_REFERENCE");

  return {
    presetId: preset.id,
    title: preset.title,
    category: preset.category,
    intendedResult: preset.creativePlan?.customerSummary ?? preset.userFacingDescription,
    minimumCustomerInputs: slots.filter((slot) => slot.required).map((slot) => slot.titleNl),
    minimumProductionInputs: [...new Set(production)],
    photoGuidanceNl: guidance(preset),
    slots,
    unsupported,
    safeFallbackNl: "Je uploads blijven bewaard. Er start geen generatie tot je een prijs bevestigt.",
  };
}

export function resolvePresetInputConfigurationById(id: MotionActionPresetId): PresetInputConfiguration | null {
  const preset = getMotionActionPreset(id);
  return preset ? resolvePresetInputConfiguration(preset) : null;
}

export function listPresetInputConfigurations(): PresetInputConfiguration[] {
  return getAllMotionActionPresets().map(resolvePresetInputConfiguration);
}
