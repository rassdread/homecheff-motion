/**
 * Prepared original Christmas reggae variants.
 * These prompts are generation-ready. Paid generation stays blocked until the owner releases the budget.
 */

import { estimatedMusicUsd, FASE511_VARIANT_SECONDS } from "@/lib/studio-fase511-music-quote";
import { musicFingerprint, type MusicFingerprintInput } from "@/lib/studio-music-intent";

export type ChristmasReggaeVariantId = "A" | "B" | "C";

export type ChristmasReggaeVariant = {
  id: ChristmasReggaeVariantId;
  previewId: "PREVIEW_A_JAMAICAN_CHRISTMAS" | "PREVIEW_B_CARIBBEAN_CHRISTMAS" | "PREVIEW_C_CHRISTMAS_REGGAE_COMEDY";
  titleNl: string;
  titleEn: string;
  styleNl: string;
  descriptionNl: string;
  durationSeconds: number;
  tempoBpm: number;
  instrumental: true;
  prompt: string;
  estimatedUsd: number;
};

export const CHRISTMAS_REGGAE_VARIANTS: ChristmasReggaeVariant[] = [
  {
    id: "A",
    previewId: "PREVIEW_A_JAMAICAN_CHRISTMAS",
    titleNl: "Jamaicaanse kerstreggae",
    titleEn: "Jamaican Christmas",
    styleNl: "Rustige kerstreggae",
    descriptionNl: "Warme one-drop, herkenbare kerstmelodie en slee bells vanaf de eerste seconden.",
    durationSeconds: FASE511_VARIANT_SECONDS,
    tempoBpm: 85,
    instrumental: true,
    estimatedUsd: estimatedMusicUsd(FASE511_VARIANT_SECONDS),
    prompt: [
      "Create an original, professionally produced instrumental Jamaican Christmas reggae soundtrack for a warm, humorous holiday advertising film.",
      "Make the Christmas atmosphere immediately recognizable within the first two seconds.",
      "Use authentic relaxed Jamaican one-drop drums, warm deep melodic bass, crisp offbeat skank guitars, gentle Hammond organ, festive sleigh bells and a memorable original Christmas melody played by soft glockenspiel and clean electric guitar.",
      "The Christmas melody must be clearly audible and memorable, with a joyful holiday feeling throughout the composition.",
      "Create a natural reggae groove with human timing, musical dynamics and an organic live-band sound.",
      "The atmosphere should feel like Christmas celebrated in Jamaica, warm, festive, relaxed and cheerful.",
      "Leave enough sonic space for Dutch spoken dialogue, comedic timing, sound effects and a female commercial voice-over.",
      "Introduce a playful musical lift around the middle of the composition and finish with a satisfying festive musical ending.",
      "No vocals, no singing, no humming, no spoken words, no vocal samples, no aggressive brass, no heavy EDM, no trap, no chiptune, no childish cartoon music, no cinematic trailer music.",
      "Instrumental only.",
    ].join(" "),
  },
  {
    id: "B",
    previewId: "PREVIEW_B_CARIBBEAN_CHRISTMAS",
    titleNl: "Caribische kerstmuziek",
    titleEn: "Caribbean Christmas",
    styleNl: "Tropische Caribbean Christmas",
    descriptionNl: "Steel pans, slee bells en een vrolijke Caribische kersthaak vanaf het begin.",
    durationSeconds: FASE511_VARIANT_SECONDS,
    tempoBpm: 92,
    instrumental: true,
    estimatedUsd: estimatedMusicUsd(FASE511_VARIANT_SECONDS),
    prompt: [
      "Create an original instrumental Caribbean Christmas soundtrack combining authentic reggae, subtle calypso influences and a festive tropical holiday atmosphere.",
      "Start immediately with a catchy original Christmas hook performed by warm melodic steel pans, sleigh bells and soft festive percussion.",
      "Use a bouncy Caribbean bassline, relaxed reggae guitar offbeats, organic percussion, gentle congas, rhythmic shakers, subtle organ chords and tasteful steel drum melodies.",
      "The track must sound unmistakably festive and Christmassy, while keeping a strong Caribbean musical identity.",
      "Imagine a joyful Caribbean Christmas celebration, warm lights, family, laughter, delicious food and a friendly neighbourhood atmosphere.",
      "Make the instrumental memorable, modern and suitable for a high-quality vertical social media comedy commercial.",
      "The music should support spoken jokes without competing with dialogue.",
      "Keep the arrangement clear during voice-over sections. Create a short uplifting variation followed by a clean, warm and memorable musical ending.",
      "No vocals, no singing, no humming, no spoken words, no vocal samples, no EDM drops, no aggressive percussion, no childish sound effects and no generic corporate music.",
      "Instrumental only.",
    ].join(" "),
  },
  {
    id: "C",
    previewId: "PREVIEW_C_CHRISTMAS_REGGAE_COMEDY",
    titleNl: "Grappige kerstreggae",
    titleEn: "Christmas Reggae Comedy",
    styleNl: "Grappige kerstreggae",
    descriptionNl: "Kerst en reggae meteen herkenbaar, met ruimte voor de grap en een korte flashbackwending.",
    durationSeconds: FASE511_VARIANT_SECONDS,
    tempoBpm: 88,
    instrumental: true,
    estimatedUsd: estimatedMusicUsd(FASE511_VARIANT_SECONDS),
    prompt: [
      "Compose an original, catchy and humorous Christmas reggae instrumental for a recurring comedy series featuring expressive characters, a Christmas plant decorated with Dutch oliebollen and a playful holiday story.",
      "The opening must immediately communicate both Christmas and authentic reggae.",
      "Use a memorable original festive melody, warm reggae bass, crisp offbeat guitar, relaxed one-drop drums, subtle organ, sleigh bells, glockenspiel, playful Caribbean percussion and occasional tasteful steel pan accents.",
      "Create a confident, slightly cheeky musical personality with a warm festive atmosphere and strong rhythmic groove.",
      "The music should feel naturally funny through musical timing and playful instrumental phrasing.",
      "Leave small natural spaces for punchlines, surprised reactions and comedic dialogue.",
      "Around the middle of the composition, introduce a short musical change suitable for a humorous flashback to a local Dutch oliebollen stall.",
      "Return smoothly to the original festive groove for the final group scene and finish with a short recognizable Christmas musical signature.",
      "The result must sound like a professionally produced commercial soundtrack that people would enjoy hearing again on social media.",
      "No vocals, no singing, no humming, no spoken words, no childish cartoon music, no clown music, no whistles, no aggressive EDM, no generic corporate background music and no excessive cinematic orchestration.",
      "Instrumental only.",
    ].join(" "),
  },
];

