/**
 * Customer proposal for the existing Studio 2.0 chat.
 * Plans with the existing route, forward rules and image-edit decision.
 * Does not call a provider, reserve HC, or change a catalog price.
 */

import { decideImageCommercial } from "@/lib/image-edit-commercial";
import { missingPayloadReferences, referenceAssignments } from "@/lib/studio-2-character-preservation";
/** Episode shape stays shared. The visual storyboard is a separate module. */
import { isSecondEpisodeRequest, prepareSecondEpisode, separateStemsRequired, type EpisodePreparation } from "@/lib/studio-2-episode-plan";


import { planCustomerTurn, type CustomerTurn } from "@/lib/studio-2-customer-ai";
import type { CustomerMemory } from "@/lib/studio-2-customer-memory";
import { fictionalCharacterRequest } from "@/lib/studio-2-intent-layers";
import { isLampEpisodeRequest, prepareLampEpisode } from "@/lib/studio-2-lamp-episode";
import {
  animationReadyImageLines,
  assessAnimationSource,
  inferForwardRequirements,
  lipsyncAwareMotionLines,
} from "@/lib/forward-production-plan";
import { quoteMotion1080p, quoteViduLipsync } from "@/lib/studio-2-customer-prices";
import { activeActionHc, quoteMotionProjectHc } from "@/lib/studio-production-price-catalog";
import { quoteLockedMusicCharge } from "@/lib/elevenlabs-audio-pricing";
import { interpretCustomerProductionRequest, routeStudioGeneration, type StudioGenerationMethod } from "@/lib/studio-motion-route";
import {
  readCustomerIntent,
  threadText,
  type CustomerIntent,
  type CustomerPart,
  type CustomerWorkflow,
} from "@/lib/studio-2-customer-intent";
import { selectProductionTechniques, type ProductionTechnique } from "@/lib/studio-2-production-knowledge";
import { providerClauses } from "@/lib/studio-2-production-inventory";
import { assembleCreativeSpecification } from "@/lib/studio-prompt-matrix/assemble";
import { emptyContinuityBundle } from "@/lib/studio-prompt-matrix/continuity-bundle";
import type { StudioCreativeExperienceId } from "@/lib/studio-prompt-matrix/experience-ids";
import { buildDirectorCameraPrompt } from "@/lib/studio-scene-director";
import { actingPromptFor, savedActingForCharacter } from "@/lib/studio-2-acting-profile";
import { chooseCustomerProduction, customerShots, directionChecks, performanceClause, prepareProvenViduSpeech, spokenLinesFrom, type CustomerProductionChoice, type DirectionCheck, type DirectionShot, type SpokenLine, type ViduSpeechDryRun } from "@/lib/studio-2-customer-direction";
import { affiliateFilmProposalCosts, affiliateFilmShots, isAffiliateFilmBrief } from "@/lib/studio-affiliate-film-budget";
import { musicWishFromMessages } from "@/lib/studio-music-intent";

/** Discussed character-edit proposal. Not a catalog price and not added to the bill. */
export const CHARACTER_EDIT_PROPOSAL_HC = 40;

export type ProposalReference = {
  kind: "character" | "image" | "video" | "audio" | "location" | "brand" | "prop" | "world" | "preset";
  id: string;
  name?: string;
  role?: "edit" | "reference" | "product" | "outfit" | "start" | "middle" | "end";
  segment?: number;
  variantId?: string;
};

export type ProposalCost = {
  id: string;
  action: string;
  status: "priced" | "unpriced" | "reuse" | "local";
  hc: number | null;
  proposalHc: number | null;
  executed: false;
};

/** Approval candidate, never an execution order. Rebuild and revalidate it on the server. */
export type CustomerBasicAction =
  | { kind: "image_to_video"; imageId: string; prompt: string; durationSeconds: number; resolution: "1080p"; aspect: "9:16" | "16:9" | null; hc: number }
  | { kind: "music_generation"; prompt: string; durationSeconds: number; instrumental: boolean; hc: number };

export type CustomerProposal = {
  productMusic?: boolean;
  requestText: string;
  workflow: CustomerWorkflow;
  deliverable: CustomerIntent["deliverable"];
  creativeFocus: CustomerIntent["creativeFocus"];
  exclusions: CustomerIntent["exclusions"];
  singleScene: boolean;
  continuity: string[];
  basicAction: CustomerBasicAction | null;
  parts: CustomerPart[];
  summary: string;
  scenes: string[];
  questions: string[];
  style: string[];
  seconds: number | null;
  aspect: "9:16" | "16:9" | null;
  language: "nl" | "en" | null;
  method: StudioGenerationMethod | "edit_only";
  costs: ProposalCost[];
  totalHc: number;
  totalKnown: boolean;
  lines: SpokenLine[];
  shots: DirectionShot[];
  production: { choice: CustomerProductionChoice; experimental: boolean; sentence: string };
  dryRun: ViduSpeechDryRun | null;
  checks: DirectionCheck[];
  imageEditBookedAsGeneration: false;
  techniques: string[];
  rejectedAvoided: string[];
  preparation: string;
  motionLines: string;
  existingInterpreter: string | null;
  direction: {
    shot: string;
    movement: string;
    energy: string;
    sentence: string;
    directorPrompt: string;
    experience: StudioCreativeExperienceId;
    modules: string[];
    providerCalled: false;
  };
  episode: EpisodePreparation | null;
  interpretation: CustomerTurn;
  referencePlan: { roles: Array<{ role: string; source: string }>; missing: string[]; paidCallAllowed: false } | null;
  confirmable: boolean;
  executable: false;
  providerCalls: 0;
  hcReserved: 0;
  hcConsumed: 0;
  referencesReceived: ProposalReference[];
};

function countKind(references: ProposalReference[], kind: ProposalReference["kind"]): number {
  return references.filter((reference) => reference.kind === kind).length;
}

function motionBlocks(intent: CustomerIntent): number {
  if (intent.workflow === "edit_video" && !intent.parts.includes("replace_scene")) return 0;
  if (intent.workflow === "combine_media" || intent.workflow === "language_version" || intent.deliverable !== "video") {
    return 0;
  }
  if (intent.parts.includes("replace_scene")) return 1;
  if (intent.seconds) return Math.ceil(intent.seconds / 5);
  if (intent.parts.includes("dialogue")) return 2;
  return 1;
}

function needsImageEdit(intent: CustomerIntent, references: ProposalReference[]): boolean {
  if (intent.deliverable === "music") return false;
  if (intent.workflow === "edit_video" && intent.keepExistingPicture) return false;
  if (intent.perfumeCommercial) return /\bdesigner\b/i.test(intent.requestText)
    || usesExistingPerfume(intent)
    || references.some(({ kind }) => kind === "character" || kind === "prop" || kind === "image");
  if (intent.workflow === "new_character" || intent.workflow === "new_image" || intent.parts.includes("image_then_speak")) return true;
  if (intent.parts.includes("dialogue") || intent.parts.includes("walk") || intent.parts.includes("reveal")) return true;
  if (intent.workflow === "new_video" && (countKind(references, "character") > 0 || intent.parts.includes("characters") || intent.parts.includes("product"))) {
    return true;
  }
  return false;
}

