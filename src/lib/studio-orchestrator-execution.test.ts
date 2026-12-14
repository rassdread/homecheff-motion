import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCastContinuityJoins,
  planObservedDuplicateCut,
  type ObservedCastMember,
} from "@/lib/exact-frame-continuity";
import {
  assembleOrchestratorExecutionFromHandoff,
  assignCanonicalSpeaker,
  consumeSharedTimeline,
  directorMotionBlockForSegment,
  readOrchestratorExecution,
  selectCinematicTransition,
  selectLipsyncTarget,
} from "@/lib/studio-orchestrator-execution";
import type { MotionHandoffScene } from "@/types/motion-handoff-payload";

const CHEFF = "cmxgs7c7h000xkw08txg58duk";
const RASTA = "cmxgs7euv001fkw08764lu15b";
const SERGIO = "cmxgsibbu005vkw08f072si5j";

function scene(partial: Partial<MotionHandoffScene> & Pick<MotionHandoffScene, "sceneId" | "order">): MotionHandoffScene {
  return {
    title: partial.sceneId,
    description: "",
    location: null,
    characters: [],
    props: [],
    action: "",
    emotion: "",
    camera: "",
    transitionToNext: "",
    durationSeconds: 5,
    ...partial,
  } as MotionHandoffScene;
}

function observed(characterId: string, centerX: number): ObservedCastMember {
  return { characterId, centerX, confidence: 0.9, source: "observed_frame" };
}

