/**
 * A customer sentence changes one audio control.
 * The script is supplied by the caller. This file has no episode of its own.
 */

import { parseEventSoundInstruction } from "@/lib/studio-event-sfx";

export type EditableLine = {
  id: string;
  speaker: string;
  voiceName?: string;
  text: string;
  costUsd: number;
  gender?: "female" | "male";
};

export type AudioEditContext = {
  lines?: EditableLine[];
  sounds?: string[];
  selectedSpeaker?: string;
  selectedLineId?: string;
  cast?: string[];
  roles?: { name: string; aliases: string[] }[];
};

export type AudioEdit = {
  local: boolean;
  summary: string;
  setting: string;
  value: string;
  costUsd: number;
  target: string;
  lineId?: string;
  question?: string;
};

function linesOf(context: AudioEditContext | undefined, speaker: string): EditableLine[] {
  return (context?.lines ?? []).filter((line) => line.speaker.toLocaleLowerCase("nl") === speaker.toLocaleLowerCase("nl") || line.voiceName?.toLocaleLowerCase("nl") === speaker.toLocaleLowerCase("nl"));
}

function uniqueLine(matches: EditableLine[]): EditableLine | "ask" | null {
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return "ask";
  return null;
}

function amount(text: string): string {
  if (/veel/.test(text)) return "veel";
  if (/iets|wat /.test(text)) return "iets";
  return "normaal";
}

