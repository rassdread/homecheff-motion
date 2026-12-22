/**
 * Prepared motion for audio version 4. Nothing here is ordered.
 * Durations are whole seconds because the 1080p turbo quote requires that.
 * Provider audio stays off. The existing voice and effect tracks remain separate.
 */

import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";

export type MotionShot = {
  id: string;
  start: number;
  end: number;
  seconds: number;
  image: string;
  present: string;
  speaker: string;
  action: string;
  expression: string;
  body: string;
  camera: string;
  environment: string;
  mouth: boolean;
};

const SHOTS: MotionShot[] = [
  { id: "water", start: 0, end: 1.5, seconds: 2, image: "scene-garden-water-repair", present: "Rasta, CHEFF", speaker: "", action: "Rasta geeft water", expression: "vrolijk", body: "gieter in de hand", camera: "medium", environment: "tuin, licht", mouth: false },
  { id: "hear", start: 1.5, end: 3.2, seconds: 2, image: "scene-garden-water-repair", present: "Rasta, CHEFF", speaker: "", action: "Rasta hoort de hakken en stopt", expression: "alert", body: "gieter zakt", camera: "medium", environment: "hakken buiten beeld", mouth: false },
  { id: "can", start: 3.2, end: 4.6, seconds: 2, image: "scene-garden-meet-repair", present: "Rasta, CHEFF", speaker: "", action: "Rasta zet de gieter neer", expression: "nieuwsgierig", body: "handen vrij", camera: "medium", environment: "gieter op het gras", mouth: false },
  { id: "turn", start: 4.6, end: 5.6, seconds: 2, image: "scene-garden-heels", present: "DESIGNER", speaker: "", action: "Hij draait zich om, haar hakken komen in beeld", expression: "nieuwsgierig", body: "draai", camera: "detail van de laarsjes", environment: "hakken", mouth: false },
  { id: "arrive", start: 5.6, end: 9.08, seconds: 4, image: "scene-garden-meet-final", present: "Rasta, CHEFF, DESIGNER", speaker: "DESIGNER", action: "DESIGNER komt aan en spreekt", expression: "charmant", body: "aankomst", camera: "één gezicht", environment: "tuin", mouth: true },
  { id: "ask", start: 9.08, end: 11.04, seconds: 2, image: "scene-garden-meet-final", present: "Rasta, DESIGNER", speaker: "Rasta", action: "Rasta vraagt hoeveel", expression: "nieuwsgierig", body: "korte reactie", camera: "één gezicht", environment: "tuin", mouth: true },
  { id: "lamps", start: 11.04, end: 14.61, seconds: 4, image: "scene-garden-meet-final", present: "DESIGNER, Rasta", speaker: "DESIGNER", action: "DESIGNER noemt de twintig", expression: "zelfverzekerd", body: "gesprek", camera: "één gezicht", environment: "muziek zakt", mouth: true },
  { id: "twenty", start: 14.61, end: 18.05, seconds: 3, image: "scene-garden-meet-final", present: "Rasta", speaker: "Rasta", action: "Rasta reageert verbaasd op TWINTIG", expression: "verbaasd", body: "korte reactie", camera: "één gezicht", environment: "muziek stopt", mouth: true },
  { id: "self", start: 18.05, end: 22.28, seconds: 4, image: "scene-garden-meet-final", present: "DESIGNER", speaker: "DESIGNER", action: "DESIGNER zegt dat ze ze zelf draait", expression: "trots", body: "gesprek", camera: "één gezicht", environment: "reggae terug", mouth: true },
  { id: "also", start: 22.28, end: 25.35, seconds: 3, image: "scene-garden-meet-final", present: "Rasta", speaker: "Rasta", action: "Rasta zegt dat hij ook kan draaien", expression: "uitgedaagd", body: "korte reactie", camera: "één gezicht", environment: "tuin", mouth: true },
  { id: "cheff", start: 25.35, end: 27.76, seconds: 2, image: "scene-garden-meet-final", present: "CHEFF", speaker: "CHEFF", action: "CHEFF reageert", expression: "geamuseerd", body: "korte reactie", camera: "één gezicht", environment: "tuin", mouth: true },
  { id: "beckon", start: 27.76, end: 29.71, seconds: 2, image: "scene-garden-meet-final", present: "DESIGNER, Rasta, CHEFF", speaker: "DESIGNER", action: "DESIGNER wenkt mee", expression: "uitnodigend", body: "wenken, weglopen", camera: "van de mond af", environment: "hakken, deur", mouth: false },
  { id: "reveal", start: 29.71, end: 31.0, seconds: 2, image: "scene-atelier-products", present: "producten", speaker: "", action: "De boompjes onder de lamp", expression: "", body: "", camera: "tafel", environment: "atelier", mouth: false },
  { id: "bow", start: 31.0, end: 32.18, seconds: 2, image: "scene-bow-detail", present: "paars boompje", speaker: "Rasta", action: "Detail van het strikje", expression: "", body: "", camera: "macro", environment: "productfoto", mouth: false },
  { id: "punch", start: 32.18, end: 34.66, seconds: 3, image: "scene-atelier-group", present: "Sergio", speaker: "Sergio", action: "Sergio schudt zijn hoofd en zegt de punchline", expression: "droog", body: "hoofdschudden, armen over elkaar", camera: "één gezicht", environment: "muziek stil", mouth: true },
  { id: "brand", start: 36.16, end: 39.2, seconds: 3, image: "scene-atelier-products", present: "boompjes", speaker: "Emma", action: "Emma spreekt de productzin off-screen over de boompjes", expression: "geen sprekend gezicht", body: "geen persoon in beeld", camera: "product", environment: "reggae zacht", mouth: false },
  { id: "group", start: 44.7, end: 46.19, seconds: 2, image: "scene-group-products", present: "Rasta, CHEFF, DESIGNER, Sergio", speaker: "", action: "Gezamenlijke eindpose", expression: "rustig", body: "groep", camera: "groep", environment: "eindkaart als overlay", mouth: false },
];

