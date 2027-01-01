/**
 * Structural reading of a Studio 2.0 request.
 * A creation verb plus the thing being made decides the workflow.
 * Voice, music and subtitles inside that request stay parts of it.
 */

import { readActingRemark } from "@/lib/studio-2-acting-profile";
import { foldCustomerSpelling } from "@/lib/studio-2-intent-layers";
import { requestsElectronicMusic, requestsMusicRemoval } from "@/lib/studio-music-request";

export const STUDIO_CUSTOMER_THREAD_KEY = "hc-studio-customer-thread";

export type CustomerThreadEntry = { id: string; text: string };

/** One conversation per project. A shared key was mixing separate productions. */
export function customerThreadStorageKey(projectId: string | null | undefined, sessionId?: string | null): string {
  const id = projectId && /^[a-zA-Z0-9_-]{3,80}$/.test(projectId) ? projectId : null;
  if (id) return `${STUDIO_CUSTOMER_THREAD_KEY}:${id}`;
  const session = sessionId?.trim()
    || (typeof window === "undefined" ? "server" : window.sessionStorage.getItem("hc-studio-production-session") || "pending");
  return `${STUDIO_CUSTOMER_THREAD_KEY}:session:${session}`;
}

export function parseCustomerThread(raw: string | null): CustomerThreadEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item, index) => {
      if (typeof item === "string" && item.trim()) return [{ id: `legacy-${index}`, text: item.trim() }];
      if (!item || typeof item !== "object") return [];
      const text = typeof (item as { text?: unknown }).text === "string" ? (item as { text: string }).text.trim() : "";
      if (!text) return [];
      const id = typeof (item as { id?: unknown }).id === "string" && (item as { id: string }).id.trim()
        ? (item as { id: string }).id
        : `legacy-${index}`;
      return [{ id, text }];
    });
  } catch {
    return [];
  }
}

/** The same submit id is ignored. A later message with the same words and a new id stays. */
export function appendCustomerThread(current: CustomerThreadEntry[], entry: CustomerThreadEntry): CustomerThreadEntry[] {
  if (!entry.text.trim() || current.some((item) => item.id === entry.id)) return current;
  return [...current, { id: entry.id, text: entry.text.trim() }].slice(-24);
}

export function isKeepInstruction(text: string): boolean {
  return /laat de rest|zoals het was|rest gewoon/.test(text.toLocaleLowerCase("nl"));
}

function domainsOf(text: string): string[] {
  const folded = text.toLocaleLowerCase("nl");
  const domains: string[] = [];
  if (requestedDuration(folded) != null && !SONG_WORD.test(folded)) domains.push("duration");
  for (const excluded of excludedElements([folded])) {
    if (excluded !== "music") domains.push(`exclude:${excluded}`);
  }
  if (/€\s?\d/.test(folded)) domains.push("price");
  if (/(muziek|music|soundtrack)/.test(folded)) domains.push("music");
  if (/(ondertitel|subtitle|voice[- ]?over|gesproken|vanavond|morgen)/.test(folded)) domains.push("speech");
  if (/(polo|blouse|schoen|baret|haar|kapsel|outfit|kleding|armen|uitstraling|charman)/.test(folded)) domains.push("look");
  if (/(atelier|tuin|locatie|water geven|hakken)/.test(folded)) domains.push("direction");
  if (domains.length === 0) domains.push("other");
  return domains;
}

function isNewProductionBrief(text: string): boolean {
  const request = normalizeCustomerText(text);
  if (replacesScene(request) || languageVersion(request) || combinesMedia(request)) return false;
  if (editsExistingPicture(request)) return /\b(?:video|film|filmpje)\b/.test(request) && !requestsMusicRemoval(request);
  return ((createsVideo(request) && !createsStandaloneMusic(request)) || imageMotionRequest(request)) &&
    !/^(?:maak (?:deze|de) video|make (?:this|the) video)\b/.test(request);
}

/**
 * History is stored unchanged.
 * The open proposal keeps the latest instruction in each area.
 * A later follow-up does not erase the original film request.
 * A keep-instruction does not become a line. A repeated sentence with a new id stays in history.
 */
export function currentProposalMessages(messages: string[]): string[] {
  const latest = new Map<string, string>();
  const briefs: Array<{ index: number; text: string }> = [];
  let brief: { index: number; text: string } | null = null;
  for (const [index, text] of messages.entries()) {
    if (!text.trim() || (isKeepInstruction(text) && excludedElements([normalizeCustomerText(text)]).length === 0)) continue;
    if (isNewProductionBrief(text)) {
      brief = { index, text };
      continue;
    }
    const domains = domainsOf(text);
    if (domains.length === 1 && domains[0] === "other") {
      briefs.push({ index, text });
      continue;
    }
    for (const domain of domains) latest.set(domain, text);
  }
  const active = new Set([...briefs.map(({ index }) => index), ...[...latest.values()].map((text) => messages.lastIndexOf(text))]);
  if (brief) active.add(brief.index);
  return [...new Set(messages.filter((_, index) => active.has(index)))];
}

