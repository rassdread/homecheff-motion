/**
 * Live shot plan for the customer production route.
 * Episode 3 uses the approved O DENNENBOOM storyboard. Other requests use the spoken lines.
 */

import { episode3Bindings, episode3SfxCues, episode3Storyboard, isEpisode3Title, EPISODE_3_TITLE } from "@/lib/studio-episode-3-kerstballen";
import { spokenTextForbidden } from "@/lib/studio-live-production-gate";
import { bindingPrompt, type CharacterActionBinding } from "@/lib/studio-character-action-binding";
import { parseEventSoundInstruction, type EventSfxCue } from "@/lib/studio-event-sfx";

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
  binding?: CharacterActionBinding;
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
  sfxCues?: EventSfxCue[];
} {
  if (isEpisode3Request(input.messages, input.title)) {
    const board = episode3Storyboard();
    const bindings = episode3Bindings();
    const chatSfx = parseEventSoundInstruction(input.messages.join("\n"), episode3SfxCues());
    const shots = board.scenes.map((scene) => {
      const speech = scene.dialogue?.includes(":") ? scene.dialogue.slice(scene.dialogue.indexOf(":") + 1).trim() : scene.dialogue;
      const speaker = scene.dialogue?.includes(":") ? scene.dialogue.slice(0, scene.dialogue.indexOf(":")).trim() : null;
      const offScreen = speaker === "Emma" || scene.characters.length === 0;
      const binding = bindings[scene.id];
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
        binding,
        prompt: [
          "Vertical 9:16 cinematic still in the established HomeCheff stylized 3D series look, warm Christmas atmosphere in Rasta's recognizable home.",
          "The Christmas tree is a large decorated houseplant with characteristic palmate serrated finger-like leaflets, natural branching, warm lights and exactly five real recognizable oliebollen hanging from small ribbons.",
          "The oliebollen must look like fried dough balls with powdered sugar, not brown Christmas baubles. No pine tree. No generic Christmas tree.",
          scene.camera,
          scene.action,
          scene.expression,
          scene.environment,
          binding ? bindingPrompt(binding) : "",
          scene.characters.includes("CHEFF")
            ? "CHEFF must be the established HomeCheff CHEFF mascot: white chef hat, green apron, stylized series character. Not a photoreal human. Not Sergio."
            : "",
          scene.id === "ep3-cheff-bag"
            ? "Critical staging: no paper bag on the table. A hand from above holds the new paper bag of oliebollen up in the air. CHEFF looks upward at that raised bag with renewed interest. Powdered sugar remains around CHEFF's mouth and on the green apron. Eyes open. Not sleepy."
            : "",
          scene.characters.includes("Rasta")
            ? "Rasta must keep the established dreadlocks, green shirt and dry relaxed expression. No extra hair accessories. Rasta is not eating."
            : "",
          scene.characters.includes("DESIGNER")
            ? "DESIGNER must keep the established beret, navy outfit and natural surprise. No extra dialogue text."
            : "",
          scene.characters.includes("Sergio")
            ? "Sergio must keep his established identity, natural Rotterdam presence, dry subtle smile. He is not eating, not chewing, mouth empty, eyes open, no powdered sugar, no chef hat and no green apron. No exaggerated acting, no repeating blink cycle."
            : "",
          scene.characters.length ? `Characters: ${scene.characters.join(", ")}.` : "No person on screen. Product and stall only. No eating mouth during the commercial voice-over. No pine tree decorated with oliebollen. No split-screen.",
          "Single continuous photograph, not a comic strip, not a collage, not a three-panel layout.",
          scene.dialogue ? `Spoken line: ${scene.dialogue}.` : "No spoken dialogue in this shot. Mouths stay closed except CHEFF may still be chewing with a full mouth.",
          "Keep identity, clothing and hair consistent. No extra hair accessories. No text overlay. No repeating motion loop.",
        ].filter(Boolean).join(" "),
      };
    });
    return { title: EPISODE_3_TITLE, catalogPriced: false, shots, sfxCues: chatSfx?.cues ?? episode3SfxCues() };
  }
  const text = input.messages.join(" ").trim() || "Korte verticale video";
  const chatSfx = parseEventSoundInstruction(text, []);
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
    sfxCues: chatSfx?.cues,
  };
}
