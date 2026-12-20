/**
 * Event-bound sound effects for the live Studio timeline.
 * A sound change stays on the audio layers and does not start a new picture generation.
 */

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
  family: "christmas_bell" | "reggae_drumfill" | "chew" | "custom";
  pitch: "high" | "mid" | "low";
  afterSpeech: boolean;
  offsetSeconds: number;
  durationSeconds: number;
  volume: number;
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
  volume: 0.42,
};

const BELL_LOW: Omit<EventSfxCue, "id" | "shotId" | "offsetSeconds"> = {
  kind: "reveal",
  label: "Lagere kerstbel",
  family: "christmas_bell",
  pitch: "low",
  afterSpeech: true,
  durationSeconds: 1.4,
  volume: 0.4,
};

const DRUMFILL: Omit<EventSfxCue, "id" | "shotId" | "offsetSeconds"> = {
  kind: "visual_joke",
  label: "Korte reggae-drumfill",
  family: "reggae_drumfill",
  pitch: "mid",
  afterSpeech: true,
  durationSeconds: 0.85,
  volume: 0.38,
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
      volume: 0.22,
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
  );
}

export function parseEventSoundInstruction(message: string, existing: EventSfxCue[] = []): EventSoundEdit | null {
  const text = message.toLocaleLowerCase("nl");
  const cues = existing.map((cue) => ({ ...cue }));
  let changed = false;
  let musicReturn = false;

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