export function lampMotionPlan() {
  const shots = SHOTS.map((shot) => {
    const motion = q3Turbo1080Quote(shot.seconds);
    const lipsync = shot.mouth ? viduLipsyncQuote(shot.seconds) : { blocks: 0, usd: 0 };
    return { ...shot, provider: "vidu", model: "viduq3-turbo", resolution: "1080p", audio: false, motionUsd: motion.usd, lipsyncBlocks: lipsync.blocks, lipsyncUsd: lipsync.usd, sent: false as const };
  });
  const motionSeconds = shots.reduce((sum, shot) => sum + shot.seconds, 0);
  const motionUsd = Math.round(shots.reduce((sum, shot) => sum + shot.motionUsd, 0) * 10000) / 10000;
  const lipsyncBlocks = shots.reduce((sum, shot) => sum + shot.lipsyncBlocks, 0);
  const lipsyncUsd = Math.round(shots.reduce((sum, shot) => sum + shot.lipsyncUsd, 0) * 10000) / 10000;
  return {
    sent: false as const,
    audioSeconds: 46.19,
    requests: shots.length,
    lipsyncRequests: shots.filter((shot) => shot.mouth).length,
    motionSeconds,
    lipsyncBlocks,
    motionUsd,
    lipsyncUsd,
    shots,
  };
}

/** One img2video clip from the corrected opening replaces four stills. Not ordered. */
export function lampFinishPlan() {
  const openingSeconds = 6;
  const opening = q3Turbo1080Quote(openingSeconds);
  const keptMotionSeconds = 36;
  const motionSeconds = openingSeconds + keptMotionSeconds;
  const motionUsd = Math.round((opening.usd + q3Turbo1080Quote(1).usd * keptMotionSeconds) * 10000) / 10000;
  const lipsync = lampMotionPlan();
  return {
    sent: false as const,
    audioSeconds: 46.19,
    provider: "vidu",
    endpoint: "POST /ent/v2/img2video",
    model: "viduq3-turbo",
    resolution: "1080p",
    audioOnProvider: false,
    newPlates: 1,
    openingClipSeconds: openingSeconds,
    motionSeconds,
    motionUsd,
    lipsyncUsd: lipsync.lipsyncUsd,
    lipsyncBlocks: lipsync.lipsyncBlocks,
  };
}
