/**
 * Customer-chat plan for the approved comedy and for any other generative request.
 * Prices the existing catalog. Does not call a provider and does not debit HC.
 */

import { createHash } from "node:crypto";
import { quoteLockedMusicCharge, quoteLockedSpeechCharge } from "@/lib/elevenlabs-audio-pricing";
import { canSelectCatalogTrack } from "@/lib/free-music/admit-track";
import { loadFreeMusicRegistry } from "@/lib/free-music/registry";
import {
  estimateLipsyncReservedUsd,
  LIPSYNC_SADTALKER_RESERVED_USD,
} from "@/lib/lipsync/config";
import {
  APPROVED_TTS_MODEL,
  CHEFF_CHARACTER_ID,
  DESIGNER_CHARACTER_ID,
  RASTA_CHARACTER_ID,
  approvedVoiceForCharacter,
} from "@/lib/studio-approved-character-voices";
import { getActionCost } from "@/server/studio-account/studio-action-cost-registry";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { buildProductionBrief } from "@/lib/studio-production-brief-builder";
import { MOTION_5S_PROVIDER_USD, quoteMotionClip } from "@/lib/studio-video-hc-pricing";

export const HISTORICAL_COMEDY_BUDGET_HC = 657;

/** Planning rate until the finished voice file replaces it. Not a billed unit. */
const SPEECH_CHARS_PER_SECOND = 13;

export type GenerativeQuoteLine = {
  id: string;
  sceneId: string;
  action: string;
  speaker: string | null;
  spokenText: string | null;
  scriptStatus: "approved" | "proposal" | "stored" | "cue";
  reuse: boolean;
  model: string | null;
  /** Creative length. An estimate until the voice file exists. */
  durationSeconds: number | null;
  /** Catalog seconds actually priced. Null when the line is not a motion unit. */
  billedSeconds: number | null;
  requests: number;
  hc: number | null;
  hcBasis: "fixed_catalog" | "reuse" | "unpriced";
  providerUsd: number | null;
  providerBasis: "fixed_reservation" | "estimate" | "fixed_unit" | "none";
  dependsOn: string[];
  /** Provider text. The spoken line stays in spokenText. Not part of the quote id. */
  requestText?: string | null;
  note: string;
};

/** Hard ceiling for this Dutch production. A later retry cannot raise it. */
export const COMEDY_QUOTE_MAX_HC = 990;

export type ComedyLanguage = "nl" | "en";

export type ComedyBeat = "discovery" | "misunderstanding" | "punchline" | "reveal" | "basket";

export type ComedyScriptLine = {
  id: string;
  beat: ComedyBeat;
  speaker: "Rasta" | "CHEFF";
  characterId: string;
  text: string;
  scriptStatus: "approved" | "proposal" | "stored";
};

export const DUTCH_COMEDY_LINES: ComedyScriptLine[] = [
  {
    id: "rasta-discovery",
    beat: "discovery",
    speaker: "Rasta",
    characterId: RASTA_CHARACTER_ID,
    text: "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?",
    scriptStatus: "approved",
  },
  {
    id: "cheff-misunderstanding",
    beat: "misunderstanding",
    speaker: "CHEFF",
    characterId: CHEFF_CHARACTER_ID,
    text: "Mon dieu! Rasta, niet dát soort planten!",
    scriptStatus: "approved",
  },
  {
    id: "rasta-grown",
    beat: "misunderstanding",
    speaker: "Rasta",
    characterId: RASTA_CHARACTER_ID,
    text: "Maar brother, het heet toch GROWN?",
    scriptStatus: "approved",
  },
  {
    id: "cheff-punchline",
    beat: "punchline",
    speaker: "CHEFF",
    characterId: CHEFF_CHARACTER_ID,
    text: "GROWN, mon ami. Niet blowen!",
    scriptStatus: "approved",
  },
  {
    id: "cheff-reveal",
    beat: "reveal",
    speaker: "CHEFF",
    characterId: CHEFF_CHARACTER_ID,
    text: "Die tomaten, paprika's en pepers mogen er wél op!",
    scriptStatus: "approved",
  },
  {
    id: "rasta-basket",
    beat: "basket",
    speaker: "Rasta",
    characterId: RASTA_CHARACTER_ID,
    text: "Oké brother… tomaatjes dan!",
    scriptStatus: "approved",
  },
];

