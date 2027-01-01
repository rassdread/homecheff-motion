/**
 * Live shot plan for the customer production route.
 * Episode 3 uses the approved storyboard from dialogue and series identity. Other requests use the spoken lines.
 */

import { episode3Bindings, episode3SfxCues, episode3Storyboard, isEpisode3Title, EPISODE_3_TITLE } from "@/lib/studio-episode-3-kerstballen";
import { spokenTextForbidden } from "@/lib/studio-live-production-gate";
import { bindingPrompt, type CharacterActionBinding } from "@/lib/studio-character-action-binding";
import { parseEventSoundInstruction, type EventSfxCue } from "@/lib/studio-event-sfx";
import { planGenericLiveShots } from "@/lib/studio-live-generic-plan";
import { attachLocationFields, locationForShot } from "@/lib/studio-live-scale";
import { bindSpeakers } from "@/lib/studio-live-speaker-binding";
import { quoteMotion1080p, quoteViduLipsync } from "@/lib/studio-2-customer-prices";
import { actingForLine, actingPrompt, type ActingDirection } from "@/lib/studio-live-acting";
import { customerFinalPose, finalPosePrompt, homecheffFinalPose } from "@/lib/studio-live-final-pose";
import type { SeriesIdentity } from "@/lib/studio-series-identity";
import { clothingPrompt, episode3ChristmasVisitChoices, selectOutfit } from "@/lib/studio-live-clothing";
import { applyLockedObjectPrompts, inferLockedObjects } from "@/lib/studio-live-object-continuity";
import { isAffiliateSmokeFilmBrief, isAffiliateTransformationOnlyRequest, planAffiliateLiveShots } from "@/lib/studio-affiliate-live-plan";
import type { LiveSpeechTurn } from "@/lib/studio-live-speech-turns";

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
  speechTurns?: LiveSpeechTurn[];
  localPicture?: boolean;
  plateEdit?: boolean;
  plateReuseFrom?: string;
  binding?: CharacterActionBinding;
  locationId?: string;
  locationDescription?: string;
  locationReferenceIds?: string[];
  locationType?: string;
  indoorOutdoor?: "indoor" | "outdoor";
  requiredEnvironmentElements?: string[];
  forbiddenEnvironmentElements?: string[];
  characterReferenceIds?: string[];
  productReferenceIds?: string[];
  productSourceHash?: string;
  continuityGroup?: string;
  transitionType?: "cut" | "match_cut" | "none";
  returnToLocationId?: string | null;
  acting?: ActingDirection | null;
  motionMode?: "img2video" | "start_end";
  endCharacters?: string[];
  endPrompt?: string;
};

export function isEpisode3Request(messages: string[], title?: string | null): boolean {
  if (isEpisode3Title(title)) return true;
  const text = messages.join("\n").toLocaleLowerCase("nl");
  return text.includes("o dennenboom")
    || text.trim() === "kerstballen"
    || text.includes("m'n kerstballen")
    || text.includes("m’n kerstballen")
    || text.includes("gisteren hingen er nog twintig")
    || text.includes("ik kén me mensen")
    || text.includes("ik ken me mensen");
}

export function liveCatalogPriced(shots: Array<{ seconds: number; lipsync: boolean; localPicture?: boolean }>): boolean {
  return shots.every((shot) => shot.localPicture || (quoteMotion1080p(shot.seconds).catalogHc != null && (!shot.lipsync || quoteViduLipsync(shot.seconds).catalogHc != null)));
}

function clampSeconds(value: number): number {
  return Math.min(16, Math.max(1, Math.round(value)));
}