export function usesExistingPerfume(intent: CustomerIntent): boolean {
  return !/\b(?:bedenk|ontwerp|verzin|invent|design)\b[^.!?\n]{0,40}\b(?:parfum(?:flacon|fles)?|perfume|flacon|bottle)\b/i.test(intent.requestText);
}

function audioLayers(intent: CustomerIntent): string[] {
  const nl = intent.locale === "nl";
  const layers: string[] = [];
  if (intent.parts.includes("subtitles")) {
    layers.push(intent.language === "en" ? (nl ? "Engelse ondertiteling" : "English subtitles")
      : intent.language === "nl" ? (nl ? "Nederlandse ondertiteling" : "Dutch subtitles") : (nl ? "ondertiteling" : "subtitles"));
  }
  if (intent.parts.includes("voice_over")) layers.push(nl ? "een nieuwe voice-over" : "a new voice-over");
  if (intent.parts.includes("music")) layers.push(intent.musicStyle === "electronic"
    ? (nl ? "passende elektronische achtergrondmuziek" : "a fitting electronic soundtrack") : (nl ? "passende achtergrondmuziek" : "a fitting soundtrack"));
  return layers;
}

function summaryOf(intent: CustomerIntent): string {
  const nl = intent.locale === "nl";
  if (intent.deliverable === "music") return nl
    ? `Ik stel alleen een audiotrack van ${intent.seconds ?? 30} seconden voor, zonder video.`
    : `I propose only a ${intent.seconds ?? 30}-second audio track, without video.`;
  if (intent.singleScene) {
    const duration = intent.seconds ?? 5;
    return nl ? `Ik stel één doorlopend shot van ${duration} seconden voor${intent.imageToVideo ? " op basis van je afbeelding" : ""}.`
      : `I propose one continuous ${duration}-second shot${intent.imageToVideo ? " from your image" : ""}.`;
  }
  if (intent.workflow === "edit_video" && intent.keepExistingPicture && audioLayers(intent).length > 0) {
    return nl
      ? `Ik behoud de beeldmontage van de bestaande video. Op aparte tijdlijnlagen komen ${audioLayers(intent).join(", ")}.${intent.parts.includes("remove_music") ? " De muziek vervalt; de overige audio blijft staan voor zover die apart beschikbaar is." : ""}`
      : `I will keep the existing picture edit. Separate timeline layers add ${audioLayers(intent).join(", ")}.${intent.parts.includes("remove_music") ? " Music is removed if it is available as a separate layer; other audio stays." : ""}`;
  }
  if (intent.workflow === "edit_video" && intent.parts.includes("remove_music")) {
    return nl
      ? "Ik haal alleen de muziek weg als die op een aparte audiolaag staat. Beeld en overige audio blijven staan."
      : "I will remove only the music, if it is on a separate audio layer. Picture and other audio stay.";
  }
  if (intent.perfumeCommercial) {
    const designer = /\bdesigner\b/i.test(intent.requestText) ? (nl ? " met DESIGNER Realistisch" : " featuring DESIGNER Realistisch") : "";
    const hair = intent.preserveCurlyHair ? (nl ? " De bestaande krullen blijven ongewijzigd." : " The existing curls stay unchanged.") : "";
    const music = intent.parts.includes("remove_music") ? (nl ? " Zonder muziek." : " No music.")
      : intent.parts.includes("music") ? (nl ? ` Met ${audioLayers(intent).at(-1)}.` : ` With ${audioLayers(intent).at(-1)}.`) : "";
    const product = usesExistingPerfume(intent)
      ? (nl ? "De originele flacon en het echte etiket blijven herkenbaar." : "The original bottle and its actual label stay recognizable.")
      : (nl ? "Eén nieuw flaconontwerp blijft herkenbaar in alle shots." : "One new bottle design stays recognizable in every shot.");
    return nl
      ? `Ik stel een ${intent.parts.includes("luxury") ? "luxe " : ""}parfumcommercial van ${intent.seconds ?? 8} seconden voor in ${intent.aspect}${designer}. ${product}${hair}${music}`
      : `I propose a ${intent.parts.includes("luxury") ? "luxury " : ""}${intent.seconds ?? 8}-second perfume commercial in ${intent.aspect}${designer}. ${product}${hair}${music}`;
  }
  if (intent.workflow === "edit_video" && intent.parts.includes("subtitles") && intent.parts.includes("music_level")) {
    const site = intent.parts.includes("website") ? (nl ? " en zet je website aan het einde" : " and add your website at the end") : "";
    return nl
      ? `Ik verander de ondertiteling, zet de achtergrondmuziek iets zachter${site}. Beeld, stem en de overige scènes blijven. Er wordt geen nieuwe stem of beweging besteld.`
      : `I will change the subtitles, lower the background music${site}. Picture, voice and the other scenes stay. No new voice or motion is ordered.`;
  }
  if (intent.workflow === "edit_video" && intent.parts.includes("music_level")) {
    return nl ? "Ik zet de achtergrondmuziek van deze video zachter. De beelden blijven hetzelfde." : "I will lower the background music of this video. The pictures stay the same.";
  }
  if (intent.workflow === "edit_video" && intent.parts.includes("replace_scene")) {
    if (intent.sceneNumber) {
      return nl
        ? `Ik verander alleen scène ${intent.sceneNumber}. De rest van de video blijft staan.`
        : `I will change only scene ${intent.sceneNumber}. The rest of the video stays.`;
    }
    return nl ? "Ik vervang alleen de laatste scène. De rest van de video blijft staan." : "I will replace only the last scene. The rest of the video stays.";
  }
  if (intent.workflow === "language_version") {
    if (intent.language === "en" || /engels|english/i.test(intent.requestText)) {
      return nl ? "Ik maak een Engelse versie van dezelfde video. Het beeld wordt niet opnieuw gegenereerd." : "I will make an English version of the same video. The picture is not generated again.";
    }
    return nl ? "Ik maak een andere taalversie van dezelfde video. Het beeld wordt niet opnieuw gegenereerd." : "I will make another language version of the same video. The picture is not generated again.";
  }
  if (intent.workflow === "combine_media") {
    return nl ? "Ik maak van de bestaande video's één filmpje, met muziek, jouw stem en ondertiteling." : "I will cut the existing videos into one film, with music, your voice and subtitles.";
  }
  if (intent.workflow === "new_character" && /(tweede outfit|second outfit|dezelfde kleding|same clothes|same outfit)/.test(intent.requestText)) {
    return nl ? "Ik bewaar deze kleding bij het personage. Er wordt nog geen video gemaakt." : "I will save this outfit on the character. No video is made yet.";
  }
  if (intent.workflow === "new_character" && !/(foto|photo)/.test(intent.requestText)) {
    return nl ? "Ik bereid een personage voor. Kies een bestaand personage of stuur de foto's die ik moet gebruiken." : "I will prepare a character. Choose an existing one, or send the photos I should use.";
  }
  if (intent.workflow === "new_character") {
    return nl ? "Ik maak van de foto's één personage dat je later in video's kunt gebruiken." : "I will make one character from the photos, ready for later videos.";
  }
  if (intent.workflow === "new_image") {
    return nl ? "Ik maak een professionele foto van dit product. Er komt nog geen video." : "I will make a professional photo of this product. There is no video yet.";
  }
  const bits: string[] = [];
  bits.push(intent.parts.includes("funny") ? (nl ? "een grappige video" : "a funny video") : intent.parts.includes("luxury") ? (nl ? "een luxe reclamevideo" : "a luxury commercial") : intent.parts.includes("ad") ? (nl ? "een video voor je bedrijf" : "a video for your business") : nl ? "een video" : "a video");
  if (intent.seconds) bits.push(nl ? `van ${intent.seconds} seconden` : `of ${intent.seconds} seconds`);
  if (intent.parts.includes("vertical")) bits.push(nl ? "verticaal" : "vertical");
  if (intent.parts.includes("characters")) bits.push(nl ? "met jouw personages" : "with your characters");
  if (intent.parts.includes("voice")) bits.push(nl ? "en je eigen stem" : "and your own voice");
  if (intent.parts.includes("voice_over")) bits.push(nl ? "met een rustige Nederlandse voice-over" : "with a calm voice-over");
  if (intent.parts.includes("music")) bits.push(nl ? "met muziek" : "with music");
  if (intent.parts.includes("subtitles")) bits.push(nl ? "en Nederlandse ondertiteling" : "and subtitles");
  if (intent.parts.includes("logo")) bits.push(nl ? "met je logo op de tijdlijn" : "with your logo on the timeline");
  if (isLampEpisodeRequest(intent.requestText)) {
    return nl
      ? "Ik bereid Onder de lampen voor. DESIGNER is een nieuw fictief personage. Het kralenboompje blijft een productreferentie. Er wordt niets besteld."
      : "I will prepare Under the lights. DESIGNER is a new fictional character. The bead tree stays a product reference. Nothing is ordered.";
  }
  if (isSecondEpisodeRequest(intent) && /designer/i.test(intent.requestText)) {
    return nl
      ? "Ik bereid een tweede aflevering voor met dezelfde personages, stemmen, kleding en tuin. De situatie gaat over DESIGNER. Sergio blijft rustig en zelfverzekerd. Er wordt niets gegenereerd."
      : "I will prepare a second episode with the same characters, voices, clothes and garden. The situation is about DESIGNER. Sergio stays calm and self-assured. Nothing is generated.";
  }
  if (intent.parts.includes("episode_reuse")) return nl ? "Ik maak een nieuwe aflevering met dezelfde personages en dezelfde stemmen." : "I will make a new episode with the same characters and the same voices.";
  if (intent.parts.includes("image_then_speak")) return nl ? "Ik maak eerst een foto van je als kok en daarna een uitleg met jouw gezicht." : "I will first make a photo of you as a cook, then an explanation on your face.";
  if (intent.parts.includes("reveal")) return nl ? "Je begint van achteren te praten. Daarna wissel ik naar je gezicht." : "You start speaking from behind. Then I cut to your face.";
  if (intent.parts.includes("dialogue")) return nl ? "Ik laat de personages een gesprek voeren, met aparte close-ups." : "I will have the characters talk, in separate close-ups.";
  if (intent.parts.includes("walk")) return nl ? "Ik laat je met de personages lopen, na één gezamenlijke plaat." : "I will have you walk with the characters, after one shared plate.";
  return (nl ? "Ik maak " : "I will make ") + bits.join(", ").replace(", en", " en").replace(", and", " and") + ".";
}

