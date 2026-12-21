/**
 * Optional short social timeline.
 * The full episode stays intact. This plan only proposes a shorter cut.
 */

export type ShortCutShot = {
  id: string;
  seconds: number;
  keep: boolean;
  reason: string;
};

export function planShortSocialCut(input: {
  shots: Array<{ id: string; seconds: number; speech?: string | null }>;
  targetSeconds?: number;
}): { targetSeconds: number; plannedSeconds: number; shots: ShortCutShot[]; fullEpisodeKept: true } {
  const targetSeconds = input.targetSeconds ?? 22.37;
  const preferred = [
    "ep3-plant",
    "ep3-oliebollen",
    "ep3-rasta-twenty",
    "ep3-cheff",
    "ep3-commercial-1",
    "ep3-final-pose",
  ];
  const shots = input.shots.map((shot) => {
    const keep = preferred.some((id) => shot.id.includes(id.replace("ep3-", "")) || shot.id === id) || /commercial|final-pose|plant|oliebollen|twenty|cheff/.test(shot.id);
    return {
      id: shot.id,
      seconds: shot.seconds,
      keep,
      reason: keep ? "Nodig voor grap, commercial of eindpose." : "Kan in de korte socialversie vervallen.",
    };
  });
  let planned = shots.filter((shot) => shot.keep).reduce((sum, shot) => sum + shot.seconds, 0);
  if (planned > targetSeconds + 1.5) {
    for (const shot of shots) {
      if (planned <= targetSeconds + 1.5) break;
      if (/commercial-2|sergio|bag|stall|pack/.test(shot.id) && shot.keep && !/final-pose|plant|twenty/.test(shot.id)) {
        shot.keep = false;
        shot.reason = "Ingekort tot ongeveer de TikTok-fragmentduur.";
        planned -= shot.seconds;
      }
    }
  }
  return {
    targetSeconds,
    plannedSeconds: Math.round(planned * 100) / 100,
    shots,
    fullEpisodeKept: true,
  };
}
