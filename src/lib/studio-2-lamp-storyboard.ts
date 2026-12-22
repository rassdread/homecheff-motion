/**
 * Prepared direction for one episode.
 * Prices are measured plates, documented list rates, or unknown.
 * Nothing here calls a provider.
 */

export type StoryFrame = {
  id: string;
  title: string;
  imageUrl: string | null;
  imageLabel: string;
  text: string;
  spoken: string;
  who: string;
  place: string;
  seconds: string;
  sound: string;
};

export type BudgetChoice = {
  id: "efficient" | "recommended" | "extended";
  title: string;
  duration: string;
  shots: number;
  newImages: number;
  newMotions: number;
  motionSeconds: number;
  lipsyncBlocks: number;
  newVoiceLines: number;
  reused: number;
  alreadyPaidUsd: number;
  knownWithoutMotionUsd: number;
  stillToSpendUsd: number | null;
  expectedTotalUsd: number | null;
  oneRepairKnownUsd: number;
  twoRepairsKnownUsd: number;
  unknown: string[];
};

const ALREADY_PAID = 0.35127;
const PLATE_USD = Math.round(((0.173622 + 0.177648) / 2) * 1_000_000) / 1_000_000;
const TTS_PER_1K = 0.08;
const LIPSYNC_BLOCK_USD = 0.1;

export const LAMP_LINES = [
  { speaker: "DESIGNER", text: "Hé Rasta… ik verkoop ook boompjes op HomeCheff." },
  { speaker: "Rasta", text: "Serieus?! Hoeveel heb je er?" },
  { speaker: "DESIGNER", text: "Een stuk of twintig… allemaal binnen, onder de lampen." },
  { speaker: "Rasta", text: "TWINTIG?! Broer, ik heb er maar vijf!" },
  { speaker: "DESIGNER", text: "Ik draai ze ook helemaal zelf." },
  { speaker: "Rasta", text: "Ja maar dat doe ik ook!" },
  { speaker: "DESIGNER", text: "Kom… loop maar mee." },
  { speaker: "Rasta", text: "Dus als ik er ook zo'n strikje om doe…" },
  { speaker: "Sergio", text: "Nee, broer." },
  { speaker: "Emma", text: "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!" },
  { speaker: "Emma", text: "En deze video? Die maak je zelf met HomeCheff Studio." },
] as const;

/** Natural Dutch speech, about 2.2 words a second. Not a sped-up take. */
export function speechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.round((words / 2.2) * 10) / 10;
}

export function lampSpeechPlan(): { lines: Array<{ speaker: string; text: string; seconds: number }>; dialogueSeconds: number; naturalDurationSeconds: number } {
  const lines = LAMP_LINES.map((line) => ({ ...line, seconds: speechSeconds(line.text) }));
  const dialogueSeconds = Math.round(lines.reduce((total, line) => total + line.seconds, 0) * 10) / 10;
  const picture = 4 + 3 + 3 + 2 + 1.5 + 2.5;
  return { lines, dialogueSeconds, naturalDurationSeconds: Math.round((dialogueSeconds + picture) * 10) / 10 };
}

