import { clipSeconds, type SelectedMusic } from "@/lib/studio-selected-music";
import { analyzeSelectedMusic } from "@/lib/studio-music-analysis";
import { alternativeMusicAdvice } from "@/lib/studio-music-rights";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

export type MusicProductionStyle =
  | "comedy"
  | "product"
  | "business"
  | "cinematic"
  | "music_video"
  | "dance"
  | "action"
  | "thriller"
  | "jumpscare"
  | "before_after"
  | "seasonal"
  | "series";

export type MusicStoryboardScene = {
  id: string;
  start: number;
  end: number;
  camera: string;
  cameraMove: string;
  environment: string;
  characters: string[];
  action: string;
  expression: string;
  emotion: string;
  dialogue: string | null;
  sfx: string | null;
  productPlacement: string | null;
  subtitle: string | null;
  musicCue: string;
  transition: string;
};

export type MusicStoryboard = {
  title: string;
  style: MusicProductionStyle;
  seconds: number;
  requestedSeconds: number | null;
  durationNote: string;
  analysisNote: string;
  scenes: MusicStoryboardScene[];
  platforms: string[];
  alternativeMusic: string | null;
  costs: Array<{ id: string; action: string; status: "priced" | "unpriced" | "reuse" | "local"; hc: number | null }>;
  totalHc: number;
  totalKnown: boolean;
  customerPriceNote: string;
  manualMarkers: Array<{ seconds: number; label: string }>;
  pictureReuseNote: string | null;
};

export function readMusicProductionStyle(text: string): MusicProductionStyle {
  const value = text.toLowerCase();
  if (/jumpscare|schrik/.test(value)) return "jumpscare";
  if (/voor[- ]en[- ]na|before[- ]and[- ]after|kapsalon/.test(value)) return "before_after";
  if (/dans|dance/.test(value)) return "dance";
  if (/actie|action/.test(value)) return "action";
  if (/spannend|thriller|horror/.test(value)) return "thriller";
  if (/muziekvideo|music video/.test(value)) return "music_video";
  if (/cinemat/.test(value)) return "cinematic";
  if (/presentatie|bedrijf|ondernem/.test(value)) return "business";
  if (/serie|aflevering|episode/.test(value)) return "series";
  if (/product|promo|reclame|bakker|restaurant/.test(value)) return "product";
  if (/kerst|seizoen|sinterklaas|halloween/.test(value)) return "seasonal";
  if (/grap|comedy|lach|oliebollen/.test(value)) return "comedy";
  return "comedy";
}