describe("studio orchestrator execution", () => {
  it("assigns the canonical speaker and never a listener by list order", () => {
    assert.equal(
      assignCanonicalSpeaker({
        characterIds: [CHEFF, RASTA],
        voiceCharacterId: RASTA,
      }),
      RASTA
    );
    assert.equal(
      assignCanonicalSpeaker({
        characterIds: [CHEFF, RASTA],
        narratorScene: true,
        voiceCharacterId: CHEFF,
      }),
      null
    );
    assert.equal(
      assignCanonicalSpeaker({
        characterIds: [CHEFF],
        voiceCharacterId: "someone-else",
      }),
      null
    );
  });

  it("lipsyncs only the visible speaker and keeps listeners silent", () => {
    const dialogue = selectLipsyncTarget({
      speakerCharacterId: CHEFF,
      visibleCharacterIds: [CHEFF, RASTA, SERGIO],
      providerSupportsMultipleFaces: false,
    });
    assert.equal(dialogue.speechRole, "on_screen_dialogue");
    assert.equal(dialogue.lipsyncTargetCharacterId, CHEFF);
    assert.equal(dialogue.lipsyncCoverage, "shot_reverse");
    assert.deepEqual(dialogue.listeningCharacterIds, [RASTA, SERGIO]);
    assert.equal(dialogue.speakingGesture, true);

    const narration = selectLipsyncTarget({
      speakerCharacterId: null,
      visibleCharacterIds: [CHEFF, RASTA],
      narrationMode: "narrator",
    });
    assert.equal(narration.speechRole, "external_narration");
    assert.equal(narration.lipsyncTargetCharacterId, null);
    assert.equal(narration.speakingGesture, false);

    const offScreen = selectLipsyncTarget({
      speakerCharacterId: CHEFF,
      visibleCharacterIds: [RASTA],
    });
    assert.equal(offScreen.speechRole, "off_screen_dialogue");
    assert.equal(offScreen.lipsyncTargetCharacterId, null);
    assert.equal(offScreen.speakingGesture, false);
  });

  it("blocks generative interpolation for the reviewed Marketplace Rasta swap and for unknown positions", () => {
    const swap = buildCastContinuityJoins([
      {
        members: [observed(CHEFF, 0.18), observed(SERGIO, 0.5), observed(RASTA, 0.86)],
        directionText: "the trio stands in the market",
      },
      {
        members: [observed(RASTA, 0.16), observed(SERGIO, 0.48), observed(CHEFF, 0.82)],
        directionText: "the trio stands in the market",
      },
    ]);
    const blocked = selectCinematicTransition({ join: swap[0] ?? null, directionText: "the trio stands in the market" });
    assert.equal(blocked.transition, "hard_cut");
    assert.equal(blocked.generativeAllowed, false);
    assert.equal(blocked.reason, "unexplained_reposition");

    const unknown = buildCastContinuityJoins([
      [{ characterId: RASTA }],
      [{ characterId: RASTA }],
    ]);
    const missing = selectCinematicTransition({ join: unknown[0] ?? null, directionText: "" });
    assert.equal(missing.transition, "hard_cut");
    assert.equal(missing.generativeAllowed, false);
    assert.equal(missing.reason, "unknown_position");
    assert.notEqual(missing.transition, "continuous_motion");
  });

  it("keeps a planned walk, camera change, entry, and occlusion distinct from an invalid swap", () => {
    const walk = buildCastContinuityJoins([
      { members: [observed(RASTA, 0.86)], directionText: "Rasta walks across the garden" },
      { members: [observed(RASTA, 0.16)], directionText: "Rasta walks across the garden" },
    ]);
    const walked = selectCinematicTransition({
      join: walk[0] ?? null,
      directionText: "Rasta walks across the garden",
    });
    assert.equal(walked.transition, "continuous_motion");
    assert.equal(walked.generativeAllowed, true);

    const camera = buildCastContinuityJoins([
      { members: [observed(CHEFF, 0.5)], directionText: "camera pans to a close-up" },
      { members: [observed(CHEFF, 0.2)], directionText: "camera pans to a close-up" },
    ]);
    assert.equal(
      selectCinematicTransition({ join: camera[0] ?? null, directionText: "camera pans to a close-up" }).transition,
      "close_up"
    );

    const reverse = buildCastContinuityJoins([
      { members: [observed(CHEFF, 0.4)], directionText: "shot/reverse between Cheff and Rasta" },
      { members: [observed(RASTA, 0.6)], directionText: "shot/reverse between Cheff and Rasta" },
    ]);
    assert.equal(
      selectCinematicTransition({
        join: reverse[0] ?? null,
        directionText: "shot/reverse between Cheff and Rasta",
      }).transition,
      "shot_reverse"
    );

    const hidden = buildCastContinuityJoins([
      { members: [observed(RASTA, 0.5)], directionText: "Rasta is hidden behind the basket" },
      { members: [observed(RASTA, 0.2)], directionText: "Rasta is hidden behind the basket" },
    ]);
    const occlusion = selectCinematicTransition({
      join: hidden[0] ?? null,
      directionText: "Rasta is hidden behind the basket",
    });
    assert.equal(occlusion.transition, "cutaway");
    assert.equal(occlusion.generativeAllowed, false);

    const entry = buildCastContinuityJoins([
      { members: [{ characterId: RASTA, present: false, source: "observed_frame", confidence: 1 }] },
      { members: [observed(RASTA, 0.5)] },
    ]);
    const entered = selectCinematicTransition({ join: entry[0] ?? null, directionText: "" });
    assert.equal(entered.transition, "continuous_motion");
    assert.equal(entered.reason, "entry_exit");

    const clone = buildCastContinuityJoins([
      { members: [observed(RASTA, 0.2)] },
      { members: [observed(RASTA, 0.8)] },
    ]);
    clone[0] = { ...clone[0]!, intentionalCloneIds: [RASTA] };
    const duplicated = selectCinematicTransition({ join: clone[0], directionText: "" });
    assert.equal(duplicated.generativeAllowed, false);
    assert.equal(duplicated.reason, "intentional_clone");
  });

  it("places the reviewed duplicate Rasta window between the clean frames", () => {
    const cut = planObservedDuplicateCut([
      { timeSeconds: 0.8, cast: [{ characterId: RASTA, present: true, region: "right" }] },
      {
        timeSeconds: 1.4,
        cast: [{ characterId: RASTA, present: true, region: "right" }],
        duplicateCharacterIds: [RASTA],
      },
      {
        timeSeconds: 2.6,
        cast: [{ characterId: RASTA, present: true, region: "center" }],
        duplicateCharacterIds: [RASTA],
      },
      { timeSeconds: 3.8, cast: [{ characterId: RASTA, present: true, region: "left" }] },
    ]);
    assert.equal(cut?.cutStartSeconds, 0.8);
    assert.equal(cut?.cutEndSeconds, 3.8);
    assert.deepEqual(cut?.characterIds, [RASTA]);
  });

  it("shares one timeline for dialogue, lipsync, subtitles, music, and sfx", () => {
    const execution = assembleOrchestratorExecutionFromHandoff({
      scenes: [
        scene({
          sceneId: "market",
          order: 0,
          durationSeconds: 8,
          characters: [{ id: CHEFF, name: "CHEFF" }, { id: RASTA, name: "Rasta" }] as MotionHandoffScene["characters"],
          action: "Cheff greets the neighborhood",
          emotion: "welcoming",
          camera: "medium",
          voiceSegment: {
            sceneId: "market",
            order: 0,
            startSeconds: 1,
            endSeconds: 4,
            durationSeconds: 3,
            text: "GROWN, mon ami. Niet BLOWN!",
            characterId: CHEFF,
          },
          musicCue: { cueType: "intro" } as MotionHandoffScene["musicCue"],
          soundCue: {
            ambientRecommendation: ["market"],
          } as MotionHandoffScene["soundCue"],
        }),
        scene({
          sceneId: "garden",
          order: 1,
          durationSeconds: 7,
          characters: [{ id: CHEFF, name: "CHEFF" }, { id: RASTA, name: "Rasta" }] as MotionHandoffScene["characters"],
          characterBlocking: { isNarratorScene: true } as MotionHandoffScene["characterBlocking"],
          voiceSegment: {
            sceneId: "garden",
            order: 1,
            startSeconds: 8,
            endSeconds: 12,
            durationSeconds: 4,
            text: "Ontdek lokaal talent",
            characterId: null,
          },
        }),
      ],
      castContinuityJoins: buildCastContinuityJoins([
        [observed(CHEFF, 0.3), observed(RASTA, 0.7)],
        [observed(CHEFF, 0.3), observed(RASTA, 0.7)],
      ]),
    });

    assert.equal(execution.singleTimeline, true);
    assert.equal(execution.durationSeconds, 15);
    assert.equal(execution.scenes[0]?.speakerCharacterId, CHEFF);
    assert.equal(execution.scenes[0]?.lipsyncTargetCharacterId, CHEFF);
    assert.equal(execution.scenes[0]?.lipsyncCoverage, "shot_reverse");
    assert.deepEqual(execution.scenes[0]?.listeningCharacterIds, [RASTA]);
    assert.equal(execution.scenes[1]?.speechRole, "external_narration");
    assert.equal(execution.scenes[1]?.lipsyncTargetCharacterId, null);
    assert.equal(execution.scenes[1]?.speakingGesture, false);

    const dialogue = execution.timeline.find((cue) => cue.kind === "dialogue");
    const lipsync = execution.timeline.find((cue) => cue.kind === "lipsync");
    const subtitle = execution.timeline.find((cue) => cue.kind === "subtitle" && cue.sceneId === "market");
    assert.equal(dialogue?.startSeconds, 1);
    assert.equal(lipsync?.startSeconds, 1);
    assert.equal(subtitle?.startSeconds, 1);
    assert.equal(lipsync?.characterId, CHEFF);
    assert.equal(dialogue?.durationSeconds, 3);

    const narration = execution.timeline.find((cue) => cue.kind === "narration");
    assert.equal(narration?.startSeconds, 8);
    assert.equal(
      execution.timeline.some((cue) => cue.kind === "lipsync" && cue.sceneId === "garden"),
      false
    );
    const music = execution.timeline.find((cue) => cue.kind === "music");
    const video = execution.timeline.find((cue) => cue.kind === "video");
    assert.equal(music?.startSeconds, video?.startSeconds);
    assert.equal(execution.timeline.some((cue) => cue.kind === "sfx"), true);
    assert.equal(execution.timeline.some((cue) => cue.kind === "ambient"), true);
    assert.equal(execution.timeline.some((cue) => cue.kind === "transition"), true);

    const block = directorMotionBlockForSegment({ orchestratorExecution: execution }, 0);
    assert.match(block, /Lipsync only cmxgs7c7h000xkw08txg58duk/);
    assert.match(block, /No lipsync/);
    assert.match(block, /No speaking gesture/);
    assert.equal(directorMotionBlockForSegment(null, 0), "");
  });

  it("gives the worker merge a timeline with dialogue separated from narration", () => {
    const execution = assembleOrchestratorExecutionFromHandoff({
      scenes: [
        scene({
          sceneId: "market",
          order: 0,
          characters: [{ id: CHEFF, name: "CHEFF" }, { id: RASTA, name: "Rasta" }] as MotionHandoffScene["characters"],
          voiceSegment: {
            sceneId: "market",
            order: 0,
            startSeconds: 0,
            endSeconds: 2,
            durationSeconds: 2,
            text: "GROWN, mon ami. Niet BLOWN!",
            characterId: CHEFF,
          },
        }),
        scene({
          sceneId: "garden",
          order: 1,
          characters: [{ id: CHEFF, name: "CHEFF" }] as MotionHandoffScene["characters"],
          characterBlocking: { isNarratorScene: true } as MotionHandoffScene["characterBlocking"],
          voiceSegment: {
            sceneId: "garden",
            order: 1,
            startSeconds: 0,
            endSeconds: 2,
            durationSeconds: 2,
            text: "A separate narration line.",
          },
        }),
      ],
    });
    const consumed = consumeSharedTimeline(execution);
    assert.ok(consumed);
    assert.equal(consumed?.video.length, 2);
    assert.equal(consumed?.dialogue[0]?.characterId, CHEFF);
    assert.equal(consumed?.narration.length, 1);
    assert.equal(execution.scenes[0]?.lipsyncService.send, false);
    assert.equal(execution.scenes[0]?.lipsyncService.reason, "shot_reverse_required");
    assert.equal(readOrchestratorExecution({ orchestratorExecution: execution })?.singleTimeline, true);
    assert.equal(consumed?.joins[0]?.segmentTransition, "straight_cut");
    assert.equal(consumed?.joins[0]?.generativeAllowed, false);
  });
});