/**
 * Only the punchline exists as a stored English counterpart.
 * The other five lines are proposals and are not approved dialogue.
 */
export const ENGLISH_COMEDY_LINES: ComedyScriptLine[] = [
  {
    id: "rasta-discovery",
    beat: "discovery",
    speaker: "Rasta",
    characterId: RASTA_CHARACTER_ID,
    text: "Look brother, I grew all of this myself! Completely organic. Can this go on HomeCheff too?",
    scriptStatus: "proposal",
  },
  {
    id: "cheff-misunderstanding",
    beat: "misunderstanding",
    speaker: "CHEFF",
    characterId: CHEFF_CHARACTER_ID,
    text: "Mon dieu! Rasta, not that kind of plant!",
    scriptStatus: "proposal",
  },
  {
    id: "rasta-grown",
    beat: "misunderstanding",
    speaker: "Rasta",
    characterId: RASTA_CHARACTER_ID,
    text: "But brother, it is called GROWN, isn't it?",
    scriptStatus: "proposal",
  },
  {
    id: "cheff-punchline",
    beat: "punchline",
    speaker: "CHEFF",
    characterId: CHEFF_CHARACTER_ID,
    text: "GROWN, mon ami. Not BLOWN!",
    scriptStatus: "stored",
  },
  {
    id: "cheff-reveal",
    beat: "reveal",
    speaker: "CHEFF",
    characterId: CHEFF_CHARACTER_ID,
    text: "Those tomatoes, bell peppers and chillies can go on!",
    scriptStatus: "proposal",
  },
  {
    id: "rasta-basket",
    beat: "basket",
    speaker: "Rasta",
    characterId: RASTA_CHARACTER_ID,
    text: "Okay brother… little tomatoes then!",
    scriptStatus: "proposal",
  },
];

const LIPSYNC_REGISTRY = getActionCost("lipsync_talking_avatar");

export const LIPSYNC_PRICE_BASIS = {
  /** What the comedy jobs actually ran. The older quote label was replicate_sadtalker. */
  model: "zf-kbot/sonic",
  historicalQuoteModel: "replicate_sadtalker",
  version: "c6d80220ce71d8df04d5dbf2b189b70b9f4937aea6a030de12cb46951b24d134",
  unit: "per_request" as const,
  /** Reservation used by estimateLipsyncReservedUsd for SadTalker. */
  reservedUsd: LIPSYNC_SADTALKER_RESERVED_USD,
  /** Published run price stored as the registry actual estimate. Not the reservation. */
  publishedEstimateUsd: LIPSYNC_REGISTRY?.actualCostEstimateUsd ?? null,
  registryReservedUsd: LIPSYNC_REGISTRY?.reservedCostUsd ?? null,
  hc: STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar,
  source:
    "src/lib/lipsync/config.ts LIPSYNC_SADTALKER_RESERVED_USD via estimateLipsyncReservedUsd; registry lipsync_talking_avatar reservedCostUsd 0.2 and actualCostEstimateUsd 0.15",
};

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function estimateSpeechSeconds(text: string): number {
  const seconds = text.trim().length / SPEECH_CHARS_PER_SECOND;
  return Math.max(2, Math.round(seconds * 10) / 10);
}

function nextMotionUnitSeconds(creativeSeconds: number): number {
  return Math.ceil(creativeSeconds / 5) * 5;
}

function punchlineRequestText(spoken: string): string {
  if (spoken === "GROWN, mon ami. Niet blowen!") {
    return 'GROWN, mon ami. <break time="0.3s" /> Niet blowen!';
  }
  if (spoken === "GROWN, mon ami. Not BLOWN!") {
    return 'GROWN, mon ami. <break time="0.3s" /> Not BLOWN!';
  }
  return spoken;
}

