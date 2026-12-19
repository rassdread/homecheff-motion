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
          "Vertical 9:16 cinematic still in the established HomeCheff stylized 3D series look, warm Christmas atmosphere in Rasta's recognizable home.",
          "Keep the same large decorated plant from the opening shot, with lights and exactly five real recognizable oliebollen hanging as ornaments.",
          "The oliebollen must look like fried dough balls with powdered sugar, not brown Christmas baubles.",
          scene.camera,
          scene.action,
          scene.expression,
          scene.characters.includes("CHEFF")
            ? "CHEFF must be the established HomeCheff CHEFF mascot: white chef hat, green apron, stylized series character. Not a photoreal human."
            : "",
          scene.characters.includes("Rasta")
            ? "Rasta must keep the established dreadlocks, green shirt and dry relaxed expression. No extra hair accessories."
            : "",
          scene.characters.includes("DESIGNER")
            ? "DESIGNER must keep the established beret, navy outfit and natural surprise. No extra dialogue text."
            : "",
          scene.characters.includes("Sergio")
            ? "Sergio must keep his established identity, natural Rotterdam presence, dry subtle smile. No exaggerated acting, no repeating blink cycle."
            : "",
          scene.characters.length ? `Characters: ${scene.characters.join(", ")}.` : "No person on screen. Product and stall only. No eating mouth during the commercial voice-over.",
          scene.dialogue ? `Spoken line: ${scene.dialogue}.` : "No spoken dialogue in this shot. Mouths stay closed.",
          "Keep identity, clothing and hair consistent. No extra hair accessories. No text overlay. No repeating motion loop.",
        ].filter(Boolean).join(" "),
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
