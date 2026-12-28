/**
 * Event-bound sound effects for the live Studio timeline.
 * A sound change stays on the audio layers and does not start a new picture generation.
 */

import { affiliateFloorContacts, isFootstepBedCue, replaceFootstepBedsWithContacts } from "@/lib/studio-contact-sfx";

export type EventSfxKind =
  | "reveal"
  | "reaction"
  | "surprise"
  | "comic_pause"
  | "product"
  | "scene_change"
  | "movement"
  | "visual_joke";

export type EventSfxCue = {
  id: string;
  kind: EventSfxKind;
  shotId: string;
  label: string;
  family: "christmas_bell" | "reggae_drumfill" | "chew" | "whoosh" | "custom" | "footstep";
  pitch: "high" | "mid" | "low";
  afterSpeech: boolean;
  offsetSeconds: number;
  durationSeconds: number;
  volume: number;
  pan?: number;
  url?: string | null;
};

export type EventSoundEdit = {
  local: true;
  pictureRegen: false;
  summary: string;
  cues: EventSfxCue[];
  musicReturn: boolean;
};

const BELL_HIGH: Omit<EventSfxCue, "id" | "shotId" | "offsetSeconds"> = {
  kind: "reveal",
  label: "Hoge kerstbel",
  family: "christmas_bell",
  pitch: "high",
  afterSpeech: true,
  durationSeconds: 1.1,
  volume: 0.78,
};

const BELL_LOW: Omit<EventSfxCue, "id" | "shotId" | "offsetSeconds"> = {
  kind: "reveal",
  label: "Lagere kerstbel",
  family: "christmas_bell",
  pitch: "low",
  afterSpeech: true,
  durationSeconds: 1.4,
  volume: 0.74,
};

const DRUMFILL: Omit<EventSfxCue, "id" | "shotId" | "offsetSeconds"> = {
  kind: "visual_joke",
  label: "Korte reggae-drumfill",
  family: "reggae_drumfill",
  pitch: "mid",
  afterSpeech: true,
  durationSeconds: 0.85,
  volume: 0.72,
};

export function episode3EventCues(): EventSfxCue[] {
  return [
    { ...BELL_HIGH, id: "ep3-ding", shotId: "ep3-plant", offsetSeconds: 0 },
    { ...BELL_LOW, id: "ep3-dong", shotId: "ep3-oliebollen", offsetSeconds: 0 },
    { ...DRUMFILL, id: "ep3-drumfill", shotId: "ep3-rasta-twenty", offsetSeconds: 0 },
    {
      id: "ep3-chew",
      kind: "reaction",
      shotId: "ep3-cheff",
      label: "Subtiel kauwen",
      family: "chew",
      pitch: "mid",
      afterSpeech: false,
      offsetSeconds: 0.15,
      durationSeconds: 1.6,
      volume: 2.4,
    },
    {
      id: "ep3-bag",
      kind: "movement",
      shotId: "ep3-sergio",
      label: "Zacht zakgeritsel",
      family: "custom",
      pitch: "mid",
      afterSpeech: false,
      offsetSeconds: 0.1,
      durationSeconds: 0.8,
      volume: 3.2,
    },
    {
      id: "ep3-whoosh-out",
      kind: "scene_change",
      shotId: "ep3-bag-closeup",
      label: "Futuristische overgang naar de kraam",
      family: "whoosh",
      pitch: "high",
      afterSpeech: false,
      offsetSeconds: 0.15,
      durationSeconds: 0.55,
      volume: 0.46,
    },
    {
      id: "ep3-whoosh-back",
      kind: "scene_change",
      shotId: "ep3-final-pose",
      label: "Lagere terugkeer naar de woonkamer",
      family: "whoosh",
      pitch: "low",
      afterSpeech: false,
      offsetSeconds: 0,
      durationSeconds: 0.59,
      volume: 0.42,
    },
  ];
}