function scenesFor(intent: CustomerIntent, shots: DirectionShot[]): string[] {
  const nl = intent.locale === "nl";
  if (intent.deliverable === "music") return [];
  if (intent.singleScene || shots.some(({ id }) => /^(?:sport|product)-/.test(id))) {
    let start = 0;
    return shots.map(({ title, seconds, gaze }) => {
      const end = Math.round((start + seconds) * 100) / 100;
      const scene = `${start}–${end}s · ${title}: ${gaze}`;
      start = end;
      return scene;
    });
  }
  if (intent.workflow === "edit_video" && intent.keepExistingPicture) {
    return [nl ? "Bestaande beeldmontage: volgorde, timing en uitsnede blijven gelijk." : "Existing picture edit: keep the cut order, timing and framing."];
  }
  if (intent.perfumeCommercial && shots.every((shot) => shot.id.startsWith("perfume-"))) {
    let start = 0;
    return shots.map((shot) => {
      const end = start + shot.seconds;
      const scene = `${start}–${end}s · ${shot.title}: ${shot.gaze}`;
      start = end;
      return scene;
    });
  }
  if (intent.parts.includes("dialogue")) {
    return nl
      ? ["Gezamenlijke stille scène.", "Pratende close-up van één gezicht.", "Reactie van de luisteraar.", "J-cut waar de stem iets eerder begint.", "Gezamenlijke afsluiting zonder twee monden."]
      : ["Shared silent scene.", "Speaking close-up of one face.", "Listener reaction.", "J-cut where the voice starts slightly earlier.", "Shared ending without two mouths."];
  }
  if (intent.parts.includes("reveal")) {
    return nl
      ? ["Eerst de rug, de stem begint daar.", "Daarna het gezicht, één mond.", "Geen lipsync op de achterkant van het hoofd."]
      : ["The back view first, with the voice already started.", "Then the face, one mouth.", "No lip-sync on the back of the head."];
  }
  if (intent.parts.includes("walk")) {
    return nl
      ? ["Eén plaat met iedereen op de locatie.", "Beweging pas met een ander eindbeeld. Geen inzoom op hetzelfde beeld."]
      : ["One plate with everyone in the location.", "Motion only with a different end frame. No push-in on the same frame."];
  }
  if (intent.parts.includes("image_then_speak")) {
    return nl
      ? ["Foto waarop het gezicht en de mond vrij blijven.", "Daarna een pratende close-up."]
      : ["A photo that keeps the face and mouth clear.", "Then a speaking close-up."];
  }
  if (intent.workflow === "new_image" || intent.workflow === "new_character") {
    return nl ? ["Eén beeld. Nog geen video."] : ["One picture. No video yet."];
  }
  if (intent.workflow === "combine_media") {
    return nl ? ["De bestaande video's op volgorde.", "Muziek, stem en ondertiteling op de tijdlijn."] : ["The existing videos in order.", "Music, voice and subtitles on the timeline."];
  }
  if (intent.workflow === "language_version") {
    return nl ? ["Hetzelfde beeld.", "Andere taalversie op de bestaande tijdlijn."] : ["The same picture.", "Another language version on the existing timeline."];
  }
  if (intent.parts.includes("replace_scene")) {
    if (intent.sceneNumber) {
      return nl
        ? [`Alle scènes behalve scène ${intent.sceneNumber} blijven.`, `Alleen scène ${intent.sceneNumber} wordt aangepast.`]
        : [`Every scene except scene ${intent.sceneNumber} stays.`, `Only scene ${intent.sceneNumber} is changed.`];
    }
    return nl ? ["Alle scènes behalve de laatste blijven.", "Alleen de laatste scène is nieuw."] : ["Every scene except the last stays.", "Only the last scene is new."];
  }
  if (intent.parts.includes("episode_reuse")) {
    return nl ? ["Personages en stemmen van de vorige video.", "Alleen de nieuwe scènes tellen mee."] : ["Characters and voices from the previous video.", "Only the new scenes are counted."];
  }
  if (intent.workflow === "edit_video") return nl ? ["De bestaande video blijft de bron."] : ["The existing video stays the source."];
  const open = nl ? "Opening." : "Opening.";
  const body = intent.parts.includes("product") ? (nl ? "Het product in beeld, tekst pas later." : "The product in frame, text added later.") : nl ? "De scène." : "The scene.";
  const end = intent.parts.includes("logo") ? (nl ? "Logo op de tijdlijn, niet in het gegenereerde beeld." : "Logo on the timeline, not inside the generated picture.") : nl ? "Afsluiting." : "Ending.";
  return [open, body, end];
}

