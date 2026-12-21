/**
 * Revised episode 3 repair budget. No paid generation starts from this file.
 */

import { q3Turbo1080Quote, viduLipsyncQuote, VIDU_CREDIT_USD } from "@/lib/studio-2-vidu-quote";
import { estimateElevenLabsTtsCostUsd } from "@/lib/studio-cost-estimates";
import { OPENAI_DALLE3_IMAGE_USD } from "@/lib/studio-cost-estimates";
import { episode3Storyboard } from "@/lib/studio-episode-3-kerstballen";

export type ShotBudgetRow = {
  id: string;
  seconds: number;
  currentDefect: string;
  correction: string;
  reusable: string;
  newPlate: boolean;
  newMotion: boolean;
  newLipsync: boolean;
  newSpeech: boolean;
  viduCredits: number;
  otherUsd: number;
};

function clampSeconds(value: number): number {
  return Math.min(16, Math.max(1, Math.round(value)));
}

export function episode3RevisedBudget() {
  const board = episode3Storyboard();
  const defects: Record<string, string> = {
    "ep3-plant": "Speelgoedschaal, meer dan vijf oliebollen, oude opening.",
    "ep3-oliebollen": "Schaal en telling kloppen onvoldoende.",
    "ep3-rasta": "Oude regel Gisteren wel. Miniatuurkraam op de achtergrond.",
    "ep3-count": "Telling en schaal vragen een nieuwe plaat.",
    "ep3-rasta-twenty": "Oude regel Er hingen er twintig.",
    "ep3-cheff": "Schort CHEF, schaal, mogelijke spraakmond.",
    "ep3-sergio": "Oude punchline, schaal tegenover CHEFF.",
    "ep3-cheff-bag": "Zakcontinuïteit en reactie vragen een nieuwe plaat.",
    "ep3-bag-closeup": "Shot ontbreekt in de huidige versie.",
    "ep3-commercial-closeup": "Woonkamer en miniatuurkraam in de commercial.",
    "ep3-commercial-stall": "Kraam staat in de woonkamer.",
    "ep3-commercial-fry": "Shot ontbreekt in de huidige versie.",
    "ep3-commercial-pack": "Shot ontbreekt in de huidige versie.",
    "ep3-final-pose": "Gezamenlijke eindpose ontbreekt; nu een logo-eindkaart.",
  };
  const rows: ShotBudgetRow[] = board.scenes.map((scene) => {
    const seconds = clampSeconds(scene.end - scene.start);
    const speech = Boolean(scene.dialogue);
    const speaker = scene.dialogue?.includes(":") ? scene.dialogue.slice(0, scene.dialogue.indexOf(":")).trim() : null;
    const lipsync = Boolean(speech && speaker && speaker !== "Emma" && scene.characters.includes(speaker));
    const newSpeech = speaker === "Rasta" || speaker === "Sergio";
    const motion = q3Turbo1080Quote(seconds);
    const lip = lipsync ? viduLipsyncQuote(seconds) : { credits: 0, usd: 0 };
    const speechUsd = newSpeech && scene.dialogue ? estimateElevenLabsTtsCostUsd({ characterCount: scene.dialogue.length, modelId: "eleven_multilingual_v2" }) : 0;
    return {
      id: scene.id,
      seconds,
      currentDefect: defects[scene.id] ?? "Huidige plaat is niet goedgekeurd voor deze regie.",
      correction: scene.id.includes("commercial") || scene.id.includes("final-pose") || scene.id.includes("bag-closeup")
        ? "Nieuwe locatieplaat, daarna beweging."
        : "Nieuwe plaat met goedgekeurde schaal, daarna beweging.",
      reusable: newSpeech ? "Personagereferenties, merkstem Emma, bestaande Designer-opnames indien goedgekeurd." : "Personagereferenties, bestaande Designer- of Emma-opname indien tekst gelijk blijft.",
      newPlate: true,
      newMotion: true,
      newLipsync: lipsync,
      newSpeech,
      viduCredits: motion.credits + lip.credits,
      otherUsd: OPENAI_DALLE3_IMAGE_USD + speechUsd,
    };
  });
  const viduCredits = rows.reduce((sum, row) => sum + row.viduCredits, 0);
  const plateUsd = rows.length * OPENAI_DALLE3_IMAGE_USD;
  const speechUsd = rows.reduce((sum, row) => sum + (row.newSpeech ? row.otherUsd - OPENAI_DALLE3_IMAGE_USD : 0), 0);
  const viduUsd = Math.round(viduCredits * VIDU_CREDIT_USD * 10000) / 10000;
  const qcUsd = 0.08;
  const repairReserveUsd = 0.8;
  return {
    shots: rows,
    previousEstimateViduCredits: 471,
    revisedViduCredits: viduCredits,
    plateUsd,
    speechUsd,
    viduUsd,
    qcUsd,
    repairReserveUsd,
    totalUsd: Math.round((plateUsd + speechUsd + viduUsd + qcUsd + repairReserveUsd) * 10000) / 10000,
    reusableShots: 0,
    newImages: rows.filter((row) => row.newPlate).length,
    newMotion: rows.filter((row) => row.newMotion).length,
    newLipsync: rows.filter((row) => row.newLipsync).length,
    newSpeech: rows.filter((row) => row.newSpeech).length,
  };
}