export type CustomerWorkflow =
  | "new_video"
  | "edit_video"
  | "combine_media"
  | "new_image"
  | "new_character"
  | "new_music"
  | "language_version";

export type CustomerDeliverable = "video" | "image" | "character" | "music";
export type CustomerCreativeFocus = "general" | "sport" | "product";
export type CustomerExclusion = "speech" | "music" | "sound_effects" | "subtitles" | "onscreen_text" | "branding" | "characters" | "cuts" | "video";

export type CustomerPart =
  | "characters"
  | "voice"
  | "voice_over"
  | "speak"
  | "music"
  | "remove_music"
  | "music_level"
  | "subtitles"
  | "onscreen_text"
  | "website"
  | "logo"
  | "dialogue"
  | "dance"
  | "walk"
  | "product"
  | "ad"
  | "episode_reuse"
  | "replace_scene"
  | "reveal"
  | "vertical"
  | "funny"
  | "luxury"
  | "calm"
  | "professional"
  | "cartoon"
  | "image_then_speak"
  | "wink"
  | "voice_clone"
  | "group_end"
  | "shorter_intro"
  | "stay_together"
  | "entrance"
  | "acting"
  | "outfit"
  | "location";

export type EditorFocus = "text" | "subtitle" | "trim" | "logo" | "music";

export type CustomerIntent = {
  workflow: CustomerWorkflow;
  deliverable: CustomerDeliverable;
  creativeFocus: CustomerCreativeFocus;
  exclusions: CustomerExclusion[];
  imageToVideo: boolean;
  singleScene: boolean;
  parts: CustomerPart[];
  requestText: string;
  locale: "nl" | "en";
  seconds: number | null;
  aspect: "9:16" | "16:9" | null;
  language: "nl" | "en" | null;
  editorFocus: EditorFocus | null;
  needsExistingMedia: boolean;
  sceneNumber: number | null;
  musicStyle: "electronic" | null;
  keepExistingPicture: boolean;
  perfumeCommercial: boolean;
  preserveCurlyHair: boolean;
};

export type ChatDestination =
  | { to: "proposal" }
  | { to: "editor"; focus: EditorFocus }
  | { to: "ask_media" };

const NUMBER_WORDS: Record<string, number> = {
  een: 1,
  one: 1,
  twee: 2,
  two: 2,
  drie: 3,
  three: 3,
  vier: 4,
  four: 4,
  vijf: 5,
  five: 5,
  zes: 6,
  six: 6,
  zeven: 7,
  seven: 7,
  acht: 8,
  eight: 8,
  negen: 9,
  nine: 9,
  tien: 10,
  ten: 10,
  twaalf: 12,
  twelve: 12,
  vijftien: 15,
  fifteen: 15,
  twintig: 20,
  twenty: 20,
  dertig: 30,
  thirty: 30,
  zestig: 60,
  sixty: 60,
};

export function normalizeCustomerText(value: string): string {
  return value.toLocaleLowerCase("nl").replace(/[’‘]/g, "'").replace(/\béén\b/g, "een").replace(/\s+/g, " ").trim();
}

function has(text: string, pattern: RegExp): boolean {
  return pattern.test(text);
}

function mentionedCount(text: string): number | null {
  const digit = text.match(/\b(\d{1,2})\b/);
  if (digit) return Number(digit[1]);
  for (const [word, count] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(text)) return count;
  }
  return null;
}