function questionsFor(intent: CustomerIntent, references: ProposalReference[]): string[] {
  const nl = intent.locale === "nl";
  const questions: string[] = [];
  if (intent.deliverable === "music") return questions;
  if (intent.perfumeCommercial) {
    if (usesExistingPerfume(intent) && !references.some(({ kind }) => kind === "prop" || kind === "image")) {
      questions.push(nl ? "Voeg een foto van de originele parfumflacon toe als productreferentie." : "Add a photo of the original perfume bottle as a product reference.");
    }
    if (/\bdesigner\b/i.test(intent.requestText) && !references.some(({ kind, name }) => kind === "character" && /\bdesigner\b.*(?:realist|photoreal)/i.test(name ?? ""))) {
      questions.push(nl ? "Kies DESIGNER Realistisch uit je bibliotheek; een cartoonvariant vervangt haar niet." : "Choose DESIGNER Realistisch from your library; a cartoon version is not a substitute.");
    }
  }
  if (intent.workflow === "edit_video" && intent.keepExistingPicture) {
    if (!references.some(({ kind }) => kind === "video")) questions.push(nl ? "Welke bestaande video blijft de bron?" : "Which existing video is the source?");
    if (intent.parts.includes("voice_over")) questions.push(nl ? "Bevestig de tekst en stem voor de nieuwe voice-over." : "Confirm the script and voice for the new voice-over.");
    if (intent.parts.includes("remove_music") || intent.parts.includes("voice_over")) {
      questions.push(nl ? "Als de oude stem en muziek in één audiotrack zitten, zijn aparte bronbestanden nodig om ze los te wijzigen." : "If the old voice and music are baked into one audio track, separate sources are needed to change them independently.");
    }
    return questions;
  }
  if ((intent.parts.includes("characters") || intent.parts.includes("episode_reuse") || intent.parts.includes("dialogue") || intent.parts.includes("walk")) && countKind(references, "character") === 0) {
    questions.push(nl ? "Welke personages gebruik ik?" : "Which characters should I use?");
  }
  if ((intent.parts.includes("voice") || intent.parts.includes("voice_over") || intent.parts.includes("episode_reuse")) && countKind(references, "audio") === 0) {
    questions.push(nl ? "Welke stem gebruik ik?" : "Which voice should I use?");
  }
  if (intent.needsExistingMedia && !references.some((ref) => ref.kind === "video" && (!ref.role || ref.role === "edit")) && intent.workflow !== "new_video") {
    questions.push(nl ? "Welke video is de bron?" : "Which video is the source?");
  }
  if (intent.parts.includes("location") && countKind(references, "location") === 0 && intent.workflow === "new_video") {
    questions.push(nl ? "Welke locatie gebruik ik?" : "Which location should I use?");
  }
  if (!intent.perfumeCommercial && !intent.imageToVideo && (intent.workflow === "new_character" || intent.workflow === "new_image" || intent.parts.includes("image_then_speak") || intent.parts.includes("product") || /\b(foto|photo)\b/i.test(intent.requestText)) && countKind(references, "image") === 0 && countKind(references, "character") === 0 && !(intent.creativeFocus === "product" && countKind(references, "prop") > 0) && !fictionalCharacterRequest(intent.requestText) && !isLampEpisodeRequest(intent.requestText)) {
    questions.push(nl ? "Welke foto stuur ik mee?" : "Which photo should I use?");
  }
  if (isSecondEpisodeRequest(intent) && /designer/i.test(intent.requestText) && !isLampEpisodeRequest(intent.requestText)) {
    questions.push(nl ? "Welke grap moet erin? Een kledingregel maak ik niet tot een zin." : "Which joke should be in it? I will not turn a clothing rule into a line.");
  }
  if (intent.parts.includes("voice_clone")) {
    questions.push(nl ? "Bevestig dat dit je eigen stem is. Klonen kost het bestaande tarief en wordt pas na jouw bevestiging voorbereid. Er gaat nog niets naar de aanbieder." : "Confirm this is your own voice. Cloning uses the existing rate and is only prepared after you confirm. Nothing is sent yet.");
  }
  if (isAffiliateFilmBrief(intent.requestText) && countKind(references, "image") === 0 && countKind(references, "video") === 0) {
    questions.push(nl
      ? "Upload een schermopname of screenshot van de echte affiliatewebsite. Ik neem die daarna zelf op in de montage. Automatische websitecapture is niet nodig."
      : "Upload a recording or screenshot of the real affiliate website. I will place it in the montage. Automatic website capture is not required.");
  }
  return questions;
}

function experienceFor(intent: CustomerIntent): StudioCreativeExperienceId {
  if (intent.workflow === "language_version") return "TRANSLATE_EXPORT";
  if (intent.workflow === "combine_media" || intent.workflow === "edit_video") return "PUBLISH_EXPORT";
  if (intent.workflow === "new_character") return "CHARACTER_FUSION";
  if (intent.parts.includes("image_then_speak")) return "COOKING_SHOW";
  if (intent.workflow === "new_image" && intent.parts.includes("product")) return "FOOD_PROMO";
  if (intent.workflow === "new_image") return "SCENE_STILL";
  if (intent.parts.includes("vertical")) return "SOCIAL_CAMPAIGN";
  if (!intent.perfumeCommercial && intent.parts.includes("ad") && intent.parts.includes("product")) return "FOOD_PROMO";
  return "VIDEO_INTENT";
}

