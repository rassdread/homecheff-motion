/** One draft per project and version. A new production does not share text with a selected video. */

export const STUDIO_SELECTION_KEY = "hc-studio-selection";
export const STUDIO_FEED_SCROLL_KEY = "hc-studio-feed-scroll";

export type TextTarget = "spoken" | "subtitle" | "onscreen";

export type CustomerDraft = {
  projectId: string | null;
  versionId: string | null;
  versionNumber: number | null;
  prompt: string;
  timecode: number | null;
  timecodeEnd: number | null;
  spoken: string;
  subtitle: string;
  onscreen: string;
  font: string;
  textSize: number;
  textColor: string;
  textX: number;
  textY: number;
  musicVolume: number;
  appliedPrompt: string;
  voiceVolume: number;
  ambienceVolume: number;
  website: string;
  endCard: string;
  logo: string;
  studioCredit: boolean;
  followCta: boolean;
  followCtaText: string;
  lastTextTarget: TextTarget | null;
  baselineSpoken: string;
  baselineSubtitle: string;
  notes: Record<string, string>;
  pinned: string[];
};

export function emptyDraft(projectId: string | null = null, versionId: string | null = null, versionNumber: number | null = null): CustomerDraft {
  return {
    projectId,
    versionId,
    versionNumber,
    prompt: "",
    timecode: null,
    timecodeEnd: null,
    spoken: "",
    subtitle: "",
    onscreen: "",
    font: "Arial",
    textSize: 4,
    textColor: "white",
    textX: 0.5,
    textY: 0.82,
    musicVolume: 1,
    appliedPrompt: "",
    voiceVolume: 1,
    ambienceVolume: 1,
    website: "",
    endCard: "",
    logo: "",
    studioCredit: true,
    followCta: false,
    followCtaText: "Volg ons voor meer afleveringen!",
    lastTextTarget: null,
    baselineSpoken: "",
    baselineSubtitle: "",
    notes: {},
    pinned: [],
  };
}

export function draftKey(projectId: string | null, versionId: string | null, sessionId?: string | null): string {
  if (!projectId) return `hc-studio-draft:session:${sessionId ?? "pending"}:${versionId ?? "latest"}`;
  return `hc-studio-draft:${projectId}:${versionId ?? "latest"}`;
}

export function parseDraft(raw: string | null, projectId: string | null, versionId: string | null, versionNumber: number | null): CustomerDraft {
  const blank = emptyDraft(projectId, versionId, versionNumber);
  if (!raw) return blank;
  try {
    const parsed = JSON.parse(raw) as Partial<CustomerDraft>;
    if (parsed.projectId !== projectId) return blank;
    const numberOr = (value: unknown, fallback: number, min: number, max: number) => {
      const parsedNumber = typeof value === "number" ? value : fallback;
      return Math.min(max, Math.max(min, parsedNumber));
    };
    return {
      ...blank,
      prompt: typeof parsed.prompt === "string" ? parsed.prompt : "",
      timecode: typeof parsed.timecode === "number" ? parsed.timecode : null,
      timecodeEnd: typeof parsed.timecodeEnd === "number" ? parsed.timecodeEnd : null,
      spoken: typeof parsed.spoken === "string" ? parsed.spoken : "",
      subtitle: typeof parsed.subtitle === "string" ? parsed.subtitle : "",
      onscreen: typeof parsed.onscreen === "string" ? parsed.onscreen : "",
      font: typeof parsed.font === "string" && parsed.font.trim() ? parsed.font : blank.font,
      textSize: numberOr(parsed.textSize, blank.textSize, 1, 8),
      textColor: typeof parsed.textColor === "string" && parsed.textColor.trim() ? parsed.textColor : blank.textColor,
      textX: numberOr(parsed.textX, blank.textX, 0, 1),
      textY: numberOr(parsed.textY, blank.textY, 0, 1),
      musicVolume: numberOr(parsed.musicVolume, blank.musicVolume, 0, 1),
      appliedPrompt: typeof parsed.appliedPrompt === "string" ? parsed.appliedPrompt : "",
      voiceVolume: numberOr(parsed.voiceVolume, blank.voiceVolume, 0, 1),
      ambienceVolume: numberOr(parsed.ambienceVolume, blank.ambienceVolume, 0, 1),
      website: typeof parsed.website === "string" ? parsed.website : "",
      endCard: typeof parsed.endCard === "string" ? parsed.endCard : "",
      logo: typeof parsed.logo === "string" ? parsed.logo : "",
      studioCredit: typeof parsed.studioCredit === "boolean" ? parsed.studioCredit : true,
      followCta: typeof parsed.followCta === "boolean" ? parsed.followCta : blank.followCta,
      followCtaText: typeof parsed.followCtaText === "string" && parsed.followCtaText.trim() ? parsed.followCtaText : blank.followCtaText,
      lastTextTarget: parsed.lastTextTarget === "spoken" || parsed.lastTextTarget === "subtitle" || parsed.lastTextTarget === "onscreen" ? parsed.lastTextTarget : null,
      baselineSpoken: typeof parsed.baselineSpoken === "string" ? parsed.baselineSpoken : "",
      baselineSubtitle: typeof parsed.baselineSubtitle === "string" ? parsed.baselineSubtitle : "",
      notes: parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {},
      pinned: Array.isArray(parsed.pinned) ? parsed.pinned.filter((item) => typeof item === "string") : [],
    };
  } catch {
    return blank;
  }
}

