import assert from "node:assert/strict";
import test from "node:test";
import { defaultAudioLayers, previewMusicVolumeAt, RECOMMENDED_PREVIEW_BALANCE } from "./studio-audio-layers";
import { liveDeliveryComplete, liveDeliveryMissing, defaultLiveDeliveryRequest } from "./studio-live-delivery-gate";
import { planLiveSubtitleCues, wrapSubtitleLines } from "./studio-live-subtitles";
import { defaultCommercialCards, overlayHidesDuplicateSubtitle, planLiveOverlays } from "./studio-live-overlays";
import { planLiveShots } from "./studio-live-shot-plan";

test("speech subtitles follow the spoken take and leave intentional silence empty", () => {
  const cues = planLiveSubtitleCues([
    { id: "a", seconds: 3, speaker: "DESIGNER", speech: "Rasta… is dat nou een ehhh…", subtitle: "Rasta… is dat nou een ehhh…", speechSeconds: 2 },
    { id: "b", seconds: 3, speaker: null, speech: null, subtitle: null, speechSeconds: null },
  ]);
  assert.equal(cues.length, 1);
  assert.equal(cues[0]?.start < 0.2, true);
  assert.equal((cues[0]?.end ?? 9) <= 2.2, true);
  assert.equal(wrapSubtitleLines("Ook zin in oliebollen? Ontdek wat er bij jou in de buurt te vinden is op HomeCheff.").split("\n").length <= 2, true);
});

test("joint dialogue keeps a separate subtitle for every spoken turn", () => {
  const cues = planLiveSubtitleCues([{
    id: "affiliate-pre-dialogue",
    seconds: 6,
    speaker: "DESIGNER",
    speech: "Hoe zou het zijn om écht mens te zijn? Zullen we het ontdekken? Kom, we gaan!",
    subtitle: "Hoe zou het zijn om écht mens te zijn? Zullen we het ontdekken? Kom, we gaan!",
    speechSeconds: 5.02,
    speechTurns: [
      { speaker: "DESIGNER", speech: "Hoe zou het zijn om écht mens te zijn?", subtitle: "Hoe zou het zijn om écht mens te zijn?" },
      { speaker: "RASTA", speech: "Zullen we het ontdekken?", subtitle: "Zullen we het ontdekken?" },
      { speaker: "CHEFF", speech: "Kom, we gaan!", subtitle: "Kom, we gaan!" },
    ],
    speechTurnSeconds: [2.32, 1.44, 1.02],
  }]);
  assert.equal(cues.length, 3);
  assert.equal(cues[2]?.text.includes("Kom, we gaan!"), true);
  assert.equal((cues[2]?.start ?? 0) > (cues[1]?.start ?? 0), true);
});

test("commercial cards do not repeat the same spoken sentence on screen", () => {
  const cards = defaultCommercialCards("Ook zin in oliebollen? Ontdek wat er bij jou in de buurt te vinden is op HomeCheff.");
  assert.deepEqual(cards[0], "Ook zin in oliebollen?");
  const plan = planLiveOverlays({ title: "O DENNENBOOM", episodeLabel: "Aflevering 3", commercialStart: 19, commercialSeconds: 8, pictureSeconds: 27, commercialLines: cards });
  assert.equal(plan.endCardSeconds >= 2, true);
  assert.equal(overlayHidesDuplicateSubtitle(plan.commercial[0]!, "Ook zin in oliebollen?"), true);
});

test("a production cannot be marked complete when requested text layers are missing", () => {
  const request = defaultLiveDeliveryRequest({ hasDialogue: true, hasCommercial: true, branding: true });
  assert.equal(liveDeliveryComplete(request, { masterUrl: "https://x/master.mp4", standaloneUrl: "https://x/standalone.mp4" }), false);
  assert.equal(liveDeliveryMissing(request, { masterUrl: "https://x/m", standaloneUrl: "https://x/s" }).includes("srt"), true);
  assert.equal(liveDeliveryComplete(request, {
    masterUrl: "https://x/m",
    standaloneUrl: "https://x/s",
    brandedUrl: "https://x/b",
    subtitledUrl: "https://x/sub",
    srtUrl: "https://x/srt",
    fullUrl: "https://x/full",
    endCard: true,
    commercialText: true,
  }), true);
});

test("recommended preview balance ducks music under speech and stays quieter on the punchline", () => {
  const layers = defaultAudioLayers();
  assert.equal(layers.musicPreviewVolume, RECOMMENDED_PREVIEW_BALANCE.musicPreviewVolume);
  const open = previewMusicVolumeAt({ time: 0.2, speechWindows: [{ start: 1, end: 2 }] });
  const spoken = previewMusicVolumeAt({ time: 1.2, speechWindows: [{ start: 1, end: 2 }] });
  const punch = previewMusicVolumeAt({ time: 1.2, speechWindows: [{ start: 1, end: 2, punchline: true }] });
  assert.equal(spoken < open, true);
  assert.equal(punch < spoken, true);
});

test("episode 3 prompts keep adult scale, five oliebollen and a full-size outdoor stall", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  assert.match(plan.shots[0]?.prompt ?? "", /Adult believable proportions/);
  assert.match(plan.shots[0]?.prompt ?? "", /Never more than five/);
  assert.equal(/A hand from above holds/i.test(plan.shots.find((shot) => shot.id === "ep3-cheff-bag")?.prompt ?? ""), false);
  assert.match(plan.shots.find((shot) => shot.id === "ep3-commercial-stall")?.prompt ?? "", /Full-size outdoor/);
  assert.equal(/living-room stall|miniatuurkraam in/i.test(plan.shots.find((shot) => shot.id === "ep3-commercial-stall")?.prompt ?? ""), false);
});