function continuityRules(intent: CustomerIntent, references: ProposalReference[]): string[] {
  if (intent.deliverable !== "video" || intent.keepExistingPicture) return [];
  return [
    ...(intent.imageToVideo || references.some(({ kind }) => kind === "character")
      ? ["Preserve subjects' identity, facial features, body proportions and wardrobe."] : []),
    ...(intent.imageToVideo || references.some(({ kind }) => kind === "location" || kind === "world") || intent.parts.includes("location")
      ? ["Preserve location geometry, spatial relationships and the established lighting."] : []),
    ...(intent.creativeFocus === "product" || references.some(({ kind }) => kind === "prop")
      ? ["Preserve the product's shape, dimensions, materials and existing packaging details."] : []),
    ...(intent.creativeFocus === "sport"
      ? ["Keep the same athlete, kit, equipment, venue and screen direction; carry the action through with natural body and object trajectories."] : []),
    ...(intent.singleScene ? ["One continuous take with no cuts, resets or change of subject."] : []),
    ...(intent.parts.includes("episode_reuse")
      ? ["Carry forward the established characters, styling and voice identities unless the brief changes them."] : []),
  ];
}

function creativeDirection(intent: CustomerIntent, references: ProposalReference[], continuity: string[]): CustomerProposal["direction"] {
  const nl = intent.locale === "nl";
  if (intent.deliverable === "music") {
    return { shot: "none", movement: "none", energy: "neutral", sentence: summaryOf(intent), directorPrompt: "", experience: "VIDEO_INTENT", modules: [], providerCalled: false };
  }
  if (intent.workflow === "edit_video" && intent.keepExistingPicture) {
    const sentence = nl ? "De bestaande camerabeelden, volgorde en timing blijven ongewijzigd." : "The existing shots, cut order and timing stay unchanged.";
    return { shot: "existing", movement: "existing", energy: "existing", sentence, directorPrompt: "", experience: "PUBLISH_EXPORT", modules: [], providerCalled: false };
  }
  const shot = intent.creativeFocus === "sport" ? "wide" : intent.parts.includes("dialogue") || intent.parts.includes("speak") || intent.parts.includes("reveal") || intent.parts.includes("image_then_speak")
    ? "close_up"
    : intent.parts.includes("walk")
      ? "wide"
      : intent.workflow === "new_image" || intent.parts.includes("product")
        ? "detail_shot"
        : "medium";
  const movement = intent.parts.includes("walk") || intent.creativeFocus === "sport" ? "tracking" : intent.perfumeCommercial ? "push_in" : "static";
  const energy = intent.parts.includes("calm") || intent.parts.includes("luxury") ? "calm" : intent.parts.includes("funny") || intent.creativeFocus === "sport" ? "dynamic" : "neutral";
  const shotLabel = shot === "close_up" ? (nl ? "een close-up" : "a close-up") : shot === "wide" ? (nl ? "een totaalbeeld" : "a wide shot") : shot === "detail_shot" ? (nl ? "een detailshot" : "a detail shot") : (nl ? "een medium shot" : "a medium shot");
  const moveLabel = movement === "tracking" ? (nl ? "een meelopende camera" : "a tracking camera") : movement === "push_in" ? (nl ? "een langzame beweging naar de flacon" : "a slow push-in toward the bottle") : (nl ? "een stilstaande camera" : "a static camera");
  const energyLabel = energy === "dynamic" ? (nl ? "een vlot tempo" : "a lively pace") : energy === "calm" ? (nl ? "een rustig tempo" : "a calm pace") : (nl ? "een neutraal tempo" : "a neutral pace");
  const bundle = emptyContinuityBundle({
    scene: {
      sceneId: null,
      title: null,
      description: intent.requestText.slice(0, 280),
      action: intent.workflow,
      emotion: energy,
      camera: shot,
      shotType: shot,
      cameraMovement: movement,
      sceneEnergy: energy,
      durationSeconds: intent.seconds,
    },
    camera: { shotType: shot, cameraMovement: movement, sceneEnergy: energy, camera: shot },
    style: { styleProfile: intent.parts.includes("cartoon") ? "cartoon" : intent.parts.includes("luxury") ? "luxury" : null, worldVisualStyle: null },
    continuityMeta: {
      continuityStrength: null,
      continuityCase: "none",
      identityRules: [...continuity, ...(references.some((reference) => reference.kind === "character") ? ["Keep each selected character separate."] : [])],
    },
  });
  const specification = assembleCreativeSpecification({
    experienceId: experienceFor(intent),
    continuity: bundle,
    detailLevel: "PROFESSIONAL",
    selections: {
      shotType: shot,
      cameraMovement: movement,
      energy,
      action: intent.workflow,
      emotion: energy,
      durationSeconds: intent.seconds,
      aspectRatio: intent.aspect,
      platform: intent.parts.includes("vertical") ? "instagram" : null,
    },
  });
  return {
    shot,
    movement,
    energy,
    sentence: nl ? `De regie kiest ${shotLabel}, ${moveLabel} en ${energyLabel}.` : `Direction chooses ${shotLabel}, ${moveLabel} and ${energyLabel}.`,
    directorPrompt: [buildDirectorCameraPrompt({ shotType: shot, cameraMovement: movement, sceneEnergy: energy }), ...continuity].filter(Boolean).join(" "),
    experience: specification.experience,
    modules: specification.modulesIncluded,
    providerCalled: false,
  };
}

function styleOf(intent: CustomerIntent): string[] {
  const style: string[] = [];
  if (intent.parts.includes("funny")) style.push(intent.locale === "nl" ? "Grappig" : "Funny");
  if (intent.parts.includes("luxury")) style.push(intent.locale === "nl" ? "Luxe" : "Luxury");
  if (intent.parts.includes("calm")) style.push(intent.locale === "nl" ? "Rustig" : "Calm");
  if (intent.parts.includes("professional")) style.push(intent.locale === "nl" ? "Professioneel" : "Professional");
  if (intent.parts.includes("cartoon")) style.push("Cartoon");
  if (intent.parts.includes("ad")) style.push(intent.locale === "nl" ? "Commercieel" : "Commercial");
  if (/fotorealist|realistisch|realistic|photoreal/i.test(intent.requestText)) style.push(intent.locale === "nl" ? "Fotorealistisch" : "Photoreal");
  if (/\banimatie\b|\banimation\b/.test(intent.requestText) && !intent.parts.includes("cartoon")) style.push(intent.locale === "nl" ? "Animatie" : "Animation");
  return style;
}

