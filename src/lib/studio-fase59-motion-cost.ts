/**
 * Remaining animation cost from the actual v9 shot list.
 * Motion and lipsync stay blocked in this phase. Amounts are estimates.
 */

import { q3Turbo1080Quote, viduLipsyncQuote, VIDU_CREDIT_USD, VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND } from "@/lib/studio-2-vidu-quote";

export type V9MotionShot = {
  id: string;
  seconds: number;
  speaker: string | null;
  lipsync: boolean;
  reuseMotion: boolean;
};

export function episode3V9MotionPlan(shots: V9MotionShot[]) {
  const rows = shots.map((shot) => {
    const seconds = Math.min(16, Math.max(1, Math.round(shot.seconds)));
    const motion = shot.reuseMotion ? { credits: 0, usd: 0 } : q3Turbo1080Quote(seconds);
    const lip = shot.lipsync && shot.speaker && shot.speaker !== "CHEFF" && shot.speaker !== "Emma" && shot.speaker !== "Demy"
      ? viduLipsyncQuote(seconds)
      : { credits: 0, usd: 0 };
    return {
      id: shot.id,
      seconds,
      provider: shot.reuseMotion ? "reuse" : "vidu",
      model: shot.reuseMotion ? "existing-shot" : "q3-turbo",
      resolution: "1080p",
      creditsPerSecond: shot.reuseMotion ? 0 : VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND,
      motionCredits: motion.credits,
      lipsyncCredits: lip.credits,
      reuse: shot.reuseMotion,
      expectedUsd: Math.round((motion.usd + lip.usd) * 10000) / 10000,
    };
  });
  const motionCredits = rows.reduce((sum, row) => sum + row.motionCredits, 0);
  const lipsyncCredits = rows.reduce((sum, row) => sum + row.lipsyncCredits, 0);
  return {
    rows,
    motionCredits,
    lipsyncCredits,
    totalCredits: motionCredits + lipsyncCredits,
    usd: Math.round((motionCredits + lipsyncCredits) * VIDU_CREDIT_USD * 10000) / 10000,
    doubleCounted: false,
    motionStarted: false,
    lipsyncStarted: false,
  };
}
