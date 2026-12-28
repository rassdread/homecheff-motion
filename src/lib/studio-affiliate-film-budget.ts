/**
 * Bounded affiliate-film budgets.
 * Nominal HC uses the live catalog. Effective customer cost is isolated-wallet HC.
 * Provider cost is the real supplier estimate. Chat stays a USD chat-budget item.
 */

import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { LIVE_IMAGE_EDIT_MAX_USD, OPENAI_DALLE3_IMAGE_USD, OPENAI_VISION_BASE_USD } from "@/lib/studio-cost-estimates";
import { q3Turbo1080Quote, usdToEur, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";
import type { DirectionShot } from "@/lib/studio-2-customer-direction";
type ProposalCost = {
  id: string;
  action: string;
  status: "priced" | "unpriced" | "reuse" | "local";
  hc: number | null;
  proposalHc: number | null;
  executed: false;
};

export const EVA_DUTCH_VOICE = {
  name: "Annie - Warm & Friendly Dutch",
  voiceId: "fhanKiMm3UwoLV7DVYQm",
  language: "nl",
  accent: "dutch",
  gender: "female",
} as const;

export const EVA_DUTCH_VOICE_ALTERNATIVE = {
  name: "Anne - Friendly & Calm",
  voiceId: "46eAUFOjYHnAbq9XpWMc",
  language: "nl",
  accent: "dutch",
  gender: "female",
} as const;

const VOICE_USD = 0.03;
const SFX_USD = 0.04;
const MUSIC_USD = 0.08;
const CHAT_USD = 2;

export type BudgetLine = {
  id: string;
  action: string;
  hc: number;
  providerUsd: number;
  note: string;
};

export type FilmBudget = {
  id: "A" | "B";
  title: string;
  lines: BudgetLine[];
  nominalHc: number;
  effectiveCustomerHc: number;
  providerUsd: number;
  providerEur: number;
  chatUsd: number;
};

function hc(action: string, fallback: number): number {
  return activeActionHc(action) ?? fallback;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function sum(lines: BudgetLine[], key: "hc" | "providerUsd"): number {
  return round4(lines.reduce((total, line) => total + line[key], 0));
}

export function isAffiliateFilmBrief(text: string): boolean {
  const value = text.toLocaleLowerCase("nl");
  return /affiliate/.test(value) && /cheff/.test(value) && /designer/.test(value) && /rasta/.test(value);
}

export function affiliateFilmShots(): DirectionShot[] {
  return [
    {
      id: "walk",
      title: "Gezamenlijke ontdekking",
      seconds: 5,
      camera: "wide",
      gaze: "CHEFF, DESIGNER en RASTA lopen samen naar de mysterieuze energiebron. Niemand spreekt.",
      speech: null,
      lipsync: "none",
      reuse: false,
    },
    {
      id: "smoke",
      title: "Volledige rookbedekking",
      seconds: 5,
      camera: "wide",
      gaze: "Rook, lichtflitsen en vonken bedekken alle drie volledig. Geen portaal of doorgangsboog.",
      speech: null,
      lipsync: "none",
      reuse: false,
    },
    {
      id: "reveal",
      title: "Fotorealistische terugkeer",
      seconds: 5,
      camera: "medium",
      gaze: "De rook trekt op. De drie komen gelijktijdig als fotorealistische personen naar voren gelopen.",
      speech: null,
      lipsync: "none",
      reuse: false,
    },
    {
      id: "dialogue",
      title: "Geld verdienen",
      seconds: 5,
      camera: "close_up",
      gaze: "RASTA spreekt. CHEFF reageert. Eén mond tegelijk.",
      speech: "Wauw! Maar hoe gaan we nu geld verdienen?",
      lipsync: "one-face",
      reuse: false,
    },
    {
      id: "eva",
      title: "Eva en de echte website",
      seconds: 5,
      camera: "medium",
      gaze: "Eva legt het affiliateprogramma uit. Daarna volgt de geüploade echte website en de eindkaart.",
      speech: "Word HomeCheff-affiliate. Deel onze video's met je persoonlijke link en verdien commissie bij betaald gebruik dat meetelt.",
      lipsync: "one-face",
      reuse: false,
    },
  ];
}

function characterLines(): BudgetLine[] {
  return [
    { id: "cheff-realistic-reuse", action: "character_reuse", hc: 0, providerUsd: 0, note: "CHEFF Realistisch blijft de bestaande variant." },
    { id: "designer-realistic", action: "image_edit", hc: hc("image_edit", 14), providerUsd: LIVE_IMAGE_EDIT_MAX_USD, note: "DESIGNER Realistisch vanuit het originele mascotteportret." },
    { id: "rasta-realistic", action: "image_edit", hc: hc("image_edit", 14), providerUsd: LIVE_IMAGE_EDIT_MAX_USD, note: "RASTA Realistisch vanuit het originele mascotteportret." },
  ];
}

function transformationLines(): BudgetLine[] {
  const edit = hc("image_edit", 14);
  const motion = hc("motion_render_5s_1080p_turbo", 82);
  const vision = hc("premium_vision_analysis", 8);
  const sfx = hc("sfx_generation", 11);
  const motionUsd = q3Turbo1080Quote(5).usd;
  return [
    { id: "plate-walk", action: "image_edit", hc: edit, providerUsd: LIVE_IMAGE_EDIT_MAX_USD, note: "Startplaat: drie mascottes lopen samen." },
    { id: "plate-smoke", action: "image_edit", hc: edit, providerUsd: LIVE_IMAGE_EDIT_MAX_USD, note: "Rookplaat: volledige bedekking, onzichtbare overgang." },
    { id: "plate-reveal", action: "image_edit", hc: edit, providerUsd: LIVE_IMAGE_EDIT_MAX_USD, note: "Eindplaat: fotorealistisch trio." },
    { id: "motion-clip-1", action: "motion_render_5s_1080p_turbo", hc: motion, providerUsd: motionUsd, note: "Fragment 1: lopen tot volledige rook." },
    { id: "motion-clip-2", action: "motion_render_5s_1080p_turbo", hc: motion, providerUsd: motionUsd, note: "Fragment 2: rook tot fotorealistische terugkeer." },
    { id: "qc-transform", action: "premium_vision_analysis", hc: vision * 4, providerUsd: OPENAI_VISION_BASE_USD * 4, note: "QC op twee portretten en twee transformatiefragmenten." },
    { id: "sfx-smoke", action: "sfx_generation", hc: sfx, providerUsd: SFX_USD, note: "Rook, flitsen en vonken." },
    { id: "montage-a", action: "montage_local", hc: 0, providerUsd: 0, note: "Lokale montage van de twee fragmenten." },
  ];
}

function completeFilmExtraLines(): BudgetLine[] {
  const edit = hc("image_edit", 14);
  const image = hc("image_generation", 8);
  const motion = hc("motion_render_5s_1080p_turbo", 82);
  const voice = hc("voice_generation", 8);
  const lipsync = hc("lipsync_5s", 20);
  const vision = hc("premium_vision_analysis", 8);
  const sfx = hc("sfx_generation", 11);
  const music = hc("music_generation", 22);
  const motionUsd = q3Turbo1080Quote(5).usd;
  const lipsyncUsd = viduLipsyncQuote(5).usd;
  return [
    { id: "eva-identity", action: "image_generation", hc: image, providerUsd: OPENAI_DALLE3_IMAGE_USD, note: "Eva-identiteit, nog niet gegenereerd." },
    { id: "plate-dialogue", action: "image_edit", hc: edit, providerUsd: LIVE_IMAGE_EDIT_MAX_USD, note: "Dialoogplaat na de transformatie." },
    { id: "plate-eva", action: "image_edit", hc: edit, providerUsd: LIVE_IMAGE_EDIT_MAX_USD, note: "Eva in beeld naast de echte website." },
    { id: "motion-dialogue", action: "motion_render_5s_1080p_turbo", hc: motion, providerUsd: motionUsd, note: "Dialoogfragment RASTA en CHEFF." },
    { id: "motion-eva", action: "motion_render_5s_1080p_turbo", hc: motion, providerUsd: motionUsd, note: "Eva-uitleg en websitebeeld." },
    { id: "voice-rasta", action: "voice_generation", hc: voice, providerUsd: VOICE_USD, note: "Bestaande RASTA-stem, nieuwe regel." },
    { id: "voice-cheff", action: "voice_generation", hc: voice, providerUsd: VOICE_USD, note: "Bestaande CHEFF-stem, nieuwe regel." },
    { id: "voice-eva", action: "voice_generation", hc: voice, providerUsd: VOICE_USD, note: "Nieuwe Nederlandse Eva-stem, geen kloon." },
    { id: "lipsync-rasta", action: "lipsync_5s", hc: lipsync, providerUsd: lipsyncUsd, note: "Lipsync RASTA." },
    { id: "lipsync-cheff", action: "lipsync_5s", hc: lipsync, providerUsd: lipsyncUsd, note: "Lipsync CHEFF." },
    { id: "lipsync-eva", action: "lipsync_5s", hc: lipsync, providerUsd: lipsyncUsd, note: "Lipsync Eva." },
    { id: "qc-film", action: "premium_vision_analysis", hc: vision * 3, providerUsd: OPENAI_VISION_BASE_USD * 3, note: "QC op Eva, dialoog en eindmontage." },
    { id: "music", action: "music_generation", hc: music, providerUsd: MUSIC_USD, note: "Nieuwe filmmuziek als bibliotheek niet volstaat." },
    { id: "sfx-film", action: "sfx_generation", hc: sfx, providerUsd: SFX_USD, note: "Aanvullende film-SFX." },
    { id: "website-upload", action: "montage_local", hc: 0, providerUsd: 0, note: "Geüploade echte affiliatewebsite, lokale montage." },
    { id: "end-card", action: "montage_local", hc: 0, providerUsd: 0, note: "Officiële eindkaart en logo." },
  ];
}

function pack(id: "A" | "B", title: string, lines: BudgetLine[]): FilmBudget {
  const providerUsd = round4(sum(lines, "providerUsd") + CHAT_USD);
  return {
    id,
    title,
    lines,
    nominalHc: sum(lines, "hc"),
    effectiveCustomerHc: sum(lines, "hc"),
    providerUsd,
    providerEur: usdToEur(providerUsd),
    chatUsd: CHAT_USD,
  };
}

export function affiliateFilmBudgetA(): FilmBudget {
  return pack("A", "Realistische personages plus gezamenlijke rooktransformatie", [...characterLines(), ...transformationLines()]);
}

export function affiliateFilmBudgetB(): FilmBudget {
  return pack("B", "Complete affiliatefilm", [...characterLines(), ...transformationLines(), ...completeFilmExtraLines()]);
}

export function affiliateFilmProposalCosts(): ProposalCost[] {
  const edit = hc("image_edit", 14);
  const motion = hc("motion_render_5s_1080p_turbo", 82);
  const voice = hc("voice_generation", 8);
  const lipsync = hc("lipsync_5s", 20);
  const vision = hc("premium_vision_analysis", 8);
  return [
    { id: "reuse-transformation", action: "motion_reuse", status: "reuse", hc: 0, proposalHc: null, executed: false },
    { id: "expression-plate", action: "image_edit", status: "priced", hc: edit, proposalHc: null, executed: false },
    { id: "walk-repair", action: "motion_render_5s_1080p_turbo", status: "priced", hc: motion, proposalHc: null, executed: false },
    { id: "walk-qc", action: "premium_vision_analysis", status: "priced", hc: vision, proposalHc: null, executed: false },
    { id: "pre-voices", action: "voice_generation", status: "priced", hc: voice * 3, proposalHc: null, executed: false },
    { id: "pre-motion", action: "motion_render_5s_1080p_turbo", status: "priced", hc: motion, proposalHc: null, executed: false },
    { id: "pre-lipsync", action: "lipsync_5s", status: "priced", hc: lipsync * 3, proposalHc: null, executed: false },
    { id: "pre-qc", action: "premium_vision_analysis", status: "priced", hc: vision, proposalHc: null, executed: false },
    { id: "post-voices", action: "voice_generation", status: "priced", hc: voice * 2, proposalHc: null, executed: false },
    { id: "post-motion", action: "motion_render_5s_1080p_turbo", status: "priced", hc: motion, proposalHc: null, executed: false },
    { id: "post-lipsync", action: "lipsync_5s", status: "priced", hc: lipsync * 2, proposalHc: null, executed: false },
    { id: "post-qc", action: "premium_vision_analysis", status: "priced", hc: vision, proposalHc: null, executed: false },
    { id: "eva-voice", action: "voice_generation", status: "priced", hc: voice, proposalHc: null, executed: false },
    { id: "website-endcard", action: "montage_local", status: "local", hc: 0, proposalHc: null, executed: false },
  ];
}

export function affiliateCharacterProposals() {
  return {
    reuse: {
      name: "CHEFF Realistisch",
      id: "cmy1tpn0f00012j15czoyx3t1",
      reference: "/api/studio/characters/cmy1tpn0f00012j15czoyx3t1/media?kind=portrait",
      hc: 0,
    },
    designer: {
      name: "DESIGNER Realistisch",
      parentId: "cmxgs7h62001xkw08ipk56exl",
      parentName: "HomeCheff - The Journey - DESIGNER",
      reference: "/api/studio/characters/cmxgs7h62001xkw08ipk56exl/media?kind=portrait",
      keep: ["navy beret", "long wavy brown hair", "navy apron", "pearl earring", "adult human proportions"],
      hc: hc("image_edit", 14),
      architecture: "variant-lock",
    },
    rasta: {
      name: "RASTA Realistisch",
      parentId: "cmxgs7euv001fkw08764lu15b",
      parentName: "HomeCheff - The Journey - Rasta Entrepreneur",
      reference: "/api/studio/characters/cmxgs7euv001fkw08764lu15b/media?kind=portrait",
      keep: ["dreadlocks", "short beard", "olive shirt", "white sneakers", "adult human proportions"],
      hc: hc("image_edit", 14),
      architecture: "variant-lock",
    },
    eva: {
      name: "Eva",
      identity: "Volwassen Nederlandse vrouw, warm en duidelijk, affiliate-uitleg zonder inkomensgarantie.",
      voice: EVA_DUTCH_VOICE,
      alternativeVoice: EVA_DUTCH_VOICE_ALTERNATIVE,
      portraitHc: hc("image_generation", 8),
      voiceHc: hc("voice_generation", 8),
    },
    paidGenerationStarted: false as const,
    providerCalls: 0 as const,
  };
}