function photoWord(text: string): boolean {
  return has(text, /\b(foto|foto's|fotos|photo|photos)\b/);
}

const SONG_WORD = /\b(?:muziek|achtergrondmuziek|music|soundtrack|lied(?:je)?|track|song|instrumental|instrumentaal|beat|muziekstuk|deuntje|jingle)\b/;
const IMAGE_WORD = /\b(?:foto|afbeelding|plaatje|still|photo|picture|image|portrait|portret|startbeeld|start frame)\b/;
const EXCLUSION_TERMS: Record<CustomerExclusion, string> = {
  speech: "voice[- ]?overs?|vocals?|voice|voices|narration|spraak|stem(?:men)?|vertelstem|dialogue|dialo(?:og|gen)|gesproken tekst|speech|praten|spreken|talking|speaking|zang|zingen|lyrics|songtekst",
  music: "achtergrond[- ]?muziek|background music|muziek|music|soundtrack",
  sound_effects: "geluidseffecten?|sound effects?|sfx|omgevingsgeluid|ambient sound",
  subtitles: "ondertitels?|ondertiteling|subtitles?|captions?",
  onscreen_text: "tekst(?: in beeld)?|on[- ]?screen text|text(?: overlays?| on screen)?|eindkaart|title cards?",
  branding: "logo(?:'s|s)?|branding|brand marks?|merknamen?|website(?:adres)?|webadres",
  characters: "personages?|mensen|personen|characters?|people",
  cuts: "cuts?|scene changes?|sc[eè]newissels?|shot changes?|montagecuts",
  video: "video['’]?s?|film(?:pje)?|beeld(?:en)?|visuals?",
};
const EXCLUSION_LIST = new RegExp(
  `\\b(?:geen|zonder|without|no|omit|skip|remove|vermijd|verwijder|laat weg|do not (?:add|use|include)|don't (?:add|use|include)|niet toevoegen)\\s+(?:(?:the|de|any|alle|all)\\s+)?((?:${Object.values(EXCLUSION_TERMS).join("|")}|audio|geluid)(?:\\b|$)(?:(?:\\s*[,/]\\s*(?:(?:en|of|and|or|nor)\\s+)?|\\s+(?:en|of|and|or|nor)\\s+)(?:(?:the|de|any|alle|all)\\s+)?(?:${Object.values(EXCLUSION_TERMS).join("|")}|audio|geluid)(?:\\b|$))*)`,
  "g",
);
const EXCLUSION_WORDS = Object.entries(EXCLUSION_TERMS).map(([key, terms]) =>
  [key as CustomerExclusion, new RegExp(`^(?:${terms})$`)] as const);

function excludedElements(turns: string[]): CustomerExclusion[] {
  const excluded = new Set<CustomerExclusion>();
  for (const turn of turns) {
    const text = turn.replace(/["“][^"”]*["”]/g, "");
    const positive = text.replace(EXCLUSION_LIST, " ");
    for (const [kind, terms] of Object.entries(EXCLUSION_TERMS)) {
      if (new RegExp(`\\b(?:voeg|add|include|with|met|gebruik|use)\\s+(?:(?:een|de|a|the|toch|wel|now|again|passende|nieuwe|new)\\s+){0,4}(?:${terms})\\b`).test(positive)) {
        excluded.delete(kind as CustomerExclusion);
      }
    }
    for (const match of text.matchAll(EXCLUSION_LIST)) {
      for (const item of match[1]!.split(/\s*[,/]\s*(?:(?:en|of|and|or|nor)\s+)?|\s+(?:en|of|and|or|nor)\s+/)) {
        const label = item.replace(/^(?:the|de|any|alle|all)\s+/, "");
        if (label === "audio" || label === "geluid") {
          excluded.add("speech"); excluded.add("music"); excluded.add("sound_effects");
        }
        for (const [kind, pattern] of EXCLUSION_WORDS) if (pattern.test(label)) excluded.add(kind);
      }
    }
    if (requestsMusicRemoval(text)) excluded.add("music");
    if (/\b(?:silent (?:video|clip|film)|stille (?:video|clip|film)|muted (?:video|clip)|volledig stil|completely silent)\b/.test(text)) {
      excluded.add("speech"); excluded.add("music"); excluded.add("sound_effects");
    }
  }
  return [...excluded];
}

const DURATION = new RegExp(
  `\\b(\\d{1,4}(?:[.,]\\d+)?|${Object.keys(NUMBER_WORDS).join("|")})\\s*[-–]?\\s*(seconden?|seconds?|secs?|s|minuten?|minutes?|mins?|m)\\b`, "g",
);
function requestedDuration(text: string, deliverable?: CustomerDeliverable): number | null {
  const matches = [...text.matchAll(DURATION)];
  for (const match of matches.reverse()) {
    const prefix = text.slice(0, match.index).split(/[;.!?]|\b(?:met|with|voeg|add)\b/).at(-1) ?? "";
    const suffix = text.slice(match.index + match[0].length);
    if (deliverable === "video" && (SONG_WORD.test(prefix) || /^\s*(?:(?:aan|of|instrumentale?|instrumental|achtergrond)\s+)?(?:muziek|music|soundtrack|track)\b/.test(suffix))) continue;
    const amount = NUMBER_WORDS[match[1]!] ?? Number(match[1]!.replace(",", "."));
    if (Number.isFinite(amount)) return amount * (match[2]!.startsWith("m") ? 60 : 1);
  }
  return null;
}

function imageMotionRequest(text: string): boolean {
  if (/\b(?:image[- ]to[- ]video|photo[- ]to[- ]video|foto[- ]naar[- ]video)\b/.test(text)) return true;
  if (!IMAGE_WORD.test(text)) return false;
  return /\b(?:animeer|animate|beweeg|bring)\b|\b(?:tot leven|to life|in beweging|make it move|laten bewegen|laat .{0,35} bewegen)\b/.test(text) ||
    /\b(?:video|filmpje|clip|animation|animatie)\b.{0,30}\b(?:van|vanuit|uit|from|out of|using)\b/.test(text) ||
    /\b(?:maak|make|turn|convert|transform)\b.{0,55}\b(?:naar|tot|into|to)\s+(?:een |a )?(?:video|filmpje|clip|animation|animatie)\b/.test(text);
}

function createsStandaloneMusic(text: string): boolean {
  if (!SONG_WORD.test(text)) return false;
  if (/\b(?:en|and|ook|also|daarna|then)\s+(?:(?:maak|create|make|generate|genereer)\s+)?(?:(?:een|a|the|de|new|nieuwe)\s+){0,2}(?:video|film|filmpje|visuals?|afbeelding|image)\b/.test(text.replace(EXCLUSION_LIST, " "))) return false;
  const match = text.match(/\b(?:maak|genereer|componeer|schrijf|make|create|generate|compose|write|wil|want)\b\s+([^.!?;]{0,130})/);
  if (!match) return /^\s*(?:alleen|uitsluitend|only|just)\s+(?:instrumentale? |instrumental )?(?:muziek|music|een track|a track|audio)\b/.test(text);
  const head = match[1]!.split(/\b(?:voor|for|bij|onder|under|zonder|without|met beeld|with visuals?)\b/)[0]!;
  const song = head.search(SONG_WORD);
  const visual = head.search(/\b(?:muziekvideo|music video|video|reclamevideo|promo(?:tievideo)?|filmpje|film|commercial|scene|scène|clip|foto|afbeelding|image|photo|characters?|personages?)\b/);
  return song >= 0 && (visual < 0 || song < visual) && !/\b(?:music video|music clip|muziekclip)\b/.test(head);
}

function creativeFocusOf(text: string): CustomerCreativeFocus {
  const product = /\b(?:product(?:en|foto|video|commercial)?|parfum(?:reclame|commercial|video)?|perfume|flacon|gerecht|dish|packshot|bottle label)\b/.test(text);
  const sport = /\b(?:voetbal\w*|football|soccer|basketbal\w*|tennis\w*|hockey\w*|rugby|padel|sport(?:actie|video|clip|er|ers)?|athletes?|penalty(?:kick)?|vrije trap|free kick|scores? (?:a )?goal|scoor\w* (?:een )?(?:doelpunt|goal)|(?:schiet|trapt|kick)\w* (?:de |the )?(?:bal|ball)|(?:dribbel|dribbl)\w*|sprinter|sprint|skateboard\w*|snowboard\w*)\b/.test(text);
  const explicitProduct = /\b(?:product(?:foto|video|commercial)|packshot|parfumcommercial|toon (?:het |dit )?product|show(?:case)? (?:the |this )?product|focus op het product|focus on the product)\b/.test(text);
  return sport && !explicitProduct ? "sport" : product ? "product" : "general";
}

function filmWord(text: string): boolean {
  return has(text, /(promotievideo|reclamevideo|instagramvideo|bedrijfsfilm|bedrijfsvideo|productvideo|muziekclip|muziekvideo|music video|promotiefilm|productcommercial|fotorealistische video|realistische video|video vanuit|\bfilmpje\b|een video|a video|een film|a film|\bfilm\b|affiliatefilm|commercial|nieuwe aflevering|new episode)/);
}

function createsVideo(text: string): boolean {
  if (has(text, /(achtergrondmuziek|background music|muziek|music)/) && has(text, /(zachter|softer|harder|louder|quieter|volume)/) && has(text, /(deze|this|bestaande|existing)/)) return false;
  if (has(text, /(personage|character)/) && photoWord(text) && !filmWord(text)) {
    return false;
  }
  const made =
    /(promotievideo|reclamevideo|instagramvideo|bedrijfsfilm|bedrijfsvideo|productvideo|muziekclip|muziekvideo|music video|promotiefilm|productcommercial|fotorealistische video|realistische video|video vanuit een foto|\bfilmpje\b|\been video\b|\ba video\b|\bnieuwe video\b|\bfilm\b|affiliatefilm|commercial|\breclame\b|\bpromo\b|\bpromotion\b|\bpromotie\b|\baflevering\b|\bepisode\b|\bgesprek\b|\bconversation\b)/.test(
      text,
    );
  const verb = /\b(maak(?:en)?|make|create|produceer|laat|have|let|wil|willen|want)\b/.test(text);
  return (made && verb) || /\b(?:maak|make|create|produceer)\b[^.!?]{0,40}\bvideo\b/.test(text);
}

function editsExistingPicture(text: string): boolean {
  const keepPicture = /\b(?:behoud|bewaar|houd|laat|keep|retain|leave)\b[^.!?\n]{0,32}\b(?:beelden?|videobeeld|beeldmateriaal|picture|visuals?|footage)\b[^.!?\n]{0,30}\b(?:hetzelfde|gelijk|zoals|staan|ongewijzigd|unchanged|same|intact)\b|\b(?:hetzelfde beeld|dezelfde beelden|dezelfde video|same picture|same footage|same visuals)\b/.test(text);
  const editSource = /\b(?:(?:deze|bestaande|huidige|this|existing|current)\s+(?:video|film|filmpje)|(?:video|film|filmpje)\s+(?:aanpassen|bewerken|edit))\b/.test(text);
  return keepPicture || (editSource && /\b(?:ondertitel\w*|subtitles?|voice[- ]?over|muziek|music|bewer\w+|pas|edit|adjust|voeg|add)\b/.test(text));
}

export function preservesExistingCurlyHair(value: string): boolean {
  return /\b(?:behoud|bewaar|laat|houd|keep|retain|preserve|leave|met behoud van)\b[^.!?\n]{0,80}\b(?:krul\w*|curls?|curly hair)\b|\b(?:bestaande|huidige|existing|current)\s+(?:\w+\s+){0,3}(?:krul\w*|curls?|curly hair)\b|\b(?:krul\w*|curls?|curly hair)\b[^.!?\n]{0,30}\b(?:blijv\w*|behouden|ongewijzigd|unchanged|remain)\b/i.test(value);
}

function adjustsExistingMusic(text: string): boolean {
  const volume = has(text, /(muziek|music)/) && has(text, /(zachter|softer|harder|louder|quieter|volume)/);
  const existing = has(text, /(deze|this|bestaande|existing|dezelfde|same|behoud|keep)/);
  return volume && existing && !createsVideo(text);
}

function sceneNumberOf(text: string): number | null {
  const digit = text.match(/sc[eè]ne\s+(\d{1,2})|scene\s+(\d{1,2})/);
  if (digit) return Number(digit[1] ?? digit[2]);
  const word = text.match(/sc[eè]ne\s+(een|twee|drie|vier|vijf)|scene\s+(one|two|three|four|five)/);
  const name = word?.[1] ?? word?.[2];
  if (!name) return null;
  return NUMBER_WORDS[name] ?? null;
}

function replacesScene(text: string): boolean {
  const named = has(text, /(laatste scène|laatste scene|last scene)/) || sceneNumberOf(text) != null;
  return named && has(text, /(vervang|verander|replace|alleen|only|uitsluitend)/);
}

function changesSpokenLine(text: string): boolean {
  return has(text, /(laatste zin|last line|gesproken zin|spoken line)/) && has(text, /(verander|change|alleen|only|behoud|keep)/);
}

function languageVersion(text: string): boolean {
  const version = has(text, /(engelse versie|engelstalige versie|english version|nederlandse versie|nederlandstalige versie|dutch version|taalversie|language version)/);
  const pair = has(text, /(nederlandstalig|engelstalig)/) && has(text, /\bversie\b/) && has(text, /\ben\b/);
  const standalone = has(text, /(andere taalversie|taalversie|language version)/) && !createsVideo(text);
  return standalone || ((version || pair) && has(text, /(dezelfde|same|deze|this|precies|beelden)/));
}

function combinesMedia(text: string): boolean {
  const count = mentionedCount(text);
  const several = (count ?? 0) >= 2 || has(text, /(meerdere|several|twee|drie|vier|two|three|four)/);
  return (
    has(text, /(video|filmpje)/) &&
    has(text, /(één filmpje|een filmpje|one video|one film|samenvoeg|combine)/) &&
    has(text, /(bestaande|existing|deze|these)/) &&
    several
  );
}

function styleConversion(text: string): boolean {
  return has(text, /(realistische versie|fotorealistische versie|animatieversie|cartoonversie|3d-versie|menselijke variant|mascotteversie)/);
}

function newCharacter(text: string): boolean {
  if (createsVideo(text) || explainsAfterPhoto(text) || has(text, /(zonder personages|without characters|geen personages)/)) return false;
  if (styleConversion(text)) return true;
  if (has(text, /(gezicht|face|kapsel|hair|kleding|clothes)/) && photoWord(text)) return true;
  if (has(text, /(personage|character)/) && has(text, /\b(maak(?:en)?|make|create|turn)\b/)) return true;
  if (has(text, /(kok|cook|koksmuts)/) && has(text, /\b(maak(?:en)?|make|create)\b/)) return true;
  if (has(text, /(tweede outfit|second outfit|dezelfde kleding|same clothes|same outfit)/)) return true;
  return false;
}

function explainsAfterPhoto(text: string): boolean {
  return photoWord(text) && has(text, /(uitleg|explain|bereid|recipe|gerecht)/) && has(text, /(daarna|then|nadat|after)/);
}

function newImage(text: string): boolean {
  if (explainsAfterPhoto(text) || newCharacter(text) || createsVideo(text)) return false;
  return (photoWord(text) || has(text, /(afbeelding|productfoto)/)) && has(text, /\b(maak(?:en)?|make|create)\b/);
}

function detectLocale(text: string, hint?: "nl" | "en"): "nl" | "en" {
  if (hint) return hint;
  const dutch = /\b(maak|mijn|een|het|met|van|deze|laat|grappig|stem|foto|personage|zonder|muziek|ondertiteling)\b/.test(text);
  const english = /\b(make|my|the|with|this|let|funny|voice|photo|create|character)\b/.test(text);
  if (dutch && !english) return "nl";
  if (english && !dutch) return "en";
  if (dutch) return "nl";
  return "en";
}

function walksOrTalks(text: string): boolean {
  return (
    has(text, /\b(laat|let|have|make|maak)\b/) &&
    has(text, /\b(loop|lopen|walk|wandel|praten|praat|spreek|spreken|uitleg|explain|talk|speak)\b/)
  );
}

export function readCustomerIntent(requestText: string, localeHint?: "nl" | "en"): CustomerIntent {
  const request = foldCustomerSpelling(normalizeCustomerText(requestText));
  const locale = detectLocale(request, localeHint);
  const turns = requestText.split(/\n+/).map((text) => foldCustomerSpelling(normalizeCustomerText(text)));
  const exclusions = excludedElements(turns);
  const musicTurn = turns.slice().reverse().find((text) => requestsMusicRemoval(text) || /(muziek|music|reggae|soundtrack)/.test(text));
  const removeMusic = exclusions.includes("music");
  const musicStyle = musicTurn && requestsElectronicMusic(musicTurn) ? "electronic" : null;
  const keepExistingPicture = editsExistingPicture(request) && !combinesMedia(request) && !replacesScene(request);
  const perfumeCommercial = /\b(?:parfum(?:commercial|reclame|video)?|perfume)\b/.test(request) && createsVideo(request) && !keepExistingPicture;
  const imageMotion = imageMotionRequest(request);
  const newMusic = !imageMotion && turns.some(createsStandaloneMusic) &&
    !turns.some((turn) => createsVideo(turn) && !createsStandaloneMusic(turn)) &&
    !/\b(?:nieuw beeld|nieuwe beelden|new visuals?|new footage)\s+(?:maken|create|generate)\b/.test(request);
  const parts = new Set<CustomerPart>();
  if (has(request, /(personages|characters|cartoonpersonages|mascotte|mascot|mijzelf|myself)/) && !has(request, /(zonder personages|without characters|geen personages)/)) parts.add("characters");
  if (has(request, /(eigen stem|own voice|mijn stem|my voice|dezelfde stem|\bstem\b|\bstemmen\b|\bvoices\b)/)) parts.add("voice");
  if (has(request, /\bvoice[- ]?over\b/)) parts.add("voice_over");
  if (has(request, /(praten|praat|pratend|spreek|spreken|uitleg|explain|talk|talking|speak|gesprek|conversation)/) || has(request, /(legt|leggen).{0,48}uit/) || changesSpokenLine(request)) parts.add("speak");
  if (removeMusic) parts.add("remove_music");
  else {
    if ((musicStyle || (musicTurn && !adjustsExistingMusic(musicTurn))) && musicTurn) parts.add("music");
    if (adjustsExistingMusic(request) || (has(request, /(muziek|music)/) && has(request, /(zachter|softer|harder|louder|quieter|stoppen|pauze)/))) parts.add("music_level");
  }
  if (has(request, /(ondertitel|subtitle)/)) parts.add("subtitles");
  if (has(request, /(website|webadres)/)) parts.add("website");
  if (has(request, /\b(?:tekst in beeld|on[- ]?screen text|text overlays?|title cards?|eindkaart)\b/)) parts.add("onscreen_text");
  if (has(request, /\blogo\b/)) parts.add("logo");
  if (has(request, /(\btuin\b|\blocatie\b|\brestaurant\b|\bwinkel\b|\blocation\b|\bgarden\b)/)) parts.add("location");
  if (has(request, /(kleding|outfit|koksmuts|\bclothes\b|\bclothing\b)/)) parts.add("outfit");
  if (has(request, /(gesprek|conversation|dialoog|dialogue)/) || (has(request, /(praten|praat|talk|speak)/) && has(request, /(elkaar|each other|samen)/)) || (/\beva\b/.test(request) && /affiliate/.test(request))) parts.add("dialogue");
  if (has(request, /(dans|dance)/)) parts.add("dance");
  if (has(request, /\b(loop|lopen|walk|wandel)\b/)) parts.add("walk");
  if (has(request, /(parfum|perfume|gerecht|dish|\bproduct(?:en)?\b|productfoto|productvideo)/)) parts.add("product");
  if (has(request, /(promotie|reclame|commercial|\bad\b|bedrijf|business|company)/)) parts.add("ad");
  if ((has(request, /(aflevering|episode|volgende video|next video)/) && has(request, /(dezelfde|same|vorige|previous|bestaande|existing)/)) || (has(request, /(dezelfde personages|same characters|bestaande personages|existing characters)/) && has(request, /(volgende|next|aflevering|episode)/)) || has(request, /(vervolg op|sequel to|vorige film|previous film)/)) parts.add("episode_reuse");
  if (replacesScene(request)) parts.add("replace_scene");
  if (has(request, /(knipoog|wink)/)) parts.add("wink");
  if (has(request, /(gekloond|gecloned|clone)/) && has(request, /(stem|voice)/)) parts.add("voice_clone");
  if ((has(request, /(alle drie|all three|iedereen|everyone|ons drie|drieën)/) && has(request, /(laatste|einde|eindig|last|samen|together|\bend\b)/)) || (has(request, /(dans|dance)/) && has(request, /(einde|at the end)/) && has(request, /(samen|together|iedereen|everyone)/))) parts.add("group_end");
  if (has(request, /(intro)/) && has(request, /(korter|shorter|inkort)/)) parts.add("shorter_intro");
  if (has(request, /(samen in beeld|samen met .+ in beeld|in beeld blijven|blijf samen|stay together|keep them together)/)) parts.add("stay_together");
  if (has(request, /(binnenkom|comes in|walks in|komt binnen)/)) parts.add("entrance");
  if (has(request, /(van achteren|from behind|achterzijde|achterkant)/) && has(request, /(gezicht|face)/)) parts.add("reveal");
  if (has(request, /(vertica|vertical|instagram|tiktok|reels|9:16)/)) parts.add("vertical");
  if (has(request, /(grappig|funny|humor|humour)/)) parts.add("funny");
  if (has(request, /(luxe|luxury)/)) parts.add("luxury");
  if (has(request, /\b(rustig|rustige|calm)\b/)) parts.add("calm");
  if (has(request, /(professioneel|professional)/)) parts.add("professional");
  if (has(request, /cartoon/)) parts.add("cartoon");
  if (explainsAfterPhoto(request)) parts.add("image_then_speak");
  if (readActingRemark(requestText)) parts.add("acting");
  if (parts.has("episode_reuse") && (parts.has("voice") || parts.has("group_end"))) {
    parts.add("speak");
    parts.add("dialogue");
  }
  if (exclusions.includes("speech")) {
    for (const part of ["voice", "voice_over", "speak", "dialogue", "voice_clone", "image_then_speak", "reveal"] as const) parts.delete(part);
  }
  if (exclusions.includes("subtitles")) parts.delete("subtitles");
  if (exclusions.includes("onscreen_text")) {
    parts.delete("onscreen_text");
    parts.delete("website");
  }
  if (exclusions.includes("branding")) {
    parts.delete("logo");
    parts.delete("website");
  }
  if (exclusions.includes("characters")) parts.delete("characters");

  const aspect = has(request, /(liggend|landscape|16:9)/) ? "16:9" : parts.has("vertical") || perfumeCommercial ? "9:16" : null;
  const language = has(request, /(engels|english)/) ? "en" : has(request, /(nederlands|dutch)/) ? "nl" : null;

  let workflow: CustomerWorkflow = "new_video";
  if ((parts.has("music_level") || adjustsExistingMusic(request) || changesSpokenLine(request)) && !createsVideo(request)) workflow = "edit_video";
  else if (parts.has("acting") && !createsVideo(request)) workflow = "edit_video";
  else if (replacesScene(request) && !createsVideo(request)) workflow = "edit_video";
  else if (languageVersion(request)) workflow = "language_version";
  else if (combinesMedia(request)) workflow = "combine_media";
  else if (keepExistingPicture || (removeMusic && !createsVideo(request) && !imageMotion && !newMusic) ||
    (/\b(?:bewerk|monteer|edit|trim|recut)\b.{0,48}\b(?:bestaande|existing|uploaded|geüploade)\b.{0,24}\b(?:video|clip|montage)\b/.test(request) && !createsVideo(request))) workflow = "edit_video";
  else if (newMusic) workflow = "new_music";
  else if (imageMotion) workflow = "new_video";
  else if (newCharacter(request)) workflow = "new_character";
  else if (explainsAfterPhoto(request) || walksOrTalks(request) || createsVideo(request)) workflow = "new_video";
  else if (newImage(request)) workflow = "new_image";
  else if (parts.has("subtitles") || parts.has("onscreen_text") || parts.has("logo") || parts.has("website") || has(request, /(korter|trim|shorter|prijs|eindkaart)/)) workflow = "edit_video";

  const deliverable: CustomerDeliverable = workflow === "new_music" ? "music" : workflow === "new_image" ? "image" : workflow === "new_character" ? "character" : "video";
  const imageToVideo = workflow === "new_video" && imageMotion;
  const explicitSingle = /\b(?:(?:een|1|one|single)\s+(?:doorlopend[e]? |continuous )?(?:sc[eè]ne|shot|take|opname)|one[- ]take|single[- ]take|one[- ]shot|long take)\b/.test(request);
  const explicitMultiple = /\b(?:(?:meerdere|verschillende|several|multiple|different|two|three|twee|drie|[2-9])\s+(?:sc[eè]nes?|shots?|takes?)|montage van|montage of|cut to|knip naar|wissel naar)\b/.test(request);
  const singleScene = workflow === "new_video" && (exclusions.includes("cuts") || explicitSingle || (imageToVideo && !explicitMultiple));
  const seconds = turns.slice().reverse().find((turn) => requestedDuration(turn, deliverable) != null);

  let editorFocus: EditorFocus | null = null;
  const compoundAudioEdit = parts.has("voice_over") && (parts.has("subtitles") || parts.has("music"));
  if (workflow === "edit_video" && !parts.has("replace_scene") && !compoundAudioEdit) {
    if (parts.has("music_level") || parts.has("remove_music") || has(request, /(muziek|music)/)) editorFocus = "music";
    else if (parts.has("subtitles")) editorFocus = "subtitle";
    else if (has(request, /(korter|trim|shorter|inkort)/)) editorFocus = "trim";
    else if (parts.has("logo")) editorFocus = "logo";
    else if (has(request, /(tekst|text|title)/)) editorFocus = "text";
  }

  const needsExistingMedia = workflow === "edit_video" || workflow === "combine_media" || workflow === "language_version" || parts.has("replace_scene");

  return {
    workflow,
    deliverable,
    creativeFocus: creativeFocusOf(request.replace(EXCLUSION_LIST, " ")),
    exclusions,
    imageToVideo,
    singleScene,
    parts: [...parts],
    requestText: requestText.trim(),
    locale,
    seconds: seconds == null ? null : requestedDuration(seconds, deliverable),
    aspect: deliverable === "music" ? null : aspect,
    language,
    editorFocus,
    needsExistingMedia,
    sceneNumber: sceneNumberOf(request),
    musicStyle,
    keepExistingPicture,
    perfumeCommercial,
    preserveCurlyHair: preservesExistingCurlyHair(requestText),
  };
}

export function customerChatDestination(prompt: string, hasMedia: boolean): ChatDestination {
  const intent = readCustomerIntent(prompt);
  if (intent.workflow === "edit_video" && intent.editorFocus) {
    if (!hasMedia) return { to: "ask_media" };
    return { to: "editor", focus: intent.editorFocus };
  }
  return { to: "proposal" };
}

export function threadText(messages: string[]): string {
  return messages.map((message) => message.trim()).filter(Boolean).join("\n");
}

export function productCommercialRequest(messages: string[], refs: unknown[]) {
  const text = messages.join("\n");
  if (!/product|webshop/i.test(text)) return false;
  const intent = readCustomerIntent(text);
  return intent.deliverable === "video" && intent.workflow === "new_video" && intent.seconds === 24 &&
    /commercial|promotie|reclame|zakelijk|presentatie|presentation|promo|advert/i.test(text) &&
    (refs.filter(r => r && typeof r === "object" && "kind" in r && r.kind === "image").length === 4 ||
      /\b(vier|four|4)\b.{0,45}product/i.test(text));
}
