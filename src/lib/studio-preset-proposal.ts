import { getMotionActionPreset, isMotionActionPresetId } from "@/lib/motion-action-presets";
import { motionPresetStoryboardPromptBlock, resolveMotionPresetStoryboard } from "@/lib/motion-preset-storyboards";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { activePresetHc, quoteMotionProjectHc } from "@/lib/studio-production-price-catalog";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { selectPresetSoundtrack, type PresetSoundtrack } from "@/lib/studio-preset-soundtrack";
import type { ProposalReference } from "@/lib/studio-2-customer-proposal";

const BLOCKED_PRESET_IDS = new Set(["score_goal", "free_kick", "business-product-ad", "business-location", "business-series-guest"]);
const EXTRA_LAYERS = ["characters", "voice", "speak", "voice_over", "dialogue", "subtitles", "onscreen_text", "logo", "website", "episode_reuse", "replace_scene", "outfit", "group_end", "entrance"] as const;

/** Catalog pricing alone does not certify a renderer for a preset's complete recipe. */
export function studioPresetProposal(id: unknown, env = process.env) {
  if (typeof id !== "string") return null;
  const card = studioPresetCards().find((item) => item.id === id);
  if (!card) return null;
  const preset = isMotionActionPresetId(id) ? getMotionActionPreset(id) : null;
  const storyboard = preset ? resolveMotionPresetStoryboard(preset.id) : null;
  const seconds = preset?.recommendedDurationSeconds ?? null;
  const checkoutHc = seconds ? quoteMotionProjectHc({ resolution: "1080p", durationSeconds: seconds, env }) : null;
  const soundtrack = recipeSoundtrack(id);
  const recipeReady = Boolean(
    preset &&
    !BLOCKED_PRESET_IDS.has(id) &&
    preset.reliability !== "experimental" &&
    preset.requiredInputs.includes("person") &&
    seconds && seconds >= 1 && seconds <= 16,
  );
  const complete = recipeReady && checkoutHc != null && soundtrack != null;
  const blocker = !preset
    ? id === "business-series-guest" ? "guest_price_and_rights" as const : "business_recipe" as const
    : BLOCKED_PRESET_IDS.has(id) || preset.reliability === "experimental"
      ? "preset_unreliable" as const
      : !recipeReady
        ? "preset_recipe" as const
        : checkoutHc == null
          ? "price" as const
          : null;
  return {
    id: card.id,
    title: card.title,
    description: card.description,
    requiredUploads: card.requiredUploads,
    optionalUploads: card.optionalUploads,
    catalogHc: activePresetHc(id, env),
    checkoutHc: recipeReady ? checkoutHc : null,
    orderable: recipeReady && checkoutHc != null,
    comingSoon: !recipeReady,
    delivery: !recipeReady ? "coming_soon" as const : complete ? "complete" as const : "silent" as const,
    soundtrack: complete ? soundtrack : null,
    blocker,
    environment: preset?.sceneSettings.environment ?? null,
    backgroundPrompt: preset?.sceneSettings.backgroundPrompt ?? null,
    seconds,
    beats: storyboard?.scenes ?? [],
    ending: storyboard?.ending ?? null,
    prompt: preset && storyboard ? presetMotionPrompt(preset.id) : null,
  };
}

export type StudioPresetProposal = NonNullable<ReturnType<typeof studioPresetProposal>>;

function recipeSoundtrack(id: string): PresetSoundtrack | null {
  return selectPresetSoundtrack(id);
}

export function studioPresetIsComingSoon(id: string): boolean {
  return studioPresetProposal(id)?.comingSoon !== false;
}

export function presetMotionPrompt(presetId: string): string | null {
  if (!isMotionActionPresetId(presetId)) return null;
  const preset = getMotionActionPreset(presetId);
  if (!preset) return null;
  return [
    preset.promptTemplate.trim(),
    `Environment: ${preset.sceneSettings.environment}.`,
    preset.sceneSettings.backgroundPrompt.trim(),
    motionPresetStoryboardPromptBlock(preset.id),
    preset.negativePrompt.trim(),
    "Keep the person from the start photo recognizable. No added speech, logos or on-screen text.",
  ].filter(Boolean).join("\n");
}

