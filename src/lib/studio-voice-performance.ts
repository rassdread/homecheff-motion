/**
 * Turns director intent into instructions the selected model documents.
 * Subtitle text stays free of those instructions. Nothing here claims the
 * model will actually perform the direction.
 */

import type { KnownTtsModel } from "@/lib/elevenlabs-voice";

export type VoicePerformanceMark = {
  kind: "model_instruction" | "unsupported" | "unguaranteed";
  control: string;
  detail: string;
};

export type VoicePerformance = {
  spokenText: string;
  requestText: string;
  marks: VoicePerformanceMark[];
};

const TAG_BY_EMOTION: Record<string, string> = {
  whisper: "[whispers]",
  fluister: "[whispers]",
  sarcastic: "[sarcastic]",
  sarcasme: "[sarcastic]",
  excited: "[excited]",
  enthousiast: "[excited]",
  laugh: "[laughs]",
  lach: "[laughs]",
};

function emotionTag(emotion: string | null | undefined): string | null {
  const key = emotion?.trim().toLowerCase() ?? "";
  if (!key) return null;
  for (const [name, tag] of Object.entries(TAG_BY_EMOTION)) {
    if (key.includes(name)) return tag;
  }
  return null;
}

function punchline(text: string): { nl: boolean; en: boolean } {
  return {
    nl: /GROWN,\s*mon ami\.\s*Niet blowen!/i.test(text),
    en: /GROWN,\s*mon ami\.\s*Not BLOWN!/i.test(text),
  };
}

export function applyVoicePerformance(input: {
  spokenText: string;
  modelId: KnownTtsModel;
  emotion?: string | null;
  /** Replaces a spelling in the provider request only. Visible text is untouched. */
  pronunciations?: Array<{ spoken: string; audible: string }>;
}): VoicePerformance {
  const spokenText = input.spokenText;
  const marks: VoicePerformanceMark[] = [];
  const tags = input.modelId !== "eleven_multilingual_v2";
  let requestText = spokenText;
  const line = punchline(spokenText);

  if (line.nl || line.en) {
    const tail = line.nl ? "Niet blowen!" : "Not BLOWN!";
    if (tags) {
      requestText = spokenText.replace(
        line.nl ? /GROWN,\s*mon ami\.\s*Niet blowen!/i : /GROWN,\s*mon ami\.\s*Not BLOWN!/i,
        `GROWN, mon ami… [sarcastic] ${tail}`
      );
      marks.push(
        { kind: "unguaranteed", control: "emphasis", detail: "GROWN stays capitalized. v4 documents capitalization as emphasis." },
        { kind: "model_instruction", control: "pause", detail: "An ellipsis stands in for the comic pause. The 280 ms mark is not a provider value." },
        { kind: "unguaranteed", control: "dry", detail: "[sarcastic] is the documented tag closest to a dry reading." },
        { kind: "unsupported", control: "relativeSpeed", detail: "A single request has no per-phrase speed. The line is not split into extra paid requests." }
      );
    } else {
      requestText = spokenText.replace(
        line.nl ? /GROWN,\s*mon ami\.\s*Niet blowen!/i : /GROWN,\s*mon ami\.\s*Not BLOWN!/i,
        `GROWN, mon ami. <break time="0.3s" /> ${tail}`
      );
      marks.push(
        { kind: "model_instruction", control: "pause", detail: "v2 documents an SSML break. 0.3s is a short break, not the creative 280 ms value." },
        { kind: "unsupported", control: "relativeSpeed", detail: "v2 speed is one setting for the whole line, from 0.7 to 1.2. Local tempo is not sent." },
        { kind: "unsupported", control: "dry", detail: "v2 has no audio tag for a dry reading, so none is written into the line." }
      );
    }
  }

  for (const item of input.pronunciations ?? []) {
    const spoken = item.spoken.trim();
    const audible = item.audible.trim();
    if (!spoken || !audible || spoken === audible || !requestText.includes(spoken)) continue;
    requestText = requestText.split(spoken).join(audible);
    marks.push({
      kind: "unguaranteed",
      control: "pronunciation",
      detail: `The request spells “${audible}” where the visible line keeps “${spoken}”. The spelling does not prove the recording.`,
    });
  }

  const tag = emotionTag(input.emotion);
  if (tag && !requestText.includes(tag)) {
    if (tags) {
      requestText = `${tag} ${requestText}`;
      marks.push({
        kind: "unguaranteed",
        control: "emotion",
        detail: `${tag} is a documented delivery tag. The model may still miss it.`,
      });
    } else {
      marks.push({
        kind: "unsupported",
        control: "emotion",
        detail: "v2 does not keep audio tags, so the emotion is not written into the spoken line.",
      });
    }
  } else if (input.emotion?.trim() && !tag) {
    marks.push({
      kind: "unsupported",
      control: "emotion",
      detail: "This emotion has no documented audio tag, so it is not added as words.",
    });
  }

  return { spokenText, requestText, marks };
}