export function christmasReggaeVariant(id: ChristmasReggaeVariantId): ChristmasReggaeVariant {
  const variant = CHRISTMAS_REGGAE_VARIANTS.find((item) => item.id === id);
  if (!variant) throw new Error(`UNKNOWN_VARIANT:${id}`);
  return variant;
}

export function christmasReggaeFingerprint(input: {
  ownerId: string;
  projectId: string;
  variant: ChristmasReggaeVariant;
}): string {
  const payload: MusicFingerprintInput = {
    ownerId: input.ownerId,
    projectId: input.projectId,
    intent: "GENERATE_NEW_MUSIC",
    source: "ai_generated",
    style: input.variant.styleNl,
    genre: "christmas_reggae",
    durationSeconds: input.variant.durationSeconds,
    tempoBpm: input.variant.tempoBpm,
    instrumentation: input.variant.descriptionNl,
    mood: "festive",
    instrumental: true,
    provider: "elevenlabs_music",
    model: "eleven_music",
    instructions: input.variant.prompt,
    rightsStatus: "UNVERIFIED",
  };
  return musicFingerprint(payload);
}

export function threeVariantQuoteUsd(): number {
  return Math.round(CHRISTMAS_REGGAE_VARIANTS.reduce((sum, variant) => sum + variant.estimatedUsd, 0) * 10000) / 10000;
}
