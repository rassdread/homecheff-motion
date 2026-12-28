import assert from "node:assert/strict";
import test from "node:test";
import { bindingPrompt, eatingIsExclusive, speakerMustBeVisible } from "./studio-character-action-binding";
import { cueStartSeconds, episode3EventCues, isEventSoundInstruction, parseEventSoundInstruction, soundEditRequiresPictureRegen } from "./studio-event-sfx";
import { pictureRegenForAudioLayerChange, tiktokPreviewMayBakeIntoMp4 } from "./studio-audio-layers";
import { planLiveShots } from "./studio-live-shot-plan";
import { existsSync } from "node:fs";
import path from "node:path";
import { footstepSampleFilter, footstepSampleName } from "./studio-live-footstep";
import { whooshSampleFilter, whooshSampleName } from "./studio-live-whoosh";
import { placeContactFootsteps, affiliateFloorContacts } from "./studio-contact-sfx";

test("chat can bind a reveal bell, a lower second discovery and a drumfill without picture regen", () => {
  const first = parseEventSoundInstruction("Laat een belletje horen zodra zij de boom ontdekt.", episode3EventCues());
  const second = parseEventSoundInstruction("Geef die tweede ontdekking een lagere klank.", episode3EventCues());
  const third = parseEventSoundInstruction("Laat een korte drumfill horen wanneer de schuldige in beeld komt.", episode3EventCues());
  const music = parseEventSoundInstruction("Laat de muziek daarna weer terugkomen.", episode3EventCues());
  const generic = parseEventSoundInstruction("Laat een belletje horen zodra zij de boom ontdekt.");
  assert.equal(first?.pictureRegen, false);
  assert.equal(second?.cues.find((cue) => cue.id === "ep3-dong")?.pitch, "low");
  assert.equal(third?.cues.some((cue) => cue.family === "reggae_drumfill"), true);
  assert.equal(music?.musicReturn, true);
  assert.equal(generic?.cues.some((cue) => cue.id === "chat-ding"), true);
  assert.equal(generic?.cues.some((cue) => cue.id.startsWith("ep3-")), false);
  assert.equal(isEventSoundInstruction("Geef die tweede ontdekking een lagere klank."), true);
  assert.equal(isEventSoundInstruction("Verwijder de bestaande voetstappenlaag en synchroniseer rustige voetstappen op het echte vloercontact."), true);
  const footsteps = parseEventSoundInstruction(
    "Verwijder de bestaande voetstappenlaag en synchroniseer rustige voetstappen op het echte vloercontact.",
    [{
      id: "affiliate-walk-footsteps",
      kind: "movement",
      shotId: "affiliate-walk-smoke",
      label: "Synchronized footsteps of three people walking toward an energy source, close cinematic, no voice",
      family: "custom",
      pitch: "mid",
      afterSpeech: false,
      offsetSeconds: 0.15,
      durationSeconds: 2.8,
      volume: 0.78,
    }, {
      id: "affiliate-smoke-burst",
      kind: "reveal",
      shotId: "affiliate-walk-smoke",
      label: "Powerful smoke burst, light flashes and transformation impact, cinematic, no voice",
      family: "custom",
      pitch: "low",
      afterSpeech: false,
      offsetSeconds: 3.3,
      durationSeconds: 1.7,
      volume: 0.9,
    }, {
      id: "affiliate-smoke-whoosh",
      kind: "scene_change",
      shotId: "affiliate-smoke-reveal",
      label: "Rookovergang",
      family: "whoosh",
      pitch: "low",
      afterSpeech: false,
      offsetSeconds: 0.1,
      durationSeconds: 1.1,
      volume: 0.72,
      url: "https://example.test/old-whoosh.wav",
    }],
  );
  assert.equal(footsteps?.pictureRegen, false);
  assert.equal(footsteps?.cues.some((cue) => cue.id === "affiliate-walk-footsteps"), false);
  assert.equal(footsteps?.cues.some((cue) => cue.family === "footstep"), true);
  const placed = placeContactFootsteps(affiliateFloorContacts());
  assert.equal(placed.every((cue) => cue.volume >= 0.18 && cue.volume <= 0.58), true);
  assert.equal(footsteps?.cues.find((cue) => cue.id === "affiliate-smoke-burst")?.volume, 0.62);
  assert.equal(footsteps?.cues.find((cue) => cue.id === "affiliate-smoke-whoosh")?.url, null);
  assert.equal(footsteps?.cues.find((cue) => cue.id === "affiliate-smoke-whoosh")?.volume, 0.84);
  assert.equal(existsSync(path.join(process.cwd(), "public/studio/sfx/cinematic", whooshSampleName())), true);
  assert.match(whooshSampleFilter("out"), /highpass=/);
  assert.equal(existsSync(path.join(process.cwd(), "public/studio/sfx/footsteps", footstepSampleName({ shoe: "boot", variant: 3, photoreal: false }))), true);
  assert.equal(existsSync(path.join(process.cwd(), "public/studio/sfx/footsteps", footstepSampleName({ shoe: "sneaker", variant: 8, photoreal: true }))), true);
  assert.equal(existsSync(path.join(process.cwd(), "public/studio/sfx/footsteps", footstepSampleName({ shoe: "shoe", variant: 1, photoreal: false }))), true);
  assert.match(footstepSampleFilter("boot"), /bass=/);
  assert.equal(soundEditRequiresPictureRegen(first), false);
  assert.equal(pictureRegenForAudioLayerChange(), false);
  assert.equal(tiktokPreviewMayBakeIntoMp4("tiktok_cml"), false);
});

test("episode 3 shots bind the guilty eater, the new bag and the three comedy cues", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  const cheff = plan.shots.find((shot) => shot.id === "ep3-cheff");
  const sergio = plan.shots.find((shot) => shot.id === "ep3-sergio");
  assert.equal(plan.shots[4]?.speaker, "Rasta");
  assert.equal(cheff?.binding?.eating.includes("CHEFF"), true);
  assert.equal(eatingIsExclusive(cheff!.binding!, "CHEFF"), true);
  assert.equal(speakerMustBeVisible(cheff!.binding!), true);
  assert.equal(sergio?.binding?.eating.length, 0);
  assert.match(sergio?.binding?.holds.Sergio ?? "", /bag|zak/);
  assert.equal(plan.sfxCues?.length, 7);
  assert.equal(plan.sfxCues?.some((cue) => cue.family === "whoosh"), true);
  assert.equal(plan.sfxCues?.some((cue) => cue.id === "ep3-bag"), true);
  assert.equal(episode3EventCues()[0]?.pitch, "high");
  assert.equal(episode3EventCues()[1]?.pitch, "low");
  const start = cueStartSeconds({ shotStart: 9, shotSeconds: 2.4, speechSeconds: 1.5, cue: episode3EventCues()[2]! });
  assert.equal(start >= 10.5, true);
  assert.match(bindingPrompt(cheff!.binding!), /CHEFF/);
  assert.match(plan.shots[0]?.prompt ?? "", /palmate|finger-like|serrated/i);
});