export function isEventSoundInstruction(message: string): boolean {
  const text = message.toLocaleLowerCase("nl");
  return (
    (/(belletje|kerstbel|ding)/.test(text) && /(ontdekt|ontdekking|boom|plant|ziet)/.test(text))
    || (/(tweede ontdekking|lagere klank|dong|lagere)/.test(text) && /(ontdekking|klank|bel|dong)/.test(text))
    || /(drumfill|drum fill|rimshot|badum)/.test(text)
    || (/(schuldige|betrapt)/.test(text) && /(hoor|geluid|drum)/.test(text))
    || (/muziek/.test(text) && /(terugkomen|daarna weer)/.test(text))
    || (/(bel|dong|geluid|drum|whoosh|overgang)/.test(text) && /(harder|zachter|lager|later|halve seconde)/.test(text))
    || /(whoosh|futuristisch geluid|overgangsgeluid|zelfde overgang)/.test(text)
    || (/(voetstap|voetstappen|footstep)/.test(text) && /(synchron|vloercontact|verwijder|rustig|zachter|looppas|contact)/.test(text))
  );
}

export function parseEventSoundInstruction(message: string, existing: EventSfxCue[] = []): EventSoundEdit | null {
  const text = message.toLocaleLowerCase("nl");
  const cues = existing.map((cue) => ({ ...cue }));
  let changed = false;
  let musicReturn = false;

  if (/(voetstap|voetstappen|footstep)/.test(text) && /(synchron|vloercontact|verwijder|rustig|zachter|looppas|contact)/.test(text)) {
    const affiliate = cues.some((cue) => cue.shotId.startsWith("affiliate-"));
    const next = affiliate
      ? replaceFootstepBedsWithContacts(cues, affiliateFloorContacts()).map((cue) => {
        if (cue.id === "affiliate-energy-charge") return { ...cue, volume: 0.58, url: cue.url ?? null };
        if (cue.id === "affiliate-smoke-burst") return { ...cue, volume: 0.62, url: cue.url ?? null };
        if (cue.family === "whoosh") return { ...cue, volume: Math.max(cue.volume, 0.84), url: null };
        return cue;
      })
      : cues.filter((cue) => !isFootstepBedCue(cue) && cue.family !== "footstep");
    return {
      local: true,
      pictureRegen: false,
      summary: affiliate
        ? "Alleen de geluidslaag verandert. De oude voetstappenbedden zijn vervangen door zachte stappen op het echte vloercontact. Energie en rook blijven op de voorgrond. Beeld en beweging blijven staan."
        : "Alleen de geluidslaag verandert. De oude voetstappenbedden zijn verwijderd. Nieuwe stappen volgen pas na gemeten vloercontact. Beeld en beweging blijven staan.",
      cues: next,
      musicReturn: false,
    };
  }

  if (/(belletje|kerstbel|ding)/.test(text) && /(ontdekt|ontdekking|boom|plant|ziet)/.test(text)) {
    const first = cues.find((cue) => cue.id === "ep3-ding") ?? cues.find((cue) => cue.family === "christmas_bell" && cue.pitch === "high");
    if (first) {
      first.family = "christmas_bell";
      first.pitch = "high";
      first.label = "Hoge kerstbel";
      changed = true;
    } else {
      cues.push({ ...BELL_HIGH, id: "chat-ding", shotId: "reveal-1", offsetSeconds: 0 });
      changed = true;
    }
  }
  if (/(tweede ontdekking|lagere klank|dong|lagere)/.test(text) && /(ontdekking|klank|bel|dong)/.test(text)) {
    const second = cues.find((cue) => cue.id === "ep3-dong") ?? cues.filter((cue) => cue.family === "christmas_bell")[1];
    if (second) {
      second.pitch = "low";
      second.label = "Lagere kerstbel";
      second.durationSeconds = Math.max(second.durationSeconds, 1.3);
      changed = true;
    } else {
      cues.push({ ...BELL_LOW, id: "chat-dong", shotId: "reveal-2", offsetSeconds: 0 });
      changed = true;
    }
  }
  if (/(drumfill|drum fill|rimshot|badum)/.test(text) || (/(schuldige|betrapt)/.test(text) && /(hoor|geluid|drum)/.test(text))) {
    const drum = cues.find((cue) => cue.family === "reggae_drumfill");
    if (drum) {
      drum.label = "Korte reggae-drumfill";
      changed = true;
    } else {
      cues.push({ ...DRUMFILL, id: "chat-drumfill", shotId: "reveal-guilty", offsetSeconds: 0 });
      changed = true;
    }
  }
  if (/muziek/.test(text) && /(terugkomen|daarna weer)/.test(text)) {
    musicReturn = true;
    changed = true;
  }
  if (/(eerste bel|die eerste bel)/.test(text) && /harder/.test(text)) {
    const first = cues.find((cue) => cue.family === "christmas_bell" && cue.pitch === "high") ?? cues[0];
    if (first) {
      first.volume = Math.min(1, first.volume + 0.16);
      changed = true;
    }
  }
  if (/(tweede bel|die tweede bel)/.test(text) && /lager/.test(text)) {
    const second = cues.filter((cue) => cue.family === "christmas_bell")[1] ?? cues.find((cue) => cue.pitch === "low");
    if (second) {
      second.pitch = "low";
      changed = true;
    }
  }
  if (/halve seconde later/.test(text)) {
    const target = cues.find((cue) => cue.family === "reggae_drumfill") ?? cues[cues.length - 1];
    if (target) {
      target.offsetSeconds += 0.5;
      changed = true;
    }
  }
  if (/(whoosh|futuristisch geluid|overgangsgeluid|zelfde overgang)/.test(text)) {
    const outgoing = cues.find((cue) => cue.family === "whoosh" && cue.pitch === "high");
    if (outgoing) {
      if (/zachter/.test(text)) outgoing.volume = Math.max(0.12, outgoing.volume - 0.12);
      if (/harder/.test(text)) outgoing.volume = Math.min(1, outgoing.volume + 0.12);
      changed = true;
    } else {
      cues.push({
        id: "chat-whoosh-out",
        kind: "scene_change",
        shotId: "location-change",
        label: "Futuristische locatieovergang",
        family: "whoosh",
        pitch: "high",
        afterSpeech: false,
        offsetSeconds: 0,
        durationSeconds: 0.55,
        volume: /zachter/.test(text) ? 0.28 : 0.46,
      });
      changed = true;
    }
  }
  if (/na het woord twintig/.test(text) && /(geluid|grappig|drum)/.test(text)) {
    const drum = cues.find((cue) => cue.family === "reggae_drumfill");
    if (drum) {
      drum.afterSpeech = true;
      changed = true;
    } else {
      cues.push({ ...DRUMFILL, id: "chat-drumfill", shotId: "reveal-guilty", offsetSeconds: 0 });
      changed = true;
    }
  }
  if (!changed) return null;
  return {
    local: true,
    pictureRegen: false,
    summary: musicReturn
      ? "Alleen de geluidslagen veranderen. Beeld en beweging blijven staan. De muziek komt daarna terug."
      : "Alleen de geluidseffecten veranderen. Beeld en beweging blijven staan.",
    cues,
    musicReturn,
  };
}

export function soundEditRequiresPictureRegen(edit: EventSoundEdit | null): boolean {
  return Boolean(edit && edit.pictureRegen);
}

export function cueStartSeconds(input: {
  shotStart: number;
  shotSeconds: number;
  speechSeconds: number | null;
  cue: EventSfxCue;
}): number {
  const speechEnd = input.cue.afterSpeech && input.speechSeconds && input.speechSeconds > 0
    ? Math.min(input.shotSeconds - 0.05, input.speechSeconds)
    : 0;
  return Math.max(0, input.shotStart + speechEnd + input.cue.offsetSeconds);
}
