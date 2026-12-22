/**
 * Musical extension for standalone Studio music.
 * TikTok Commercial Music Library audio is never extended, stored or remixed here.
 */

import { musicRightsFor, type MusicSourceKind } from "@/lib/studio-music-rights";

export type MusicExtendPlan = {
  needed: boolean;
  allowed: boolean;
  sourceSeconds: number;
  targetSeconds: number;
  bodyStart: number;
  bodyEnd: number;
  crossfadeSeconds: number;
  fadeOutSeconds: number;
  pitchChange: false;
  tempoChange: false;
  reason: string;
};

export function planStandaloneMusicExtension(input: {
  source: MusicSourceKind;
  sourceSeconds: number;
  targetSeconds: number;
}): MusicExtendPlan {
  const rights = musicRightsFor(input.source);
  const sourceSeconds = Math.max(0, input.sourceSeconds);
  const targetSeconds = Math.max(0, input.targetSeconds);
  const fadeOutSeconds = 1.2;
  const crossfadeSeconds = 1.1;
  const needed = sourceSeconds + 0.05 < targetSeconds;
  if (!rights.editAllowed || !rights.bakeIntoDownloadableMp4) {
    return {
      needed,
      allowed: false,
      sourceSeconds,
      targetSeconds,
      bodyStart: 0,
      bodyEnd: sourceSeconds,
      crossfadeSeconds,
      fadeOutSeconds,
      pitchChange: false,
      tempoChange: false,
      reason: "Deze muziekbron mag niet lokaal worden verlengd of in de downloadbare mix worden gebakken.",
    };
  }
  const intro = Math.min(2.2, Math.max(0.8, sourceSeconds * 0.08));
  const outro = Math.min(2.4, Math.max(1.2, sourceSeconds * 0.09));
  const bodyStart = Math.min(sourceSeconds * 0.35, intro + 3.5);
  const bodyEnd = Math.max(bodyStart + 6, sourceSeconds - outro);
  return {
    needed,
    allowed: true,
    sourceSeconds,
    targetSeconds,
    bodyStart: Number(bodyStart.toFixed(2)),
    bodyEnd: Number(Math.min(sourceSeconds, bodyEnd).toFixed(2)),
    crossfadeSeconds,
    fadeOutSeconds,
    pitchChange: false,
    tempoChange: false,
    reason: needed
      ? "De zelfstandige track is korter dan de video. Een middensectie wordt met crossfade herhaald, zonder toonhoogte- of tempowijziging."
      : "De zelfstandige track dekt de videoduur al.",
  };
}

export function musicExtendFilter(plan: MusicExtendPlan): string {
  if (!plan.needed || !plan.allowed) {
    return `[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=${plan.targetSeconds.toFixed(2)},afade=t=out:st=${Math.max(0.4, plan.targetSeconds - plan.fadeOutSeconds).toFixed(2)}:d=${plan.fadeOutSeconds.toFixed(2)}[out]`;
  }
  const body = Math.max(4, plan.bodyEnd - plan.bodyStart);
  const extra = Math.max(0, plan.targetSeconds - plan.sourceSeconds);
  const loops = Math.max(1, Math.ceil((extra + plan.crossfadeSeconds) / Math.max(1, body - plan.crossfadeSeconds)));
  const parts = [
    `[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=duration=${plan.sourceSeconds.toFixed(2)},asetpts=PTS-STARTPTS[head]`,
  ];
  for (let index = 0; index < loops; index += 1) {
    parts.push(`[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=start=${plan.bodyStart.toFixed(2)}:end=${plan.bodyEnd.toFixed(2)},asetpts=PTS-STARTPTS[b${index}]`);
  }
  let last = "head";
  for (let index = 0; index < loops; index += 1) {
    const next = index === loops - 1 ? "joined" : `j${index}`;
    parts.push(`[${last}][b${index}]acrossfade=d=${plan.crossfadeSeconds.toFixed(2)}:c1=tri:c2=tri[${next}]`);
    last = next;
  }
  parts.push(`[joined]atrim=duration=${plan.targetSeconds.toFixed(2)},afade=t=in:st=0:d=0.35,afade=t=out:st=${Math.max(0.4, plan.targetSeconds - plan.fadeOutSeconds).toFixed(2)}:d=${plan.fadeOutSeconds.toFixed(2)}[out]`);
  return parts.join(";");
}

export function musicDurationWarning(input: {
  clipSeconds: number | null;
  videoSeconds: number | null;
  source: MusicSourceKind;
}): { shorter: boolean; messageNl: string | null; messageEn: string | null } {
  if (input.clipSeconds == null || input.videoSeconds == null) {
    return { shorter: false, messageNl: null, messageEn: null };
  }
  if (input.clipSeconds + 0.2 >= input.videoSeconds) {
    return { shorter: false, messageNl: null, messageEn: null };
  }
  const rights = musicRightsFor(input.source);
  if (!rights.editAllowed) {
    return {
      shorter: true,
      messageNl: `Het gekozen muziekfragment duurt ${input.clipSeconds.toFixed(2)} seconden. De video duurt ${input.videoSeconds.toFixed(2)} seconden. TikTok-muziek mag niet worden verlengd. De zelfstandige videomix gebruikt daarom een aparte toegestane track.`,
      messageEn: `The chosen music fragment lasts ${input.clipSeconds.toFixed(2)} seconds. The video lasts ${input.videoSeconds.toFixed(2)} seconds. TikTok music may not be extended. The standalone mix therefore uses a separate allowed track.`,
    };
  }
  return {
    shorter: true,
    messageNl: `Het gekozen muziekfragment duurt ${input.clipSeconds.toFixed(2)} seconden. De video duurt ${input.videoSeconds.toFixed(2)} seconden. Studio verlengt alleen toegestane zelfstandige muziek.`,
    messageEn: `The chosen music fragment lasts ${input.clipSeconds.toFixed(2)} seconds. The video lasts ${input.videoSeconds.toFixed(2)} seconds. Studio only extends allowed standalone music.`,
  };
}