function basicCustomerPlan(intent: CustomerIntent, references: ProposalReference[], continuity: string[]): {
  action: CustomerBasicAction | null;
  cost: ProposalCost;
  questions: string[];
} | null {
  const nl = intent.locale === "nl";
  const cost = (action: string, hc: number | null): ProposalCost => ({
    id: action, action, status: hc == null ? "unpriced" : "priced", hc, proposalHc: null, executed: false,
  });
  if (intent.deliverable === "music") {
    const durationSeconds = intent.seconds ?? 30;
    const supported = Number.isInteger(durationSeconds) && durationSeconds >= 5 && durationSeconds <= 60;
    const quote = supported ? quoteLockedMusicCharge({ durationSeconds }) : null;
    const catalogHc = activeActionHc("music_generation");
    const sourceBased = references.some(({ kind, role }) => kind === "audio" || role === "edit") ||
      /\b(?:bestaande track|existing track|uit (?:de|mijn) bibliotheek|from (?:the|my) library|gebruik (?:dit|het) nummer|use (?:this|the) track)\b/i.test(intent.requestText);
    // The existing audio route checks the locked price as well as central billing.
    const hc = !sourceBased && !intent.exclusions.includes("music") && quote?.chargeHc != null && quote.chargeHc === catalogHc ? catalogHc : null;
    const blocked = sourceBased ? (nl ? "Dit voorstel kan alleen een nieuwe audiotrack genereren, geen brontrack gebruiken of bewerken." : "This proposal can only generate a new track; it cannot use or edit a source track.")
      : intent.exclusions.includes("music") ? (nl ? "Je vraagt om een muziektrack én sluit muziek uit. Welke bedoeling geldt?" : "You requested a music track but excluded music. Which instruction should apply?")
        : !supported ? (nl ? "Kies voor een muziektrack een lengte van 5–60 hele seconden." : "Choose a whole number of seconds between 5 and 60 for the track.")
          : (nl ? "Voor deze muziekduur is geen actieve HC-prijs." : "There is no active HC price for this music duration.");
    return {
      action: hc == null ? null : {
        kind: "music_generation", prompt: intent.requestText, durationSeconds,
        instrumental: intent.exclusions.includes("speech") || !/\b(?:met zang|with vocals|gezongen|vocals required|met songtekst|with lyrics)\b/i.test(intent.requestText),
        hc,
      },
      cost: cost("music_generation", hc),
      questions: hc != null ? [] : [blocked],
    };
  }
  if (!intent.singleScene || !intent.imageToVideo || intent.perfumeCommercial || intent.exclusions.includes("video")) return null;
  const image = references.length === 1 && references[0]?.kind === "image" &&
    (!references[0].role || references[0].role === "reference" || references[0].role === "start") &&
    (references[0].segment == null || references[0].segment === 1) ? references[0] : null;
  const durationSeconds = intent.seconds ?? 5;
  const supported = Number.isInteger(durationSeconds) && durationSeconds >= 1 && durationSeconds <= 16;
  const extraLayers = !intent.exclusions.includes("speech") && spokenLinesFrom(intent.requestText).length > 0 || intent.parts.some((part) =>
    ["characters", "voice", "speak", "voice_over", "dialogue", "music", "music_level", "subtitles", "onscreen_text", "logo", "website", "episode_reuse", "replace_scene", "outfit", "group_end", "entrance"].includes(part)) ||
    (!intent.exclusions.includes("sound_effects") && /\b(?:geluidseffecten?|sound effects?|sound design|sfx)\b/i.test(intent.requestText));
  // An additional visual/audio task cannot be fulfilled by the one-source motion executor.
  if (extraLayers) return null;
  const hc = supported ? quoteMotionProjectHc({ resolution: "1080p", durationSeconds }) : null;
  const exclusions = intent.exclusions.filter((item) => item !== "music" && item !== "speech" && item !== "sound_effects");
  return {
    action: !image || hc == null ? null : {
      kind: "image_to_video", imageId: image.id, durationSeconds, resolution: "1080p", aspect: intent.aspect, hc,
      prompt: [intent.requestText, ...continuity, ...(exclusions.length > 0 ? [`Do not add: ${exclusions.join(", ").replaceAll("_", " ")}.`] : [])].join("\n"),
    },
    cost: cost("motion_render_5s_1080p_turbo", hc),
    questions: [
      ...(!image ? [nl ? "Kies één bronafbeelding voor dit shot." : "Choose one source image for this shot."] : []),
      ...(!supported ? [nl ? "Kies een lengte van 1–16 hele seconden voor één image-to-video-shot." : "Choose a whole number between 1 and 16 seconds for one image-to-video shot."]
        : hc == null ? [nl ? "Voor dit shot is geen actieve 1080p-prijs." : "There is no active 1080p price for this shot."] : []),
    ],
  };
}

