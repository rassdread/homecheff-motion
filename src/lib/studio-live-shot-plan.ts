/**
 * Live shot plan for the customer production route.
 * Episode 3 uses the approved O DENNENBOOM storyboard. Other requests use the spoken lines.
 */

import { episode3Storyboard, isEpisode3Title, EPISODE_3_TITLE } from "@/lib/studio-episode-3-kerstballen";
import { spokenTextForbidden } from "@/lib/studio-live-production-gate";

export type LiveShot = {
  id: string;
  seconds: number;
  speaker: string | null;
  speech: string | null;
  subtitle: string | null;
  lipsync: boolean;
  offScreen: boolean;
  prompt: string;
  characters: string[];
};

export function isEpisode3Request(messages: string[], title?: string | null): boolean {
  if (isEpisode3Title(title)) return true;
  const text = messages.join("\n").toLocaleLowerCase("nl");
  return /o dennenboom|dennenboom|kerstballen|er hingen er twintig|gisteren wel/.test(text);
}

function clampSeconds(value: number): number {
  return Math.min(16, Math.max(1, Math.round(value)));
}

export function planLiveShots(input: { messages: string[]; title?: string | null }): {
  title: string;
  catalogPriced: boolean;
  shots: LiveShot[];
} {
  if (isEpisode3Request(input.messages, input.title)) {
    const board = episode3Storyboard();
    const shots = board.scenes.map((scene) => {
      const speech = scene.dialogue?.includes(":") ? scene.dialogue.slice(scene.dialogue.indexOf(":") + 1).trim() : scene.dialogue;
      const speaker = scene.dialogue?.includes(":") ? scene.dialogue.slice(0, scene.dialogue.indexOf(":")).trim() : null;
      const offScreen = speaker === "Emma" || scene.characters.length === 0;
      if (speech && spokenTextForbidden(speech)) throw new Error("FORBIDDEN_SPOKEN_WORD");
      if (scene.subtitle && spokenTextForbidden(scene.subtitle)) throw new Error("FORBIDDEN_SUBTITLE_WORD");
      return {
        id: scene.id,
        seconds: clampSeconds(scene.end - scene.start),
        speaker,
        speech: speech || null,
        subtitle: scene.subtitle,
        lipsync: Boolean(speech) && !offScreen,
        offScreen,
        characters: scene.characters,
        prompt: [
          "Vertical 9:16 photoreal cinematic still, warm Christmas atmosphere in Rasta's recognizable home.",
          "A large decorated Christmas tree plant with lights and exactly five real recognizable oliebollen hanging as ornaments.",
          "The oliebollen must look like fried dough balls with powdered sugar, not brown Christmas baubles.",
          scene.camera,
          scene.action,
          scene.expression,
          scene.characters.length ? `Characters: ${scene.characters.join(", ")}.` : "No speaking character on screen.",
          "Keep identity, clothing and hair consistent. No extra hair accessories. No text overlay.",
        ].join(" "),
      };
    });
    return { title: EPISODE_3_TITLE, catalogPriced: false, shots };
  }
  const text = input.messages.join(" ").trim() || "Korte verticale video";
  return {
    title: text.slice(0, 80),
    catalogPriced: false,
    shots: [{
      id: "shot-1",
      seconds: 5,
      speaker: null,
      speech: null,
      subtitle: null,
      lipsync: false,
      offScreen: true,
      characters: [],
      prompt: `Vertical 9:16 commercial still. ${text}. No invented logos.`,
    }],
  };
}
