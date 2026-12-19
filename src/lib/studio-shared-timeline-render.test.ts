import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTimedVolumeFilter } from "@/lib/studio-audio-ducking";
import { RECOMMENDED_EXPRESSIVE_TTS_MODEL } from "@/lib/elevenlabs-voice";
import {
  buildLipsyncExecutionHandoff,
  placeLipsyncResultOnTimeline,
  type OrchestratorExecution,
  type SharedTimelineConsumption,
} from "@/lib/studio-orchestrator-execution";
import { comedySoundtrackCues, selectComedySoundtrack } from "@/lib/studio-comedy-soundtrack";
import { buildSharedTimelineRenderPlan } from "@/lib/studio-shared-timeline-render";

const CHEFF = "cmxgs7c7h000xkw08txg58duk";

describe("shared timeline render", () => {
  it("selects the cleared catalog bed and stops the music on the discovery", () => {
    const selected = selectComedySoundtrack();
    assert.ok(selected);
    assert.equal(selected.music.trackId, "fm_oga_funked_up");
    assert.equal(selected.music.reggae, false);
    assert.equal(selected.music.licenseClass, "CC0");
    assert.equal(selected.music.commercialUseAllowed, true);
    assert.equal(selected.ambient.trackId, "fm_oga_forest_ambience");
    assert.match(selected.music.assetUrl, /^https:\/\//);

    const cues = comedySoundtrackCues({
      durationSeconds: 6,
      discoveryStartSeconds: 3.2,
      discoveryDurationSeconds: 1.2,
    });
    const timeline: SharedTimelineConsumption = {
      durationSeconds: 6,
      video: [],
      dialogue: [
        {
          kind: "dialogue",
          sceneId: "garden",
          characterId: "cmxgs7euv001fkw08764lu15b",
          startSeconds: 0.4,
          durationSeconds: 2,
          label: "Kijk brother, alles zelf gekweekt!",
          assetUrl: "https://example.com/rasta.mp3",
        },
      ],
      narration: [],
      lipsync: [],
      music: cues.filter((cue) => cue.kind === "music"),
      sfx: [],
      ambient: cues.filter((cue) => cue.kind === "ambient"),
      subtitle: [
        {
          kind: "subtitle",
          sceneId: "garden",
          characterId: null,
          startSeconds: 0.4,
          durationSeconds: 2,
          label: "Kijk brother, alles zelf gekweekt!",
        },
      ],
      endCard: [
        {
          kind: "end_card",
          sceneId: null,
          characterId: null,
          startSeconds: 4.6,
          durationSeconds: 1.4,
          label: "Niet alles wat groeit, mag erop.\nhomecheff.eu",
        },
      ],
      joins: [],
    };
    const plan = buildSharedTimelineRenderPlan(timeline);
    assert.equal(plan.musicTrackId, "fm_oga_funked_up");
    assert.equal(plan.ambientUrl, selected.ambient.assetUrl);
    assert.equal(plan.dialogue.length, 1);
    assert.equal(plan.subtitles[0]?.text.includes("brother"), true);
    assert.equal(plan.endCard[0]?.text.includes("homecheff.eu"), true);
    const stop = plan.duckingEnvelopes.find((row) => row.musicGain === 0);
    assert.ok(stop);
    assert.equal(stop.startSeconds, 3.2);
    const expression = buildTimedVolumeFilter({
      baseVolume: 0.34,
      envelopes: plan.duckingEnvelopes,
      gainKey: "musicGain",
    });
    assert.match(expression, /3\.200/);
    assert.match(expression, /0\.000/);
    assert.equal(RECOMMENDED_EXPRESSIVE_TTS_MODEL, "eleven_v4");
  });

  it("places a finished lipsync file without sending a provider request", () => {
    const blocked = buildLipsyncExecutionHandoff({
      speechRole: "external_narration",
      lipsyncCoverage: "none",
      targetCharacterId: null,
      speakerStillUrl: "https://example.com/still.jpg",
      audioUrl: "https://example.com/voice.mp3",
    });
    assert.equal(blocked.execute, false);
    assert.equal(blocked.request, null);
    assert.equal(blocked.decision.send, false);

    const ready = buildLipsyncExecutionHandoff({
      speechRole: "on_screen_dialogue",
      lipsyncCoverage: "single_face",
      targetCharacterId: CHEFF,
      speakerStillUrl: "https://example.com/cheff.jpg",
      audioUrl: "https://example.com/cheff.mp3",
    });
    assert.equal(ready.execute, false);
    assert.equal(ready.decision.send, true);
    assert.equal(ready.request?.providerInput, "single_still_and_audio");
    assert.equal(ready.request?.aspectRatio, "9:16");

    const execution: OrchestratorExecution = {
      version: 1,
      singleTimeline: true,
      lipsyncProviderSupportsMultipleFaces: false,
      scenes: [],
      joins: [],
      durationSeconds: 6,
      timeline: [
        {
          kind: "lipsync",
          sceneId: "garden",
          characterId: CHEFF,
          startSeconds: 1,
          durationSeconds: 2,
          label: "single_face",
        },
      ],
    };
    const placed = placeLipsyncResultOnTimeline(execution, {
      sceneId: "garden",
      characterId: CHEFF,
      videoUrl: "https://example.com/lipsync-result.mp4",
      startSeconds: 1,
      durationSeconds: 2,
    });
    assert.equal(placed.timeline[0]?.assetUrl, "https://example.com/lipsync-result.mp4");
    assert.equal(placed.timeline[0]?.label, "result");
  });
});