export function buildCustomerProposal(input: {
  messages: string[];
  references?: ProposalReference[];
  locale?: "nl" | "en";
  memory?: CustomerMemory;
  cast?: Array<{ name: string; kind: "woman" | "man" | "mascot" }>;
  musicSeconds?: number | null;
}): CustomerProposal {
  const references = input.references ?? [];
  const requestText = threadText(input.messages);
  const intent = readCustomerIntent(requestText, input.locale);
  const continuity = continuityRules(intent, references);
  const forward = inferForwardRequirements(requestText);
  if (intent.exclusions.includes("speech")) {
    Object.assign(forward, { speak: false, facialAnimationAfterMotion: false, speaker: null, intendedUse: "video" });
  }
  if (intent.exclusions.includes("onscreen_text")) forward.laterText = false;
  if (intent.exclusions.includes("subtitles")) forward.subtitles = false;
  const assessment = assessAnimationSource(forward);
  const route = routeStudioGeneration({
    requestText,
    characterCount: Math.max(countKind(references, "character"), intent.parts.includes("characters") || intent.parts.includes("dialogue") ? 2 : 0),
    hasLocation: intent.parts.includes("walk") || intent.parts.includes("dialogue") || countKind(references, "location") > 0,
    hasProduct: intent.parts.includes("product") || countKind(references, "prop") > 0,
    hasPreparedPlate: false,
    startFrame: countKind(references, "character") + countKind(references, "image") > 0 ? "selected-still" : null,
  });
  const imageDecision = decideImageCommercial({ hasSourceImage: needsImageEdit(intent, references) });
  const episode = isLampEpisodeRequest(intent.requestText)
    ? prepareLampEpisode(intent)
    : isSecondEpisodeRequest(intent)
      ? prepareSecondEpisode(intent, references.map((reference) => reference.name ?? ""))
      : null;
  const lines = intent.deliverable === "music" || intent.exclusions.includes("speech") ? []
    : episode && episode.script.length > 0 ? episode.script : spokenLinesFrom(intent.requestText);
  const affiliateFilm = isAffiliateFilmBrief(intent.requestText);
  const basic = affiliateFilm || episode ? null : basicCustomerPlan(intent, references, continuity);
  const shots = intent.deliverable === "music" ? [] : episode && episode.shots.length > 0 ? episode.shots : affiliateFilm ? affiliateFilmShots() : customerShots(intent, lines);
  const perfumeBoard = intent.perfumeCommercial && shots.length > 0 && shots.every((shot) => shot.id.startsWith("perfume-"));
  const expandedQuote = intent.workflow === "new_video" && (intent.seconds ?? 0) > 5;
  const plateCount = expandedQuote || perfumeBoard ? Math.max(1, shots.filter((shot) => !shot.reuse).length) : 1;
  const costs: ProposalCost[] = affiliateFilm ? affiliateFilmProposalCosts() : basic ? [basic.cost] : [];
  function catalogCost(id: string, action: string, units = 1) {
    const hc = activeActionHc(action);
    costs.push({ id, action, status: hc == null ? "unpriced" : "priced", hc: hc == null ? null : hc * units, proposalHc: null, executed: false });
  }
  if (!affiliateFilm && !basic && perfumeBoard && countKind(references, "character") > 0) {
    costs.push({ id: "characters", action: "character_reuse", status: "reuse", hc: 0, proposalHc: null, executed: false });
  }
  if (!affiliateFilm && intent.workflow === "edit_video" && intent.keepExistingPicture) {
    costs.push({ id: "picture", action: "motion_reuse", status: "reuse", hc: 0, proposalHc: null, executed: false });
  }
  if (!affiliateFilm && (intent.parts.includes("characters") || intent.parts.includes("episode_reuse") || intent.parts.includes("voice") || intent.parts.includes("episode_reuse"))) {
    if (!costs.some((cost) => cost.id === "characters") && (intent.parts.includes("characters") || intent.parts.includes("episode_reuse"))) {
      costs.push({ id: "characters", action: "character_reuse", status: "reuse", hc: 0, proposalHc: null, executed: false });
    }
  }
  if (!affiliateFilm && (intent.parts.includes("voice") || intent.parts.includes("episode_reuse"))) {
    costs.push({ id: "voice", action: "voice_reuse", status: "reuse", hc: 0, proposalHc: null, executed: false });
  }
  if (!affiliateFilm && intent.parts.includes("voice_over")) {
    catalogCost("voice-over", "voice_generation");
  }
  if (basic) {
    // Its complete quote consists of one catalog action.
  } else if (!affiliateFilm && perfumeBoard && !usesExistingPerfume(intent)) {
    const portraitPlates = /\bdesigner\b/i.test(intent.requestText) ? 1 : 0;
    if (portraitPlates > 0) catalogCost("presenter-plate", "image_edit", portraitPlates);
    if (plateCount > portraitPlates) catalogCost("scene-plates", "image_generation", plateCount - portraitPlates);
  } else if (!affiliateFilm && imageDecision.quotedAction === "image_edit") {
    const editHc = imageDecision.quotedHc;
    costs.push({
      id: "image-edit",
      action: "image_edit",
      status: editHc == null ? "unpriced" : "priced",
      hc: editHc == null ? null : editHc * plateCount,
      proposalHc: editHc == null && intent.workflow === "new_character" ? CHARACTER_EDIT_PROPOSAL_HC : null,
      executed: false,
    });
  } else if (!affiliateFilm && intent.workflow === "new_image") {
    costs.push({
      id: "image",
      action: "image_generation",
      status: "priced",
      hc: activeActionHc("image_generation"),
      proposalHc: null,
      executed: false,
    });
  } else if (!affiliateFilm && perfumeBoard) {
    catalogCost("scene-plates", "image_generation", plateCount);
  } else if (!affiliateFilm && expandedQuote) {
    const sceneHc = activeActionHc("scene_generation") ?? activeActionHc("image_generation");
    costs.push({
      id: "scene-plates",
      action: "scene_generation",
      status: sceneHc == null ? "unpriced" : "priced",
      hc: sceneHc == null ? null : sceneHc * plateCount,
      proposalHc: null,
      executed: false,
    });
  }
  const assignments = referenceAssignments(intent.requestText);
  const referencePlan = assignments.length === 0
    ? null
    : {
        roles: assignments,
        missing: missingPayloadReferences({ required: assignments.map((item) => item.role), attached: [] }),
        paidCallAllowed: false as const,
      };
  const stemNote = separateStemsRequired({
    hasSpeech: intent.parts.includes("speak") || intent.parts.includes("dialogue") || intent.parts.includes("voice") || Boolean(episode),
    hasMusic: intent.parts.includes("music") || intent.parts.includes("music_level") || Boolean(episode),
  });
  const production = chooseCustomerProduction(intent);
  const speaksOnCamera = intent.parts.includes("speak") || intent.parts.includes("dialogue") || intent.parts.includes("reveal") || intent.parts.includes("image_then_speak") || (intent.parts.includes("voice") && intent.parts.includes("characters"));
  const motionBlockCount = perfumeBoard || shots.some(({ id }) => /^(?:sport|product)-/.test(id))
    ? shots.reduce((blocks, shot) => blocks + Math.ceil(shot.seconds / 5), 0)
    : motionBlocks(intent);
  const needsProvenMotion = motionBlockCount > 0;
  if (!affiliateFilm && !basic && needsProvenMotion) {
    const motionHc = activeActionHc("motion_render_5s_1080p_turbo");
    costs.push({
      id: "proven-motion",
      action: "vidu_q3_turbo_1080p_5s",
      status: motionHc == null ? "unpriced" : "priced",
      hc: motionHc == null ? null : motionHc * (expandedQuote || perfumeBoard ? motionBlockCount : 1),
      proposalHc: perfumeBoard ? null : (motionHc ?? quoteMotion1080p(5).technicalHc) * (expandedQuote ? motionBlockCount : 1),
      executed: false,
    });
  }
  const speakingFaces = Math.max(speaksOnCamera && needsProvenMotion ? 1 : 0, shots.filter((shot) => shot.lipsync === "one-face").length);
  if (!affiliateFilm && expandedQuote && speakingFaces > 0 && countKind(references, "audio") === 0 && !intent.parts.includes("voice_over")) {
    const voiceHc = activeActionHc("voice_generation");
    costs.push({
      id: "dialogue-voices",
      action: "voice_generation",
      status: voiceHc == null ? "unpriced" : "priced",
      hc: voiceHc == null ? null : voiceHc * speakingFaces,
      proposalHc: null,
      executed: false,
    });
  }
  for (let index = 0; !affiliateFilm && index < speakingFaces; index += 1) {
    const lipsyncHc = activeActionHc("lipsync_5s");
    costs.push({
      id: `lipsync-${index + 1}`,
      action: "vidu_lipsync_one_face",
      status: lipsyncHc == null ? "unpriced" : "priced",
      hc: lipsyncHc,
      proposalHc: lipsyncHc ?? quoteViduLipsync(5).technicalHc,
      executed: false,
    });
  }
  if (!affiliateFilm && !basic && (expandedQuote || perfumeBoard || (intent.workflow === "edit_video" && intent.keepExistingPicture)) && intent.parts.includes("music") && !intent.parts.includes("music_level")) {
    const wish = musicWishFromMessages(input.messages);
    if (wish !== "GENERATE_NEW_MUSIC" && (input.musicSeconds != null || wish === "SELECT_LIBRARY_MUSIC" || wish === "UPLOAD_OWN_MUSIC" || wish === "SELECT_TIKTOK_MUSIC")) {
      costs.push({ id: "music", action: "music_reuse", status: "reuse", hc: 0, proposalHc: null, executed: false });
    } else {
      catalogCost("music", "music_generation");
    }
  }
  if (!affiliateFilm && perfumeBoard) catalogCost("quality-review", "premium_vision_analysis", shots.length);
  if (!affiliateFilm && !basic && expandedQuote && !intent.exclusions.includes("sound_effects") && /(geluidseffect|sound effects?|sound design|sounddesign|\bsfx\b)/i.test(intent.requestText)) {
    const sfxHc = activeActionHc("sfx_generation");
    costs.push({
      id: "sfx",
      action: "sfx_generation",
      status: sfxHc == null ? "unpriced" : "priced",
      hc: sfxHc,
      proposalHc: null,
      executed: false,
    });
  }
  if (!affiliateFilm && intent.parts.includes("voice_clone")) {
    costs.push({
      id: "clone",
      action: "voice_clone",
      status: "priced",
      hc: activeActionHc("voice_clone"),
      proposalHc: null,
      executed: false,
    });
  }
  if (!affiliateFilm && !basic && (intent.parts.includes("music") || intent.parts.includes("music_level") || intent.parts.includes("subtitles") || intent.parts.includes("website") || intent.parts.includes("logo") || intent.workflow === "combine_media" || intent.workflow === "language_version" || intent.workflow === "edit_video")) {
    costs.push({ id: "timeline", action: "local_edit", status: "local", hc: 0, proposalHc: null, executed: false });
  }
  const totalKnown = !costs.some((line) => line.status === "unpriced");
  const totalHc = costs.reduce((sum, line) => sum + (line.status === "priced" ? line.hc ?? 0 : 0), 0);
  const dryRun = speaksOnCamera && needsProvenMotion
    ? prepareProvenViduSpeech({
        imageRef: references.find((reference) => reference.kind === "character" || reference.kind === "image")?.id ?? "selected-still",
        locationRef: references.find((reference) => reference.kind === "location")?.id ?? null,
        audioRef: references.find((reference) => reference.kind === "audio")?.id ?? null,
        prompt: [intent.requestText.slice(0, 280), performanceClause(intent.requestText), actingPromptFor(intent.requestText), references.some((reference) => reference.name?.toLocaleLowerCase("nl") === "sergio") ? savedActingForCharacter({ name: "Sergio" }) : ""].filter(Boolean).join(" "),
        presenterKind: intent.parts.includes("cartoon") || /animatie|animation|cartoon/i.test(intent.requestText) ? "stylized-animation" : "photoreal-human",
        sceneIntent: /grap|punch|droog|nee broer/i.test(intent.requestText) ? "dry-reaction" : /verbaas|serieus\?!/i.test(intent.requestText) ? "surprised-reaction" : /studio|verkoop|presenteer|ondernem/i.test(intent.requestText) ? "business-presentation" : "informal-social",
        spokenText: intent.requestText,
      })
    : null;
  const techniques = selectProductionTechniques(intent);
  if (dryRun) {
    dryRun.motion.prompt = [dryRun.motion.prompt, providerClauses(techniques.map((technique) => technique.id))].filter(Boolean).join(" ");
  }
  const latest = input.messages.at(-1) ?? intent.requestText;
  const existing = interpretCustomerProductionRequest(requestText);
  const videoWorkflow = intent.workflow === "new_video" || intent.parts.includes("replace_scene");
  const method: CustomerProposal["method"] = !videoWorkflow ? "edit_only"
    : basic && intent.imageToVideo ? (references.length === 1 && references[0]?.kind === "image" ? "img2video" : "blocked")
      : route.method;
  const scopedBrief = Boolean(basic) || intent.singleScene || perfumeBoard || (intent.workflow === "edit_video" && intent.keepExistingPicture);
  const questions = basic?.questions ?? questionsFor(intent, references);
  const summary = summaryOf(intent);
  const interpretation: CustomerTurn = scopedBrief
    ? { source: "deterministic", model: null, patches: [], rejected: [], questions, scenarios: [], executable: false, providerCalls: 0, hcReserved: 0, summary }
    : planCustomerTurn({ message: latest, earlier: input.messages.slice(0, -1), memory: input.memory, cast: input.cast });
  return {
    requestText: intent.requestText,
    workflow: intent.workflow,
    deliverable: intent.deliverable,
    creativeFocus: intent.creativeFocus,
    exclusions: intent.exclusions,
    singleScene: intent.singleScene,
    continuity,
    basicAction: basic?.action ?? null,
    parts: intent.parts,
    summary: !scopedBrief && /Hergebruik|standaardoutfit|deze aflevering|samenbeeld/.test(interpretation.summary) ? `${summary} ${interpretation.summary}` : summary,
    scenes: scenesFor(intent, shots),
    questions: [...questions, ...(scopedBrief ? [] : interpretation.questions.filter((question) => {
      if (questions.includes(question)) return false;
      if (countKind(references, "character") > 0 && /Van welke video moet dit een vervolg zijn|Which video should this continue/.test(question)) return false;
      return true;
    }))],
    style: styleOf(intent),
    direction: creativeDirection(intent, references, continuity),
    seconds: perfumeBoard ? intent.seconds ?? 8 : intent.deliverable === "music" ? intent.seconds ?? 30
      : intent.singleScene ? intent.seconds ?? 5 : intent.seconds ?? (intent.parts.includes("remove_music") ? null : input.musicSeconds ?? null),
    aspect: intent.aspect,
    language: intent.language,
    method,
    costs,
    totalHc,
    totalKnown,
    lines,
    shots,
    production,
    dryRun,
    checks: directionChecks(intent.requestText, shots),
    imageEditBookedAsGeneration: false,
    techniques: techniques.map((technique: ProductionTechnique) => technique.id),
    rejectedAvoided: ["sync3-still-stylized", "sonic-instead-of-motion", "multi-face-lipsync"],
    episode,
    interpretation,
    referencePlan,
    preparation: scopedBrief ? "" : [animationReadyImageLines(forward), assessment.motionAllowed ? "" : "De bron is nog niet klaar voor beweging.", stemNote ?? "", referencePlan ? "Elke genoemde referentie blijft in de aanvraag. Ontbreekt er één, dan gaat er niets naar de aanbieder." : ""].filter(Boolean).join(" "),
    motionLines: scopedBrief ? "" : lipsyncAwareMotionLines(forward),
    existingInterpreter: scopedBrief ? null : existing?.summary ?? null,
    confirmable: basic || intent.singleScene ? Boolean(basic?.action) : true,
    executable: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    referencesReceived: references,
  };
}
