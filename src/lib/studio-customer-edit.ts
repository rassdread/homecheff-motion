/**
 * Shared customer edit for the one Studio chat and the manual panel.
 * A chat line changes only the fields it names. A manual field stays until a later line names it.
 * Spoken text can ask for a new voice. That request is prepared and not sent.
 */

import type { CustomerDraft, TextTarget } from "@/lib/studio-2-customer-draft";

export type CustomerMediaFacts = {
  separateAudio: boolean;
  bakedText: boolean;
  hasMusicStem: boolean;
  hasVoiceStem: boolean;
  hasPicture: boolean;
};

export type LocalEditChange = {
  id: string;
  label: string;
  local: boolean;
  providerWork: string | null;
  hc: 0 | null;
};

export type LocalEditPlan = {
  changes: LocalEditChange[];
  keep: string[];
  questions: string[];
  summary: string;
  spokenRequiresGeneration: boolean;
  providerCalls: 0;
  hcReserved: 0;
  hcConsumed: 0;
  reusable: string[];
  executable: boolean;
  blockedReason: string | null;
};

const KEEP = ["beeld", "beweging", "stemopname", "personages", "overige scènes"];

function has(text: string, pattern: RegExp): boolean {
  return pattern.test(text);
}

function quoted(text: string): string | null {
  const match = text.match(/[“"]([^”"]+)[”"]/);
  return match?.[1]?.trim() || null;
}

function targetOf(draft: CustomerDraft, text: string): TextTarget {
  if (has(text, /(ondertitel|subtitle)/)) return "subtitle";
  if (has(text, /(gesproken|uitgesproken|spraak|zin)/)) return "spoken";
  if (has(text, /(tekst in beeld|on-screen|titel)/)) return "onscreen";
  return draft.lastTextTarget ?? (draft.subtitle.trim() ? "subtitle" : draft.onscreen.trim() ? "onscreen" : "subtitle");
}

function writeTarget(draft: CustomerDraft, target: TextTarget, value: string): CustomerDraft {
  if (target === "spoken") return { ...draft, spoken: value, lastTextTarget: target };
  if (target === "onscreen") return { ...draft, onscreen: value, lastTextTarget: target };
  return { ...draft, subtitle: value, lastTextTarget: target };
}

/** Applies one chat line onto the current draft without clearing unrelated fields. */
export function applySharedEdit(draft: CustomerDraft, instruction: string): CustomerDraft {
  const text = instruction.toLocaleLowerCase("nl");
  let next: CustomerDraft = { ...draft, prompt: instruction };
  const target = targetOf(draft, text);
  const replacement = quoted(instruction);
  if (replacement && has(text, /(ondertitel|subtitle|tekst|zin|gesproken)/)) {
    next = writeTarget(next, target, replacement);
  }
  if (has(text, /(groter|larger|bigger)/) && has(text, /(tekst|ondertitel|subtitle|hem|haar|die)/)) {
    next = { ...next, textSize: Math.min(8, next.textSize + 1), lastTextTarget: target };
  }
  if (has(text, /(hoger|higher)/) && has(text, /(tekst|ondertitel|subtitle|hem|haar|die)/)) {
    next = { ...next, textY: Math.max(0.12, Number((next.textY - 0.08).toFixed(2))), lastTextTarget: target };
  }
  if (has(text, /(lager|lower)/) && has(text, /(tekst|ondertitel|subtitle|hem|haar)/)) {
    next = { ...next, textY: Math.min(0.92, Number((next.textY + 0.08).toFixed(2))), lastTextTarget: target };
  }
  if (has(text, /(muziek|music)/) && has(text, /(zachter|softer|quieter)/)) {
    const fromHere = has(text, /(vanaf hier|from here)/) && draft.timecode != null;
    next = {
      ...next,
      musicVolume: Math.max(0.05, Number((next.musicVolume * 0.7).toFixed(2))),
      timecode: fromHere ? draft.timecode : next.timecode,
    };
  }
  if (has(text, /(stem|voice)/) && has(text, /(zachter|harder|luider)/) && !has(text, /(muziek|music)/)) {
    const louder = has(text, /(harder|luider)/);
    next = { ...next, voiceVolume: Math.min(1, Math.max(0.05, Number((next.voiceVolume * (louder ? 1.25 : 0.7)).toFixed(2)))) };
  }
  if (has(text, /(website|webadres)/)) {
    const domain = instruction.match(/\b[a-z0-9.-]+\.[a-z]{2,}\b/i)?.[0] ?? "";
    if (domain) next = { ...next, website: domain, endCard: domain };
  }
  if (has(text, /(logo)/) && has(text, /(vanaf hier|from here)/) && draft.timecode != null) {
    next = { ...next, timecode: draft.timecode };
  }
  if (has(text, /(verwijder)/) && has(text, /(stuk|einde|laatste)/) && draft.timecode != null) {
    next = { ...next, timecodeEnd: draft.timecode };
  }
  if (has(text, /(ondertitel|subtitle)/)) next = { ...next, lastTextTarget: "subtitle" };
  if (has(text, /(deze zin|gesproken zin|spraak)/)) next = { ...next, lastTextTarget: "spoken" };
  return next;
}

export function planLocalEdit(draft: CustomerDraft, instruction: string, media: CustomerMediaFacts): LocalEditPlan {
  const text = `${instruction}\n${draft.prompt}`.toLocaleLowerCase("nl");
  const changes: LocalEditChange[] = [];
  const questions: string[] = [];
  const subtitleWanted = has(text, /(ondertitel|subtitle)/) || draft.subtitle.trim() !== draft.baselineSubtitle.trim();
  const musicWanted = has(text, /(muziek|music)/) && has(text, /(zachter|softer|quieter|harder|volume)/);
  const websiteWanted = has(text, /(website|webadres)/) || Boolean(draft.website.trim());
  const spokenChanged = draft.spoken.trim() !== draft.baselineSpoken.trim() || has(text, /(deze zin moet anders|gesproken zin|nieuwe stem|opnieuw inspreken)/);
  if (subtitleWanted) {
    if (!draft.subtitle.trim()) questions.push("Welke ondertiteling moet erop?");
    changes.push({
      id: "subtitle",
      label: media.bakedText
        ? "Een nieuwe ondertitel kan erbij. Ingebakken tekst kan niet worden weggehaald."
        : "De ondertiteling wordt opnieuw gezet. De stem blijft de bestaande opname.",
      local: true,
      providerWork: null,
      hc: 0,
    });
  }
  if (musicWanted) {
    if (!media.separateAudio || !media.hasMusicStem) {
      changes.push({
        id: "music",
        label: "De muziek zit in één gemengde audiotrack. Het volume van die losse muziek kan niet apart.",
        local: false,
        providerWork: null,
        hc: null,
      });
    } else {
      changes.push({
        id: "music",
        label: "De bestaande muziek wordt zachter gezet. Er wordt geen nieuwe track besteld.",
        local: true,
        providerWork: null,
        hc: 0,
      });
    }
  }
  if (websiteWanted) {
    if (!draft.website.trim()) questions.push("Welke website moet aan het einde?");
    changes.push({
      id: "website",
      label: "Je website komt op het einde, op de bestaande beelden.",
      local: true,
      providerWork: null,
      hc: 0,
    });
  }
  if (spokenChanged) {
    changes.push({
      id: "spoken",
      label: "Een andere gesproken zin vraagt nieuwe spraak en lipsync. Die aanvraag is voorbereid en wordt niet uitgevoerd.",
      local: false,
      providerWork: "voice_and_lipsync",
      hc: null,
    });
  }
  const localChanges = changes.filter((change) => change.local);
  const missingAnswer = questions.length > 0;
  const executable = media.hasPicture && localChanges.length > 0 && !missingAnswer;
  const blockedReason = !media.hasPicture
    ? "Er is geen videobestand om te bewerken."
    : missingAnswer
      ? questions[0] ?? null
      : localChanges.length === 0
        ? "De muziek is niet als aparte bron beschikbaar."
        : null;
  return {
    changes,
    keep: KEEP,
    questions,
    summary: changes.map((change) => change.label).join(" "),
    spokenRequiresGeneration: spokenChanged,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    reusable: ["beeld", "stemopname", "muziek", "personages", "locatie"],
    executable,
    blockedReason,
  };
}

export function revisionIdempotencyKey(input: {
  projectId: string;
  versionId: string | null;
  subtitle: string;
  musicVolume: number;
  website: string;
  studioCredit: boolean;
  timecode: number | null;
  timecodeEnd: number | null;
  textSize: number;
  textY: number;
  onscreen?: string;
  logo?: boolean;
  cues?: string;
  logoSide?: string;
}): string {
  const raw = [
    input.projectId,
    input.versionId ?? "",
    input.subtitle.trim(),
    input.musicVolume.toFixed(2),
    input.website.trim().toLowerCase(),
    input.studioCredit ? "credit" : "clean",
    input.timecode ?? "",
    input.timecodeEnd ?? "",
    input.textSize,
    input.textY.toFixed(2),
  ];
  if (input.onscreen?.trim()) raw.push(`onscreen:${input.onscreen.trim()}`);
  if (input.logo) raw.push("logo");
  if (input.cues?.trim()) raw.push(`cues:${input.cues.trim()}`);
  if (input.logoSide) raw.push(`logo-side:${input.logoSide}`);
  const body = raw.join("|");
  let hash = 5381;
  for (let index = 0; index < body.length; index += 1) {
    hash = ((hash << 5) + hash) ^ body.charCodeAt(index);
  }
  return `local-${(hash >>> 0).toString(16)}-${body.length}`;
}