export function readRequestedSeconds(text: string): number | null {
  const match = text.toLowerCase().match(/(\d+)\s*(seconden|seconds|sec|s)\b/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function requestHasNoSpeech(text: string): boolean {
  return /zonder gesproken|geen gesproken|no spoken|without speech|stiltevideo|silent video/.test(text.toLowerCase());
}

export function planMusicStoryboard(input: {
  music: SelectedMusic;
  request: string;
  characters?: string[];
  products?: string[];
  locale?: "nl" | "en";
  platforms?: string[];
  requestedSeconds?: number | null;
  manualMarkers?: Array<{ seconds: number; label: string }>;
}): MusicStoryboard {
  const locale = input.locale ?? "nl";
  const clip = clipSeconds(input.music) ?? 15;
  const requested = input.requestedSeconds ?? readRequestedSeconds(input.request);
  const seconds = requested && requested > clip ? clip : (requested && requested > 0 ? requested : clip);
  const style = readMusicProductionStyle(input.request);
  const characters = input.characters?.filter(Boolean) ?? [];
  const products = input.products?.filter(Boolean) ?? [];
  const silent = requestHasNoSpeech(input.request);
  const sceneCount = seconds <= 12 ? 3 : seconds <= 24 ? 4 : 5;
  const slice = seconds / sceneCount;
  const scenes: MusicStoryboardScene[] = Array.from({ length: sceneCount }, (_, index) => {
    const start = Number((index * slice).toFixed(2));
    const end = Number((index === sceneCount - 1 ? seconds : (index + 1) * slice).toFixed(2));
    const last = index === sceneCount - 1;
    const reveal = index === sceneCount - 2;
    return {
      id: `music-scene-${index + 1}`,
      start,
      end,
      camera: index === 0 ? "medium" : reveal ? "close-up" : last ? "medium" : "wide",
      cameraMove: index === 0 ? "static" : "slow push-in",
      environment: locale === "en" ? "Existing approved location" : "Bestaande goedgekeurde omgeving",
      characters: characters.length > 0 ? characters : [locale === "en" ? "Customer choice" : "Keuze van de klant"],
      action: sceneAction(style, index, sceneCount, locale),
      expression: reveal ? (locale === "en" ? "surprise" : "verbazing") : (locale === "en" ? "natural" : "natuurlijk"),
      emotion: style === "comedy" || style === "seasonal" ? (locale === "en" ? "playful" : "speels") : (locale === "en" ? "clear" : "helder"),
      dialogue: silent ? null : (locale === "en" ? "Dialogue follows the customer request." : "Dialoog volgt de opdracht van de klant."),
      sfx: reveal ? (locale === "en" ? "short comic accent" : "kort komisch accent") : null,
      productPlacement: products[0] ?? null,
      subtitle: silent ? null : (locale === "en" ? "Dialogue follows the customer request." : "Dialoog volgt de opdracht van de klant."),
      musicCue: musicCueFor(index, sceneCount, locale),
      transition: last ? (locale === "en" ? "end card" : "eindkaart") : (locale === "en" ? "cut on the next planned beat of the scene" : "snit op het volgende geplande scènemoment"),
    };
  });
  const durationNote = requested && requested > clip
    ? (locale === "en"
      ? `The story asks for ${requested} seconds, but this fragment is ${clip} seconds. Studio keeps the video at ${clip} seconds. TikTok music is not looped or lengthened. A longer licensed track can be chosen later.`
      : `Het verhaal vraagt ${requested} seconden, maar dit fragment duurt ${clip} seconden. Studio houdt de video op ${clip} seconden. TikTok-muziek wordt niet geloopt of verlengd. Later kan een langer gelicentieerd nummer worden gekozen.`)
    : (locale === "en"
      ? `Studio proposes a ${seconds}-second video that fits the available fragment.`
      : `Studio stelt een video van ${seconds} seconden voor, passend bij het beschikbare fragment.`);
  const analysis = analyzeSelectedMusic(input.music, locale);
  const reuseCharacters = characters.length > 0;
  const reuseProducts = products.length > 0;
  const spoken = !silent && (/zeg|zegt|vraagt|spreek|dialoog|praat/.test(input.request.toLowerCase()) || characters.length > 1);
  const costs: MusicStoryboard["costs"] = [];
  if (reuseCharacters) costs.push({ id: "characters", action: "character_reuse", status: "reuse", hc: 0 });
  if (reuseProducts) costs.push({ id: "products", action: "product_reuse", status: "reuse", hc: 0 });
  costs.push({ id: "images", action: "image_generation", status: reuseCharacters || reuseProducts ? "reuse" : "priced", hc: reuseCharacters || reuseProducts ? 0 : STUDIO_NL_HC_ACTION_TARGETS.image_generation });
  costs.push({ id: "motion", action: "vidu_q3_turbo_1080p_5s", status: "unpriced", hc: null });
  if (spoken) costs.push({ id: "voice", action: reuseCharacters ? "voice_reuse" : "voice_generation", status: reuseCharacters ? "reuse" : "priced", hc: reuseCharacters ? 0 : STUDIO_NL_HC_ACTION_TARGETS.voice_generation });
  if (spoken) costs.push({ id: "lipsync", action: "vidu_lipsync_one_face", status: "unpriced", hc: null });
  costs.push({
    id: "music",
    action: input.music.source === "ai_generated" ? "music_generation" : "music_reuse",
    status: input.music.source === "ai_generated" ? "priced" : "reuse",
    hc: input.music.source === "ai_generated" ? STUDIO_NL_HC_ACTION_TARGETS.music_generation : 0,
  });
  costs.push({ id: "sfx", action: "sfx_generation", status: "priced", hc: STUDIO_NL_HC_ACTION_TARGETS.sfx_generation });
  costs.push({ id: "edit", action: "local_edit", status: "local", hc: 0 });
  const totalKnown = !costs.some((line) => line.status === "unpriced");
  const totalHc = costs.reduce((sum, line) => sum + (line.status === "priced" ? line.hc ?? 0 : 0), 0);
  return {
    title: input.request.trim() || input.music.title,
    style,
    seconds,
    requestedSeconds: requested,
    durationNote,
    analysisNote: locale === "en"
      ? `Official fragment duration is used. BPM, beats and chorus times stay unknown. ${analysis.facts.find((fact) => fact.id === "mood")?.value ?? ""}`.trim()
      : `De officiële fragmentduur wordt gebruikt. BPM, beats en refrein-tijden blijven onbekend. ${analysis.facts.find((fact) => fact.id === "mood")?.value ?? ""}`.trim(),
    scenes,
    platforms: input.platforms ?? ["tiktok"],
    alternativeMusic: alternativeMusicAdvice(input.music.source, input.platforms ?? ["tiktok"], locale),
    costs,
    totalHc,
    totalKnown,
    customerPriceNote: totalKnown
      ? (locale === "en" ? `Known catalog total: ${totalHc} HC. Nothing is reserved.` : `Bekend catalogustotaal: ${totalHc} HC. Er is niets gereserveerd.`)
      : (locale === "en" ? "Some production steps have no customer price yet. Unpriced commercial production stays blocked." : "Sommige productiestappen hebben nog geen klantprijs. Ongeprijsde commerciële productie blijft geblokkeerd."),
    manualMarkers: input.manualMarkers ?? [],
    pictureReuseNote: null,
  };
}

export function replaceMusicKeepPicture(input: {
  board: MusicStoryboard;
  music: SelectedMusic;
  locale?: "nl" | "en";
}): MusicStoryboard {
  const locale = input.locale ?? "nl";
  const next = planMusicStoryboard({
    music: input.music,
    request: input.board.title,
    characters: input.board.scenes[0]?.characters,
    products: input.board.scenes[0]?.productPlacement ? [input.board.scenes[0].productPlacement] : [],
    locale,
    platforms: input.board.platforms,
    requestedSeconds: input.board.requestedSeconds,
    manualMarkers: input.board.manualMarkers,
  });
  const clip = clipSeconds(input.music) ?? next.seconds;
  const sourceSeconds = input.board.seconds > 0 ? input.board.seconds : clip;
  const scale = clip / sourceSeconds;
  return {
    ...next,
    title: input.board.title,
    style: input.board.style,
    seconds: clip,
    scenes: input.board.scenes.map((scene, index) => ({
      ...scene,
      start: Number((scene.start * scale).toFixed(2)),
      end: Number(((index === input.board.scenes.length - 1 ? clip : scene.end * scale)).toFixed(2)),
      musicCue: next.scenes[Math.min(index, next.scenes.length - 1)]?.musicCue ?? scene.musicCue,
    })),
    pictureReuseNote: locale === "en"
      ? "Only the music changed. The picture edit stays the same. No new images were generated."
      : "Alleen de muziek is gewijzigd. De beeldmontage blijft hetzelfde. Er zijn geen nieuwe beelden gemaakt.",
  };
}

function sceneAction(style: MusicProductionStyle, index: number, count: number, locale: "nl" | "en"): string {
  if (index === 0) return locale === "en" ? "Open on the chosen music and the main subject." : "Open op de gekozen muziek en het hoofdonderwerp.";
  if (index === count - 2) return locale === "en" ? "Reveal the comic or product turn." : "Onthul de komische of productwending.";
  if (index === count - 1) return locale === "en" ? "Close with the reaction and a readable end." : "Sluit af met de reactie en een leesbaar einde.";
  if (style === "before_after") return locale === "en" ? "Show the before state, then the change." : "Toon de situatie vooraf, daarna de verandering.";
  return locale === "en" ? "Continue the action in the same world." : "Zet de handeling voort in dezelfde wereld.";
}

function musicCueFor(index: number, count: number, locale: "nl" | "en"): string {
  if (index === 0) return locale === "en" ? "Opening of the available fragment" : "Opening van het beschikbare fragment";
  if (index === count - 1) return locale === "en" ? "Close of the available fragment" : "Afsluiting van het beschikbare fragment";
  if (index === count - 2) return locale === "en" ? "Planned reveal moment, not a measured chorus" : "Gepland onthullingsmoment, geen gemeten refrein";
  return locale === "en" ? "Continue through the fragment" : "Doorlopen in het fragment";
}