function speechLine(language: ComedyLanguage, line: ComedyScriptLine): GenerativeQuoteLine {
  const voice = approvedVoiceForCharacter(line.characterId);
  const requestText = punchlineRequestText(line.text);
  const quote = quoteLockedSpeechCharge({
    characterCount: requestText.length,
    modelId: APPROVED_TTS_MODEL,
    variants: 1,
  });
  return {
    id: `${language}-voice-${line.id}`,
    sceneId: line.id,
    action: "voice_generation",
    speaker: line.speaker,
    spokenText: line.text,
    requestText,
    scriptStatus: line.scriptStatus,
    reuse: false,
    model: voice ? `${voice.voiceName} / ${voice.modelId}` : null,
    durationSeconds: estimateSpeechSeconds(line.text),
    billedSeconds: null,
    requests: 1,
    hc: quote.chargeHc,
    hcBasis: quote.chargeHc == null ? "unpriced" : "fixed_catalog",
    providerUsd: quote.providerUsd,
    providerBasis: "estimate",
    dependsOn: [],
    note:
      line.scriptStatus === "proposal"
        ? "Proposal only. Not approved dialogue and not a generation."
        : "One request. The spoken line is unchanged. Provider text may add the v2 break on the punchline.",
  };
}

function lipsyncLine(language: ComedyLanguage, line: ComedyScriptLine): GenerativeQuoteLine {
  const reserved = estimateLipsyncReservedUsd({
    provider: "replicate_sadtalker",
    durationSeconds: estimateSpeechSeconds(line.text),
  });
  return {
    id: `${language}-lipsync-${line.id}`,
    sceneId: line.id,
    action: "lipsync_talking_avatar",
    speaker: line.speaker,
    spokenText: line.text,
    scriptStatus: line.scriptStatus,
    reuse: false,
    model: LIPSYNC_PRICE_BASIS.model,
    durationSeconds: estimateSpeechSeconds(line.text),
    billedSeconds: null,
    requests: 1,
    hc: LIPSYNC_PRICE_BASIS.hc,
    hcBasis: "fixed_catalog",
    providerUsd: reserved,
    providerBasis: "fixed_reservation",
    dependsOn: [`${language}-voice-${line.id}`],
    note: "Approved still of this speaker plus that line's finished voice file. No second voice, and no lipsync on a crowded frame. The 100 HC line is unchanged. The $0.20 figure is the old SadTalker reservation, not a Sonic invoice.",
  };
}

function motionLine(input: {
  language: ComedyLanguage;
  id: string;
  sceneId: string;
  creativeSeconds: number;
  dependsOn: string[];
  note: string;
}): GenerativeQuoteLine {
  const billed = nextMotionUnitSeconds(input.creativeSeconds);
  const clip = quoteMotionClip(billed);
  return {
    id: `${input.language}-motion-${input.id}`,
    sceneId: input.sceneId,
    action: "motion_render_5s_720p_turbo",
    speaker: null,
    spokenText: null,
    scriptStatus: "cue",
    reuse: false,
    model: "vidu_motion 720p turbo",
    durationSeconds: input.creativeSeconds,
    billedSeconds: clip.ok ? billed : null,
    requests: clip.ok ? clip.units : 0,
    hc: clip.ok ? clip.hc : null,
    hcBasis: clip.ok ? "fixed_catalog" : "unpriced",
    providerUsd: clip.ok ? clip.providerUsd : null,
    providerBasis: "fixed_unit",
    dependsOn: input.dependsOn,
    note: input.note,
  };
}

function reuseLine(input: {
  id: string;
  sceneId: string;
  action: string;
  note: string;
  durationSeconds?: number | null;
}): GenerativeQuoteLine {
  return {
    id: input.id,
    sceneId: input.sceneId,
    action: input.action,
    speaker: null,
    spokenText: null,
    scriptStatus: "cue",
    reuse: true,
    model: null,
    durationSeconds: input.durationSeconds ?? null,
    billedSeconds: null,
    requests: 0,
    hc: 0,
    hcBasis: "reuse",
    providerUsd: 0,
    providerBasis: "none",
    dependsOn: [],
    note: input.note,
  };
}

export function findAllowedReggaeDub(): { searched: number; trackId: string | null } {
  const admitted = loadFreeMusicRegistry().filter((track) => canSelectCatalogTrack(track));
  const hit = admitted.find((track) =>
    /\b(reggae|dub|ska|dancehall)\b/i.test(
      `${track.title} ${track.mood ?? ""} ${track.category ?? ""} ${track.reviewNotes ?? ""}`
    )
  );
  return { searched: admitted.length, trackId: hit?.trackId ?? null };
}