/** The spoken line no longer matches the take that is actually playing. */
export function recordedSpeechDrift(spoken: string, recorded: string): boolean {
  const next = spoken.trim().toLocaleLowerCase("nl");
  const take = recorded.trim().toLocaleLowerCase("nl");
  return next.length > 0 && take.length > 0 && next !== take;
}

/** The line that belongs to the voice file, not the line written into a later picture export. */
export function voiceTakeLine(input: {
  recordedSpoken: string;
  voiceMtimeMs: number | null;
  versions: Array<{ spoken: string; createdAtMs: number }>;
}): string {
  const stored = input.recordedSpoken.trim();
  if (stored) return stored;
  if (input.voiceMtimeMs == null) return "";
  const beforeTake = input.versions
    .filter((version) => version.spoken.trim().length > 0 && version.createdAtMs <= input.voiceMtimeMs! + 5000)
    .sort((left, right) => right.createdAtMs - left.createdAtMs);
  return beforeTake[0]?.spoken.trim() ?? "";
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function composeCustomerMessage(input: {
  title: string | null;
  versionNumber: number | null;
  prompt: string;
  timecode: number | null;
  spoken: string;
  subtitle: string;
  onscreen: string;
  website?: string;
  notes: Record<string, string>;
}): string {
  const lines: string[] = [];
  if (input.title) lines.push(`Project: ${input.title}`);
  if (input.versionNumber != null) lines.push(`Versie: ${input.versionNumber}`);
  if (input.timecode != null) lines.push(`Tijdcode: ${formatClock(input.timecode)}`);
  if (input.spoken.trim()) lines.push(`Gesproken tekst: ${input.spoken.trim()}`);
  if (input.subtitle.trim()) lines.push(`Ondertiteling: ${input.subtitle.trim()}`);
  if (input.onscreen.trim()) lines.push(`Tekst in beeld: ${input.onscreen.trim()}`);
  if (input.website?.trim()) lines.push(`Website: ${input.website.trim()}`);
  for (const [key, value] of Object.entries(input.notes)) {
    if (value.trim()) lines.push(`${key}: ${value.trim()}`);
  }
  if (input.prompt.trim()) lines.push(input.prompt.trim());
  return lines.join("\n");
}

function productionSignature(value: CustomerDraft): string {
  return JSON.stringify({ ...value, prompt: "" });
}

/** Undo the last change to the video. Typing in the chat does not count. */
export function undoProductionDraft(stack: CustomerDraft[], current: CustomerDraft): { stack: CustomerDraft[]; current: CustomerDraft; redo: CustomerDraft[] } | null {
  const nextStack = [...stack];
  const redo: CustomerDraft[] = [];
  let cursor = current;
  while (nextStack.length > 0) {
    const previous = nextStack.pop();
    if (!previous) break;
    redo.push(cursor);
    cursor = previous;
    if (productionSignature(previous) !== productionSignature(current)) {
      return { stack: nextStack, current: previous, redo };
    }
  }
  return null;
}