export function lampStoryboard(): StoryFrame[] {
  return [
    { id: "tuin", title: "Rasta geeft water", imageUrl: "/api/studio/customer-image-order?result=scene-garden-water-repair", imageLabel: "Tuin, water geven", text: "Rasta houdt de gieter vast. CHEFF staat erbij. De planten zijn nog te klein en het gekleurde mutsje zit nog in zijn haar.", spoken: "", who: "Rasta, CHEFF", place: "Tuin", seconds: "0,0–5,6 s", sound: "Reggae, vogels, water" },
    { id: "hakken", title: "De hakken komen dichterbij", imageUrl: "/api/studio/customer-image-order?result=DESIGNER", imageLabel: "DESIGNER, bestaand beeld", text: "Hakken eerst buiten beeld. Rasta stopt met water geven en draait zich om.", spoken: "", who: "DESIGNER, Rasta", place: "Tuin", seconds: "1,5–5,6 s", sound: "Hakken, muziek maakt ruimte" },
    { id: "gesprek", title: "Het gesprek", imageUrl: "/api/studio/library/media/cmxs0o6xn000edh5mdivjcd2b", imageLabel: "De tuin", text: "De muziek stopt op het uitgesproken TWINTIG en komt daarna terug. Dit is de tuin, niet het eerdere campusbeeld.", spoken: "Hé Rasta… tot en met Mon dieu… laat maar zien die boompjes dan!", who: "DESIGNER, Rasta, CHEFF", place: "Tuin", seconds: "5,6–27,8 s", sound: "Stemmen, muziekstop op TWINTIG" },
    { id: "mee", title: "Loop maar mee", imageUrl: "/api/studio/customer-image-order?result=DESIGNER", imageLabel: "DESIGNER, bestaand beeld", text: "DESIGNER wenkt. Gewone voetstappen naast de hakken. Daarna de deur.", spoken: "Kom… loop maar mee.", who: "DESIGNER, Rasta, CHEFF", place: "Tuin naar atelier", seconds: "27,8–29,7 s", sound: "Hakken, voetstappen, deur" },
    { id: "atelier", title: "De boompjes", imageUrl: "/api/studio/customer-image-order?result=scene-atelier-products", imageLabel: "Atelier met producten", text: "Het paarse boompje staat vooraan. De zwarte en de gouden uitsnede waren niet schoon genoeg en staan er niet in.", spoken: "Dus als ik er ook zo'n strikje om doe…", who: "Rasta", place: "Atelier", seconds: "29,7–32,2 s", sound: "Atelier, licht gerinkel, muziek zachter" },
    { id: "baas", title: "De punchline", imageUrl: "/api/studio/customer-image-order?result=Sergio", imageLabel: "Sergio, bestaand beeld", text: "Sergio staat er al, armen gekruist, en schudt beheerst zijn hoofd.", spoken: "Nee, broer… gaan we níééét doen.", who: "Sergio", place: "Atelier", seconds: "32,2–36,2 s", sound: "Muziek stil, daarna 1,5 s stilte" },
    { id: "einde", title: "Productcommercial en eindpose", imageUrl: "/api/studio/customer-image-order?result=scene-atelier-group", imageLabel: "De vier personages", text: "Emma spreekt off-screen. Geen zichtbaar personage krijgt lipsync. De eindtekst ligt over het beeld.", spoken: "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!", who: "Emma", place: "Product en eindpose", seconds: "36,2–45,5 s", sound: "Reggae onder de voice-over, daarna fade" },
  ];
}

export const AVAILABLE_SOUNDS = ["Reggae", "Vogels", "Hakken", "Voetstappen", "Deur", "Atelier", "Licht gerinkel", "Opgenomen stemmen"] as const;
export const MISSING_SOUNDS = ["Water uit een gieter"] as const;

function money(images: number, voiceChars: number, lipsyncBlocks: number): number {
  return Math.round((images * PLATE_USD + (voiceChars / 1000) * TTS_PER_1K + lipsyncBlocks * LIPSYNC_BLOCK_USD) * 10000) / 10000;
}

export function lampBudgetChoices(): BudgetChoice[] {
  const voiceChars = LAMP_LINES.reduce((total, line) => total + line.text.length, 0);
  const natural = lampSpeechPlan().naturalDurationSeconds;
  const rows = [
    { id: "efficient" as const, title: "Efficiënt", duration: `ongeveer ${natural} s, natuurlijk uitgesproken`, shots: 8, newImages: 1, newMotions: 4, motionSeconds: 20, lipsyncBlocks: 4, images: 1 },
    { id: "recommended" as const, title: "Aanbevolen", duration: `ongeveer ${natural} s`, shots: 10, newImages: 2, newMotions: 6, motionSeconds: 30, lipsyncBlocks: 6, images: 2 },
    { id: "extended" as const, title: "Uitgebreid", duration: `ongeveer ${natural + 5} s`, shots: 14, newImages: 4, newMotions: 10, motionSeconds: 50, lipsyncBlocks: 8, images: 4 },
  ];
  return rows.map((row) => {
    const known = money(row.images, voiceChars, row.lipsyncBlocks);
    return {
      id: row.id,
      title: row.title,
      duration: row.duration,
      shots: row.shots,
      newImages: row.newImages,
      newMotions: row.newMotions,
      motionSeconds: row.motionSeconds,
      lipsyncBlocks: row.lipsyncBlocks,
      newVoiceLines: LAMP_LINES.length,
      reused: 6,
      alreadyPaidUsd: ALREADY_PAID,
      knownWithoutMotionUsd: known,
      stillToSpendUsd: null,
      expectedTotalUsd: null,
      oneRepairKnownUsd: Math.round((known + PLATE_USD) * 10000) / 10000,
      twoRepairsKnownUsd: Math.round((known + PLATE_USD * 2) * 10000) / 10000,
      unknown: ["1080p-beweging", "ontbrekend productbeeld"],
    };
  });
}