export function planLiveShots(input: { messages: string[]; title?: string | null; characters?: Array<{ id: string; name: string }>; identity?: SeriesIdentity | null }): {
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
      const bound = bindSpeakers({ shotId: scene.id, characters: scene.characters, speaker, speech: speech || null, offScreen });
      const acting = actingForLine({ speaker, speech: speech || null, subtitle: scene.subtitle });
      if (speech && spokenTextForbidden(speech)) throw new Error("FORBIDDEN_SPOKEN_WORD");
      if (scene.subtitle && spokenTextForbidden(scene.subtitle)) throw new Error("FORBIDDEN_SUBTITLE_WORD");
      return {
        id: scene.id,
        seconds: clampSeconds(scene.end - scene.start),
        speaker,
        speech: speech || null,
        subtitle: scene.subtitle,
        lipsync: bound.lipsync,
        offScreen,
        characters: scene.characters,
        locationId: scene.id.includes("final-pose") || scene.id.includes("bag-closeup")
          ? "living-room"
          : scene.id.includes("commercial")
            ? (scene.id.includes("closeup") ? "product-closeup" : "outdoor-stall")
            : "living-room",
        binding,
        acting,
        prompt: scene.id.includes("commercial")
          ? [
            "Vertical 9:16 commercial still. Adult believable scale, human-size products, no miniature props, no invented logos.",
            scene.camera,
            scene.action,
            scene.expression,
            scene.environment,
            scene.id === "ep3-commercial-stall" || scene.id === "ep3-commercial-fry" || scene.id === "ep3-commercial-pack"
              ? "No mascot on screen. Full-size outdoor Dutch oliebollen stall on a winter street, adult seller behind a normal counter, human scale, oliebollen packed into a paper bag. No living room, no decorated houseplant, no indoor furniture, no miniature stall, no stall on a table, no oversized oliebollen, no invented shop name or logo."
              : "No person on screen. Close-up of warm real-size oliebollen at the outdoor stall location. No eating mouth during the commercial voice-over. No living room, no decorated houseplant, no pine tree, no split-screen, no miniature stall.",
            "Single continuous photograph, not a comic strip, not a collage, not a three-panel layout.",
            "No spoken dialogue in this shot. Mouths stay closed.",
            "No text overlay. No repeating motion loop.",
          ].filter(Boolean).join(" ")
          : [
            "Vertical 9:16 cinematic still in the established HomeCheff stylized 3D series look, warm Christmas atmosphere in Rasta's recognizable home.",
            "Adult believable proportions within the established series style: natural head-to-body ratio, full-length legs, normal shoes, consistent height between characters, eye-level camera, medium or close dialogue framing. No toy scale, no dollhouse room, no oversized heads, no floating hands.",
            "The Christmas tree is a large decorated houseplant with characteristic palmate serrated finger-like leaflets, natural branching, warm lights and exactly five real recognizable oliebollen hanging from small ribbons. Never more than five hanging oliebollen. Same pot, same place and same height in every living-room shot.",
            "The oliebollen must look like fried dough balls with powdered sugar, not brown Christmas baubles. No pine tree. No generic Christmas tree. No miniature market stall in the living room.",
            scene.camera,
            scene.action,
            scene.expression,
            scene.environment,
            binding ? bindingPrompt(binding) : "",
            scene.characters.includes("CHEFF")
              ? "CHEFF must be the established HomeCheff CHEFF mascot: white chef hat, cream knitted winter sweater, dark trousers, full cheeks, powdered sugar around the mouth and on the sweater, bitten oliebol in hand. No work apron, no CHEFF clothing text, no clothing logo. Not a photoreal human. Not Sergio. CHEFF does not speak. No talking mouth. Only chewing."
              : "",
            scene.id === "ep3-cheff-bag"
              ? "Critical staging: the same paper bag Sergio just brought stays in the same place, size and hand continuity. No sudden hand from above. CHEFF looks at that bag with renewed interest. Powdered sugar remains around CHEFF's mouth and on the cream sweater. Eyes open. Not sleepy."
              : "",
            scene.characters.includes("Rasta")
              ? "Rasta must keep the established dreadlocks, dark-green knitted winter sweater, dark jeans, casual shoes and dry relaxed expression. No extra hair accessories. No olive jacket, no jacket emblem, no chef-hat badge, no clothing logo. Rasta is not eating."
              : "",
            scene.characters.includes("DESIGNER")
              ? "DESIGNER is visiting at Christmas and is not working. Keep the established face, wavy hair, navy beret and body proportions. She wears a burgundy knitted sweater, dark neat trousers and elegant ankle boots. No work apron, no paint palette, no brushes, no work tools, no logos, no profession labels, no clothing text."
              : "",
            clothingPrompt(episode3ChristmasVisitChoices(input.messages.join("\n")).filter((choice) => scene.characters.includes(choice.characterName))),
            scene.characters.includes("Sergio")
              ? "Sergio must keep his established identity, natural Rotterdam presence, dry subtle smile. He wears a dark-blue half-zip sweater, white shirt visible at the collar, dark jeans and neat white sneakers. He is not eating, not chewing, mouth empty, eyes open, no powdered sugar, no chef hat, no polo from earlier episodes and no green apron. No clothing logos. No exaggerated acting, no repeating blink cycle."
              : "",
            scene.characters.length ? `Characters: ${scene.characters.join(", ")}.` : "",
            "Single continuous photograph, not a comic strip, not a collage, not a three-panel layout.",
            scene.id === "ep3-final-pose" ? finalPosePrompt(homecheffFinalPose(), "the same festive living room") : "",
            actingPrompt(acting),
            scene.dialogue
              ? `Spoken line: ${scene.dialogue}. Source motion keeps every mouth closed, including the visible speaker. Lipsync adds the spoken mouth later. No talking before lipsync. No exaggerated jaw drop. Close the mouth after the last syllable. Listeners keep closed mouths and may react. Look at the conversation partner unless the line is about the decorated plant or the hanging oliebollen.`
              : scene.id === "ep3-final-pose" ? "No spoken dialogue in this shot. Mouths stay closed. CHEFF may hold a bitten oliebol." : "No spoken dialogue in this shot. Mouths stay closed except CHEFF may still be chewing with a full mouth.",
            "Keep identity, clothing and hair consistent. No extra hair accessories. No text overlay. No repeating motion loop. No automatically added clothing logos.",
          ].filter(Boolean).join(" "),
      };
    });
    const located = shots.map((shot, index) => ({
      ...shot,
      ...attachLocationFields({
        id: shot.id,
        prompt: shot.prompt,
        characters: shot.characters,
        locationId: shot.locationId,
        previousLocationId: shots[index - 1]?.locationId ?? null,
        returnToLocationId: shot.id === "ep3-final-pose" ? "living-room" : null,
      }),
    }));
    const locked = applyLockedObjectPrompts(located, inferLockedObjects(input.messages.join("\n"), true));
    return { title: EPISODE_3_TITLE, catalogPriced: liveCatalogPriced(locked), shots: locked, sfxCues: chatSfx?.cues ?? episode3SfxCues() };
  }
  if (isAffiliateSmokeFilmBrief(input.messages.join("\n"))) {
    const affiliate = planAffiliateLiveShots(input.characters ?? [], {
      transformationOnly: isAffiliateTransformationOnlyRequest(input.messages),
    });
    const chatSfx = parseEventSoundInstruction(input.messages.join("\n"), affiliate.sfxCues);
    return {
      title: input.title?.trim() || affiliate.title,
      catalogPriced: liveCatalogPriced(affiliate.shots),
      shots: affiliate.shots,
      sfxCues: chatSfx?.cues ?? affiliate.sfxCues,
    };
  }
  const generic = planGenericLiveShots({ messages: input.messages, title: input.title, characters: input.characters });
  const lockedGeneric = applyLockedObjectPrompts(generic.shots, inferLockedObjects(input.messages.join("\n")));
  const shots = lockedGeneric.map((shot, index) => ({
    ...shot,
    ...attachLocationFields({
      id: shot.id,
      prompt: shot.prompt,
      characters: shot.characters,
      locationId: locationForShot(shot),
      previousLocationId: index > 0 ? locationForShot(lockedGeneric[index - 1]!) : null,
    }),
    acting: actingForLine({ speaker: shot.speaker, speech: shot.speech, subtitle: shot.subtitle }),
  }));
  const poseNames = input.identity?.finalPose.enabled && !generic.shots.some((shot) => shot.id.startsWith("perfume-"))
    ? input.identity.characters.filter((character) => input.identity!.finalPose.characterIds.includes(character.id)).map((character) => character.name)
    : [];
  if (poseNames.length) {
    const pose = customerFinalPose(poseNames);
    shots.push({
      id: "final-pose",
      seconds: pose.durationSeconds,
      speaker: null,
      speech: null,
      subtitle: null,
      lipsync: false,
      offScreen: false,
      characters: pose.characterNames,
      acting: null,
      prompt: finalPosePrompt(pose, "the customer's approved series location"),
      ...attachLocationFields({
        id: "final-pose",
        prompt: finalPosePrompt(pose, "the customer's approved series location"),
        characters: pose.characterNames,
        locationId: "series-ending",
        previousLocationId: shots.at(-1)?.locationId ?? null,
        returnToLocationId: shots[0]?.locationId ?? "series-ending",
      }),
    });
  }
  const chatSfx = parseEventSoundInstruction(input.messages.join("\n"), []);
  return {
    title: generic.title,
    catalogPriced: liveCatalogPriced(shots),
    shots,
    sfxCues: chatSfx?.cues,
  };
}