function sumQuote(lines: GenerativeQuoteLine[], blocked: string[]) {
  const pricedHc = lines.reduce((sum, line) => sum + (line.hc ?? 0), 0);
  const open = lines.some((line) => line.hc == null) || blocked.length > 0;
  const providerKnown = lines.every((line) => line.providerUsd != null);
  const totalProviderUsd = providerKnown
    ? round4(lines.reduce((sum, line) => sum + (line.providerUsd ?? 0), 0))
    : null;
  return {
    totalHc: open ? null : pricedHc,
    pricedHc,
    totalProviderUsd: open ? null : totalProviderUsd,
  };
}

export function buildComedyProductionQuote(language: ComedyLanguage) {
  const script = language === "nl" ? DUTCH_COMEDY_LINES : ENGLISH_COMEDY_LINES;
  const lines: GenerativeQuoteLine[] = [];
  const blocked: string[] = [];
  const musicSearch = findAllowedReggaeDub();

  for (const line of script) {
    lines.push(speechLine(language, line));
    lines.push(lipsyncLine(language, line));
  }

  const speech = Object.fromEntries(script.map((line) => [line.id, estimateSpeechSeconds(line.text)]));
  const discoveryCreative = round4(speech["rasta-discovery"] + 0.5);
  const basketCreative = round4(speech["cheff-reveal"] + speech["rasta-basket"] + 1);

  if (language === "nl") {
    lines.push(
      motionLine({
        language,
        id: "garden-discovery",
        sceneId: "rasta-discovery",
        creativeSeconds: discoveryCreative,
        dependsOn: ["nl-voice-rasta-discovery"],
        note: `Garden plate for the discovery. Creative length follows the full first line plus a short hold. Billed as existing 5-second turbo units at $${MOTION_5S_PROVIDER_USD} each, not as a new per-second tariff. The line is not cut to five seconds.`,
      }),
      motionLine({
        language,
        id: "tomato-basket",
        sceneId: "rasta-basket",
        creativeSeconds: basketCreative,
        dependsOn: ["nl-voice-cheff-reveal", "nl-voice-rasta-basket"],
        note: "One basket plate covers the vegetable reveal and the closing line. The two speaking turns stay separate lipsync shots on the approved stills.",
      })
    );
  } else {
    lines.push(
      reuseLine({
        id: "en-motion-garden-discovery",
        sceneId: "rasta-discovery",
        action: "motion_render_5s_720p_turbo",
        durationSeconds: discoveryCreative,
        note: "Reuse the Dutch garden plate. English does not order a second motion clip.",
      }),
      reuseLine({
        id: "en-motion-tomato-basket",
        sceneId: "rasta-basket",
        action: "motion_render_5s_720p_turbo",
        durationSeconds: basketCreative,
        note: "Reuse the Dutch basket plate.",
      })
    );
    blocked.push("english_lines_are_proposals");
  }

  const musicOnSeconds = round4(discoveryCreative + basketCreative);
  if (language === "nl") {
    if (musicSearch.trackId) {
      lines.push(
        reuseLine({
          id: "nl-music-bed",
          sceneId: "score",
          action: "catalog_music",
          durationSeconds: musicOnSeconds,
          note: `Cleared instrumental match ${musicSearch.trackId}.`,
        })
      );
    } else {
      const music = quoteLockedMusicCharge({ durationSeconds: musicOnSeconds, variants: 1 });
      lines.push({
        id: "nl-music-bed",
        sceneId: "score",
        action: "music_generation",
        speaker: null,
        spokenText: null,
        scriptStatus: "cue",
        reuse: false,
        model: "elevenlabs music",
        durationSeconds: musicOnSeconds,
        billedSeconds: null,
        requests: 1,
        hc: music.chargeHc,
        hcBasis: music.chargeHc == null ? "unpriced" : "fixed_catalog",
        providerUsd: music.providerUsd,
        providerBasis: "estimate",
        dependsOn: [],
        note: `No reggae or dub track in the ${musicSearch.searched} admitted catalog recordings. fm_oga_funked_up is not used. This is a separate instrumental generation for the bed that plays under the discovery and returns at the reveal. The misunderstanding and the punchline stay silent. Speech ducks the bed.`,
      });
    }
  } else {
    lines.push(
      reuseLine({
        id: "en-music-bed",
        sceneId: "score",
        action: "catalog_music",
        durationSeconds: musicOnSeconds,
        note: "Reuse the Dutch instrumental bed. No second music generation.",
      })
    );
  }

  lines.push(
    reuseLine({
      id: `${language}-music-stop`,
      sceneId: "misunderstanding",
      action: "music_stop",
      note: "Music stops when CHEFF sees the wrong plants and stays down through the punchline, including the pause around the joke.",
    }),
    reuseLine({
      id: `${language}-music-return`,
      sceneId: "reveal",
      action: "music_return",
      note: "The bed returns on the vegetable reveal and continues through the tomato basket.",
    }),
    reuseLine({
      id: `${language}-ducking`,
      sceneId: "score",
      action: "music_duck",
      note: "While the bed is present, speech ducks it. The silent joke is not a ducked section.",
    }),
    reuseLine({
      id: `${language}-montage`,
      sceneId: "finish",
      action: "montage",
      note: "Timeline, montage, export, and the editor. No provider call.",
    })
  );

  const totals = sumQuote(lines, language === "en" ? [] : blocked);
  const withinCap = totals.totalHc == null || totals.totalHc <= COMEDY_QUOTE_MAX_HC;
  if (!withinCap) blocked.push("above_quote_maximum");
  return {
    language,
    scriptApproved: language === "nl",
    executable: language === "nl" && withinCap,
    lines,
    ...totals,
    totalHc: language === "en" || !withinCap ? null : totals.totalHc,
    maxHc: COMEDY_QUOTE_MAX_HC,
    proposalHc: language === "en" ? totals.pricedHc : null,
    blocked,
    historicalBudgetHc: HISTORICAL_COMEDY_BUDGET_HC,
    historicalBudgetAuthorizesSpend: false as const,
    music: {
      mood: "instrumental reggae/dub",
      catalogSearched: musicSearch.searched,
      catalogMatch: musicSearch.trackId,
      rejectedSubstitute: "fm_oga_funked_up",
      newGeneration: language === "nl" && musicSearch.trackId == null,
    },
    lipsync: LIPSYNC_PRICE_BASIS,
    motionUnit: {
      model: "vidu_motion 720p turbo",
      seconds: 5,
      providerUsd: MOTION_5S_PROVIDER_USD,
      hc: STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo,
      source: "src/lib/studio-video-hc-pricing.ts MOTION_5S_PROVIDER_USD",
    },
    beats: ["discovery", "misunderstanding", "punchline", "reveal", "basket"] as const,
    designerStaysSilent: true as const,
    endCard: "Niet alles wat groeit, mag erop.",
  };
}

