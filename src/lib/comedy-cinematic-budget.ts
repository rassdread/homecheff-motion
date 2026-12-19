/**
 * Checked Vidu list prices for this comedy. Not a customer tariff.
 * Official pricing page read on 2026-12-17:
 * https://platform.vidu.com/docs/overview/pricing
 * 1 credit = $0.005. Q3 Turbo image-to-video, 1080p, 13 credits per second.
 * Lip sync: 20 credits for every 5 seconds of generated video.
 */

import { documentedTtsUsd, RASTA_REPLY_LINE } from "@/lib/comedy-production-board";
import { preparedImageEdit } from "@/lib/comedy-image-edit-plan";
export {
  USD_TO_EUR_2026_12_17,
  VIDU_CREDIT_USD,
  VIDU_LIPSYNC_BLOCK_SECONDS,
  VIDU_LIPSYNC_CREDITS_PER_BLOCK,
  VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND,
  q3Turbo1080Quote,
  usdToEur,
  viduLipsyncQuote,
} from "@/lib/studio-2-vidu-quote";
import { q3Turbo1080Quote, usdToEur, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";

export const CHEFF_MOTION_SOURCE = {
  file: "f4n-cheff-master.png",
  pixels: "1536×2304",
  background: "plain studio grey",
  mouth: "closed",
} as const;

export const CHEFF_VIDU_TEST_REQUEST = {
  endpoint: "POST /ent/v2/img2video",
  model: "viduq3-turbo",
  duration: 5,
  resolution: "1080p",
  audio: false,
  offPeak: false,
  source: CHEFF_MOTION_SOURCE.file,
} as const;

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export type GenerationSpendRow = {
  id: string;
  usd: number | null;
  outcome?: "paid" | "failed" | "unused";
  note?: string;
};

/** Failed and unused generations stay out of the paid production total. */
export function partitionGenerationSpend(rows: GenerationSpendRow[]): {
  paid: GenerationSpendRow[];
  failed: GenerationSpendRow[];
  unused: GenerationSpendRow[];
  paidUsd: number;
  failedUsd: number;
} {
  const failed = rows.filter((row) => row.outcome === "failed" || row.usd == null || row.usd === 0);
  const unused = rows.filter((row) => row.outcome === "unused" && !failed.includes(row));
  const paid = rows.filter((row) => !failed.includes(row) && !unused.includes(row));
  const sum = (items: GenerationSpendRow[]) => round4(items.reduce((total, row) => total + (row.usd ?? 0), 0));
  return { paid, failed, unused, paidUsd: sum(paid), failedUsd: sum(failed) };
}

export function firstViduTestQuote() {
  const motion = q3Turbo1080Quote(CHEFF_VIDU_TEST_REQUEST.duration);
  const lipsync = viduLipsyncQuote(CHEFF_VIDU_TEST_REQUEST.duration);
  const usd = round4(motion.usd + lipsync.usd);
  return {
    motion,
    lipsync,
    usd,
    eur: usdToEur(usd),
    credits: motion.credits + lipsync.credits,
  };
}

export type BudgetStatus = "bestaand" | "nieuw" | "onbekend" | "uitgevoerd" | "verwacht";

export type CinematicBudgetLine = {
  id: string;
  title: string;
  status: BudgetStatus;
  provider: string;
  model: string;
  resolution: string;
  generatedSeconds: number | null;
  usedSeconds: number | null;
  credits: number | null;
  usd: number | null;
  eur: number | null;
  reusable: string;
  fallback: string;
};

const motion = (seconds: number) => q3Turbo1080Quote(seconds);
const lipsync = viduLipsyncQuote(5);

function plateLine(id: "sergio-back-plate" | "group-plate", title: string): CinematicBudgetLine {
  const edit = preparedImageEdit(id);
  return {
    id,
    title,
    status: "verwacht",
    provider: "image_edit",
    model: edit.model,
    resolution: edit.size,
    generatedSeconds: null,
    usedSeconds: null,
    credits: null,
    usd: edit.estimatedUsd,
    eur: usdToEur(edit.estimatedUsd),
    reusable: "Nog niet gemaakt.",
    fallback: edit.note,
  };
}

export function cinematicBudgetLines(): CinematicBudgetLine[] {
  const rastaSpeech = documentedTtsUsd(RASTA_REPLY_LINE.length);
  const rows: Array<[string, string, number]> = [
    ["cheff-motion", "CHEFF bewegend portret", 5],
    ["rasta-dance", "Dansende Rasta", 5],
    ["cheff-entrance", "Binnenlopende CHEFF", 4],
    ["garden-move", "Gezamenlijke tuinbeweging", 5],
    ["rasta-reaction", "Rasta-reactie", 3],
    ["sergio-back-move", "Sergio achteraanzicht, beweging", 3],
    ["sergio-portrait", "Sergio pratend portret", 3],
    ["sergio-wink", "Sergio knipoog", 2],
    ["group-move", "Gezamenlijke eindbeweging", 5],
  ];
  const motionLines: CinematicBudgetLine[] = rows.map(([id, title, seconds]) => {
    const quote = motion(seconds);
    return {
      id,
      title,
      status: id === "cheff-motion" ? "uitgevoerd" : "nieuw",
      provider: "Vidu",
      model: "viduq3-turbo",
      resolution: "1080p",
      generatedSeconds: seconds,
      usedSeconds: seconds,
      credits: quote.credits,
      usd: quote.usd,
      eur: quote.eur,
      reusable: "Close-ups en de opening kunnen in een volgende aflevering terug.",
      fallback: "Geen automatische herhaling. Een stilstaande zoom telt niet als vervanging.",
    };
  });
  return [
    motionLines[0],
    {
      id: "cheff-lipsync",
      title: "CHEFF lipsync",
      status: "uitgevoerd",
      provider: "Vidu",
      model: "lip-sync",
      resolution: "1176×1764",
      generatedSeconds: 2.4,
      usedSeconds: 2.4,
      credits: lipsync.credits,
      usd: lipsync.usd,
      eur: lipsync.eur,
      reusable: "De mond beweegt mee met de Victor-opname. Het staartbeeld blijft licht open.",
      fallback: "Geen tweede Vidu-lipsync in deze proef.",
    },
    motionLines[1],
    motionLines[2],
    motionLines[3],
    motionLines[4],
    {
      id: "rasta-line",
      title: "Rasta, nieuwe zin",
      status: "nieuw",
      provider: "ElevenLabs",
      model: "eleven_v3",
      resolution: "audio",
      generatedSeconds: null,
      usedSeconds: null,
      credits: null,
      usd: rastaSpeech,
      eur: usdToEur(rastaSpeech),
      reusable: "De zin zelf, met het woord Broer.",
      fallback: "Geen herschrijving naar Brother. Geen tweede stem.",
    },
    {
      id: "rasta-lipsync",
      title: "Rasta lipsync",
      status: "nieuw",
      provider: "Vidu",
      model: "lip-sync",
      resolution: "de beweging",
      generatedSeconds: 5,
      usedSeconds: null,
      credits: lipsync.credits,
      usd: lipsync.usd,
      eur: lipsync.eur,
      reusable: "Eén gezicht per keer.",
      fallback: "Geen Sync. Geen tweede bestelling als de CHEFF-proef faalt.",
    },
    plateLine("sergio-back-plate", "Sergio achteraanzicht, plaat"),
    motionLines[5],
    motionLines[6],
    {
      id: "sergio-lipsync",
      title: "Sergio lipsync",
      status: "nieuw",
      provider: "Vidu",
      model: "lip-sync",
      resolution: "de beweging",
      generatedSeconds: 5,
      usedSeconds: 1.52,
      credits: lipsync.credits,
      usd: lipsync.usd,
      eur: lipsync.eur,
      reusable: "Variant A, de hele zin, geen nieuwe stem.",
      fallback: "De stem blijft hoorbaar op de stilstaande master.",
    },
    motionLines[7],
    plateLine("group-plate", "Gezamenlijke tuinplaat"),
    motionLines[8],
    {
      id: "sound",
      title: "Muziek en tuingeluid",
      status: "bestaand",
      provider: "catalogus",
      model: "CC0",
      resolution: "audio",
      generatedSeconds: 0,
      usedSeconds: null,
      credits: 0,
      usd: 0,
      eur: 0,
      reusable: "Funked Up en Forest Ambience. Geen reggae in de catalogus.",
      fallback: "Content-ID-risico blijft UNKNOWN.",
    },
    {
      id: "edit",
      title: "Montage en rendering",
      status: "bestaand",
      provider: "lokaal",
      model: "ffmpeg",
      resolution: "1080×1920",
      generatedSeconds: 0,
      usedSeconds: null,
      credits: 0,
      usd: 0,
      eur: 0,
      reusable: "Elke montageversie blijft staan.",
      fallback: "Geen provider.",
    },
  ];
}

export function knownRemainingProductionUsd(): number {
  return round4(
    cinematicBudgetLines()
      .filter((line) => line.status !== "uitgevoerd")
      .reduce((sum, line) => sum + (line.usd ?? 0), 0),
  );
}

export function spentViduTestUsd(): number {
  return round4(
    cinematicBudgetLines()
      .filter((line) => line.status === "uitgevoerd")
      .reduce((sum, line) => sum + (line.usd ?? 0), 0),
  );
}

export function knownRemainingProductionEur(): number {
  return usdToEur(knownRemainingProductionUsd());
}

export function newMotionSeconds(): number {
  return cinematicBudgetLines()
    .filter((line) => line.provider === "Vidu" && line.model === "viduq3-turbo" && line.status !== "uitgevoerd")
    .reduce((sum, line) => sum + (line.generatedSeconds ?? 0), 0);
}

/** Later episode: two speaking close-ups and one shared shot, no new masters. */
export function estimatedCinematicRecurringUsd(): number {
  return round4(q3Turbo1080Quote(5).usd * 3 + viduLipsyncQuote(5).usd * 2);
}

export function newLipsyncSeconds(): number {
  return cinematicBudgetLines()
    .filter((line) => line.model === "lip-sync" && line.status !== "uitgevoerd")
    .reduce((sum, line) => sum + (line.generatedSeconds ?? 0), 0);
}