export function interpretAudioEdit(message: string, context?: AudioEditContext): AudioEdit | null {
  const text = message.toLocaleLowerCase("nl").replace(/[?.!]/g, "");
  const lines = context?.lines ?? [];
  const eventSound = parseEventSoundInstruction(message, []);
  if (eventSound) {
    return { local: true, summary: eventSound.summary, setting: "sfxCue", value: eventSound.cues.map((cue) => cue.label).join(", "), costUsd: 0, target: "geluidseffect" };
  }
  if (/gesproken tekst hetzelfde|laat de tekst hetzelfde/.test(text)) {
    return { local: true, summary: "De gesproken tekst blijft staan. Er is niets besteld.", setting: "spoken", value: "ongewijzigd", costUsd: 0, target: "tekst" };
  }
  if (/(alleen de muziek|alleen muziek)/.test(text) && /(terug|terugzetten)/.test(text)) {
    return { local: true, summary: "Alleen de muziek gaat terug. De rest blijft staan.", setting: "musicVolume", value: "terug", costUsd: 0, target: "muziek" };
  }
  const sound = (["hakken", "water", "gieter", "muziek", "deur", "voetstappen", "vogels"] as const).find((item) => text.includes(item));
  const louder = /hoor ik bijna niet|nauwelijks|hoor ik niet/.test(text) || (/harder/.test(text) && !/te hard/.test(text));
  const softer = /te hard|te luid|zachter/.test(text);
  const mute = /dempen|demp\b/.test(text);
  const restore = /terugzetten|weer terug/.test(text);
  const earlierStart = /eerder beginnen/.test(text);
  const laterStart = /later beginnen/.test(text);
  const earlierStop = /eerder stop/.test(text);
  const shorter = /\bkortere?\b/.test(text);
  const longer = /\blanger\b/.test(text);
  const fadeIn = /geleidelijk/.test(text) && /opkom/.test(text);
  const fadeOut = /geleidelijk/.test(text) && /verdwijn/.test(text);
  const stopWord = text.match(/stop(?:pen)? (?:bij|op) (?:het woord )?([a-z0-9]+)/);
  if (sound && (louder || softer || mute || restore || earlierStart || laterStart || earlierStop || shorter || longer || fadeIn || fadeOut || stopWord)) {
    const change = mute ? "dempen"
      : restore ? "terug"
        : fadeIn ? "opkomen"
          : fadeOut ? "verdwijnen"
            : earlierStart ? "eerder beginnen"
              : laterStart ? "later beginnen"
                : earlierStop ? "eerder stoppen"
                  : shorter ? "korter"
                    : longer ? "langer"
                      : stopWord ? `stop bij ${stopWord[1]}`
                        : softer ? `zachter ${amount(text)}`
                          : `harder ${amount(text)}`;
    return {
      local: true,
      summary: `Alleen ${sound} wordt ${change}. Er komt geen nieuwe opname.`,
      setting: sound === "muziek" ? "musicVolume" : "sfxVolume",
      value: `${sound} ${change}`,
      costUsd: 0,
      target: sound,
    };
  }
  if (/stilte|pauze/.test(text) && (longer || shorter)) {
    const match = lines.filter((line) => {
      const sample = line.text.toLocaleLowerCase("nl").replace(/[?.!,…]/g, " ").replace(/\s+/g, " ").trim();
      return sample.length > 2 && text.includes(sample);
    });
    const chosen = uniqueLine(match);
    return {
      local: true,
      summary: "Alleen die pauze verandert. Er komt geen nieuwe stem.",
      setting: "pause",
      value: longer ? "langer" : "korter",
      costUsd: 0,
      target: "pauze",
      lineId: chosen && chosen !== "ask" ? chosen.id : undefined,
      question: chosen === "ask" ? "Na welke zin moet de pauze veranderen?" : undefined,
    };
  }
  const word = text.match(/verander(?:\s+alleen)?(?:\s+het\s+woord)?\s+(\S+)\s+in\s+(\S+)/);
  if (word) {
    const from = word[1];
    const hits = lines.filter((line) => line.text.toLocaleLowerCase("nl").includes(from));
    const chosen = uniqueLine(hits);
    if (!lines.length || chosen === "ask" || !chosen) {
      return {
        local: false,
        summary: "Er is niets besteld.",
        setting: "spoken",
        value: `${from} → ${word[2]}`,
        costUsd: 0,
        target: "tekst",
        question: "In welke zin staat dat woord?",
      };
    }
    return {
      local: false,
      summary: `Alleen het woord ${from} in die ene zin wordt ${word[2]}. Er is niets besteld.`,
      setting: "spoken",
      value: `${from} → ${word[2]}`,
      costUsd: chosen.costUsd,
      target: chosen.speaker,
      lineId: chosen.id,
    };
  }
  const secondHer = /tweede zin van haar/.test(text);
  if (secondHer || /speelser|verleidelijker|verbaasder|rustiger/.test(text)) {
    let pool = lines;
    const named = lines.map((line) => line.speaker).find((speaker) => text.includes(speaker.toLocaleLowerCase("nl")));
    const namedVoice = lines.map((line) => line.voiceName ?? "").find((voice) => voice && text.includes(voice.toLocaleLowerCase("nl")));
    if (secondHer) pool = lines.filter((line) => line.gender === "female");
    else if (named) pool = linesOf(context, named);
    else if (namedVoice) pool = lines.filter((line) => line.voiceName?.toLocaleLowerCase("nl") === namedVoice.toLocaleLowerCase("nl"));
    else if (/mijn/.test(text) && context?.selectedSpeaker) pool = linesOf(context, context.selectedSpeaker);
    else if (context?.selectedLineId) pool = lines.filter((line) => line.id === context.selectedLineId);
    const surprise = /verbaasd/.test(text) ? pool.filter((line) => /\b[A-Z]{3,}\b/.test(line.text)) : [];
    const chosen = secondHer ? pool[1] : surprise.length === 1 ? surprise[0] : /laatste/.test(text) ? pool[pool.length - 1] : uniqueLine(pool);
    if (!chosen || chosen === "ask") {
      return { local: false, summary: "Er is niets besteld.", setting: "spoken", value: "nieuwe uitvoering", costUsd: 0, target: "stem", question: "Welke zin bedoel je?" };
    }
    return {
      local: false,
      summary: "Alleen die ene zin wordt opnieuw voorbereid. Er is niets besteld.",
      setting: "spoken",
      value: `${chosen.id}, nieuwe uitvoering`,
      costUsd: chosen.costUsd,
      target: chosen.speaker,
      lineId: chosen.id,
    };
  }
  if (/mijn stem/.test(text) && (louder || softer)) {
    return {
      local: true,
      summary: "Alleen het volume van die stem verandert. Er komt geen nieuwe opname.",
      setting: "voiceVolume",
      value: softer ? "zachter" : "harder",
      costUsd: 0,
      target: context?.selectedSpeaker ?? "stem",
      lineId: context?.selectedLineId,
    };
  }
  return null;
}