export function presetStartImage(references: Array<Pick<ProposalReference, "kind" | "id" | "role" | "segment">>): ProposalReference | null {
  const images = references.filter((item) => item.kind === "image" && (!item.role || item.role === "start" || item.role === "reference") && (item.segment == null || item.segment === 1));
  if (images.length !== 1) return null;
  const image = images[0]!;
  return { kind: "image", id: image.id, role: image.role === "start" ? "start" : "reference", segment: 1 };
}

export function presetFollowUpBlocked(messages: string[], locale: "nl" | "en" = "nl"): string | null {
  const intent = readCustomerIntent(messages.join("\n"), locale);
  if (intent.exclusions.includes("video")) {
    return locale === "en" ? "This preset makes a video. Remove the video exclusion to order it." : "Deze preset maakt een video. Haal de uitsluiting van video weg om te bestellen.";
  }
  if (intent.parts.some((part) => (EXTRA_LAYERS as readonly string[]).includes(part)) || intent.workflow === "edit_video") {
    return locale === "en"
      ? "This preset order is one video from your photo, with the preset music and effects. Speech, logos and extra layers are not included."
      : "Deze presetbestelling is één video van jouw foto, met de muziek en effecten van de preset. Spraak, logo's en extra lagen zitten er niet in.";
  }
  return null;
}

export function presetOrderUnavailable(preset: StudioPresetProposal, en: boolean): string {
  switch (preset.blocker) {
    case "preset_unreliable":
      return en ? "This preset stays unavailable until the planned action can be produced reliably."
        : "Deze preset blijft dicht tot de geplande actie betrouwbaar gemaakt kan worden.";
    case "preset_recipe":
      return en ? "Studio can plan this preset, but cannot yet order its exact scenes, background and references."
        : "Je kunt deze preset voorbereiden. Studio kan de geplande scènes, achtergrond en referenties nog niet samen uitvoeren.";
    case "business_recipe":
      return en ? "Studio cannot yet order this template with the original product or location references and the requested layers."
        : "Studio kan deze template met de originele product- of locatiereferenties en de gevraagde lagen nog niet bestellen.";
    case "guest_price_and_rights":
      return en ? "Participation is not for sale: the price and permission to use guest material are not yet confirmed."
        : "Deelname is nog niet bestelbaar: de prijs en toestemming voor gastmateriaal zijn nog niet bevestigd.";
    case "price":
      return en ? "There is no active 1080p price for this preset duration."
        : "Voor de duur van deze preset is geen actieve 1080p-prijs.";
    default:
      return en ? "Choose one private photo of the person for this preset."
        : "Kies één privéfoto van de persoon voor deze preset.";
  }
}

export function presetOrderSummary(preset: StudioPresetProposal, en: boolean): string {
  const price = preset.checkoutHc;
  if (preset.delivery === "complete") {
    return en
      ? `${preset.title}: one complete ${preset.seconds}-second 1080p video from your photo, using this preset's prompt, setting, planned action, catalog music${preset.soundtrack?.ambientTrackId ? ", matching ambience" : ""} and Studio effects.${price != null ? ` ${price} HC.` : ""} Speech and lip-sync are not included. Extra reference photos stay private and are not mixed into this shot.`
      : `${preset.title}: één complete video van ${preset.seconds} seconden in 1080p van jouw foto, met de prompt, omgeving, geplande actie, catalogusmuziek${preset.soundtrack?.ambientTrackId ? ", passende omgevingsklank" : ""} en Studio-effecten van deze preset.${price != null ? ` ${price} HC.` : ""} Spraak en lipsync zitten er niet in. Extra referentiefoto's blijven privé en gaan niet mee in dit shot.`;
  }
  return en
    ? `${preset.title}: one silent ${preset.seconds}-second 1080p video from your photo, using this preset's prompt, setting and planned action.${price != null ? ` ${price} HC.` : ""} Extra reference photos stay private and are not mixed into this shot.`
    : `${preset.title}: één stille video van ${preset.seconds} seconden in 1080p van jouw foto, met de prompt, omgeving en geplande actie van deze preset.${price != null ? ` ${price} HC.` : ""} Extra referentiefoto's blijven privé en gaan niet mee in dit shot.`;
}

export function presetDeliveryLabel(preset: StudioPresetProposal, en: boolean): string {
  if (preset.delivery === "coming_soon") return en ? "Coming soon" : "Binnenkort beschikbaar";
  if (preset.delivery === "complete") return en ? "Complete preset" : "Complete preset";
  return en ? "Silent base version" : "Stille basisversie";
}