export function quoteIdFor(lines: GenerativeQuoteLine[]): string {
  const identity = lines.map((line) => ({
    id: line.id,
    action: line.action,
    spokenText: line.spokenText,
    hc: line.hc,
    requests: line.requests,
    billedSeconds: line.billedSeconds,
  }));
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex").slice(0, 16);
}

export function comedyCharacters() {
  return {
    cheff: CHEFF_CHARACTER_ID,
    rasta: RASTA_CHARACTER_ID,
    designer: DESIGNER_CHARACTER_ID,
  };
}

export function prepareGenerativeScenePlan(idea: string) {
  const brief = buildProductionBrief({ idea });
  if (!brief?.productionPlan) {
    return {
      code: "PLANNER_EMPTY" as const,
      estimatedSceneCount: 0,
      estimatedShotCount: 0,
      questions: [] as { id: string; label: string; reasonKey: string }[],
    };
  }
  return {
    code: "SCENE_PLAN_READY" as const,
    estimatedSceneCount: brief.storyPreview.estimatedSceneCount,
    estimatedShotCount: brief.storyPreview.estimatedShotCount,
    questions: brief.productionPlan.missingItems.map((item) => ({
      id: item.id,
      label: item.label,
      reasonKey: item.reasonKey,
    })),
  };
}
