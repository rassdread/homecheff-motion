import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { musicRightsFor, alternativeMusicAdvice, musicNeedsAlternative } from "@/lib/studio-music-rights";
import { clipSeconds, musicCardPrompt, parseSelectedMusic, selectedMusicFromTikTok } from "@/lib/studio-selected-music";
import { analyzeSelectedMusic } from "@/lib/studio-music-analysis";
import { planMusicStoryboard, readMusicProductionStyle, replaceMusicKeepPicture } from "@/lib/studio-music-storyboard";
import { episode3FallbackMusic, episode3Storyboard, episode3Variants, EPISODE_3_KNOWN_FRAGMENT_SECONDS } from "@/lib/studio-episode-3-kerstballen";
import { tiktokExportPolicy } from "@/lib/tiktok/export-policy";

const reggae = selectedMusicFromTikTok({
  title: "A Very Reggae Christmas",
  artist: "BCD Studio",
  durationSeconds: 22,
  clipDurationSeconds: 22,
  rankPosition: 2,
  countryCode: "NL",
  genre: "HOLIDAY_MUSIC",
  dateRange: "7DAY",
  songClipId: "clip-22",
});

test("music card prompt uses the chosen title and official fragment duration", () => {
  assert.match(musicCardPrompt(reggae, "nl"), /A Very Reggae Christmas/);
  assert.match(musicCardPrompt(reggae, "nl"), /22 seconden/);
  assert.equal(clipSeconds(reggae), 22);
});

test("tiktok music rights stay Direct Post only and do not invent analysis", () => {
  const rights = musicRightsFor("tiktok_cml");
  assert.deepEqual(rights.allowedPlatforms, ["tiktok"]);
  assert.equal(rights.bakeIntoDownloadableMp4, false);
  assert.equal(rights.analysis.bpmFromProvider, false);
  assert.equal(rights.analysis.localAudioMeasurement, false);
  assert.equal(tiktokExportPolicy().beatSyncPromised, false);
  assert.equal(musicNeedsAlternative("tiktok_cml", ["tiktok", "instagram"]), true);
  assert.match(alternativeMusicAdvice("tiktok_cml", ["instagram"], "nl") ?? "", /beeldmontage kan hetzelfde blijven/);
});

test("analysis keeps bpm and beats unknown", () => {
  const analysis = analyzeSelectedMusic(reggae, "nl");
  assert.equal(analysis.bpm, null);
  assert.deepEqual(analysis.beats, []);
  assert.equal(analysis.facts.find((fact) => fact.id === "bpm")?.kind, "unknown");
  assert.equal(analysis.facts.find((fact) => fact.id === "duration")?.kind, "official");
});

test("reggae christmas with existing characters stays within 22 seconds", () => {
  const board = planMusicStoryboard({
    music: reggae,
    request: "Maak een grappige kerstvideo met mijn personages.",
    characters: ["Rasta", "CHEFF", "DESIGNER", "Sergio"],
  });
  assert.equal(board.seconds, 22);
  assert.equal(board.scenes.at(-1)?.end, 22);
  assert.ok(board.scenes.every((scene) => scene.characters.includes("Rasta")));
  assert.equal(board.costs.find((line) => line.id === "characters")?.status, "reuse");
});

test("bakery christmas product request uses product style", () => {
  assert.equal(readMusicProductionStyle("Bakkerij met kerstproducten"), "product");
  const board = planMusicStoryboard({
    music: reggae,
    request: "Promoot mijn kerstproducten van de bakkerij.",
    products: ["kerststol"],
  });
  assert.equal(board.style, "product");
  assert.equal(board.scenes[0]?.productPlacement, "kerststol");
});

test("restaurant, salon, own music and silent videos stay generic", () => {
  assert.equal(readMusicProductionStyle("Restaurant met trending muziek"), "product");
  assert.equal(readMusicProductionStyle("Kapsalon met voor-en-na-beelden"), "before_after");
  const own = { ...reggae, source: "own_upload" as const, songClipId: null };
  const silent = planMusicStoryboard({ music: own, request: "Video zonder gesproken tekst", characters: [] });
  assert.equal(silent.costs.some((line) => line.id === "voice"), false);
  const speakers = planMusicStoryboard({ music: reggae, request: "Video met meerdere sprekers", characters: ["Rasta", "CHEFF"] });
  assert.equal(speakers.costs.some((line) => line.id === "voice"), true);
});

test("changing music after a storyboard keeps the same scene count when duration matches", () => {
  const first = planMusicStoryboard({ music: reggae, request: "Maak een reclamevideo", products: ["product"] });
  const second = replaceMusicKeepPicture({
    board: first,
    music: { ...reggae, title: "Ander nummer", source: "studio_library" },
  });
  assert.equal(first.scenes.length, second.scenes.length);
  assert.equal(first.scenes[0]?.action, second.scenes[0]?.action);
  assert.equal(second.scenes.at(-1)?.end, 22);
  assert.match(second.pictureReuseNote ?? "", /beeldmontage blijft hetzelfde/);
});

test("saved music selection survives parse after refresh", () => {
  const parsed = parseSelectedMusic(JSON.stringify(reggae));
  assert.equal(parsed?.title, "A Very Reggae Christmas");
  assert.equal(parsed?.clipDurationSeconds, 22);
});

test("episode 3 concept stays generic in the engine and keeps the approved opening", () => {
  const music = episode3FallbackMusic();
  assert.equal(music.clipDurationSeconds, EPISODE_3_KNOWN_FRAGMENT_SECONDS);
  const board = episode3Storyboard(music);
  const spoken = board.scenes.map((scene) => `${scene.dialogue ?? ""} ${scene.subtitle ?? ""}`).join(" ");
  assert.equal(board.title, "O DENNENBOOM");
  assert.equal(board.seconds, 35);
  assert.equal(episode3Variants().length, 1);
  assert.match(spoken, /Rasta… is dat nou een ehhh/);
  assert.match(spoken, /Zijn dat nou ehhh/);
  assert.match(spoken, /M’n kerstballen, man/);
  assert.match(spoken, /Maar er hangen er maar vijf/);
  assert.match(spoken, /Gisteren hingen er nog twintig/);
  assert.match(spoken, /Ik kén me mensen/);
  assert.match(spoken, /Ik ken m’n mensen/);
  assert.match(spoken, /Ontdek wat er bij jou in de buurt te vinden is op HomeCheff/);
  assert.doesNotMatch(spoken, /wietplant/i);
  assert.doesNotMatch(spoken, /CHEFF: Er hingen/);
  assert.equal(board.scenes.at(-1)?.end, 34.2);
  assert.equal(board.scenes.at(-1)?.id, "ep3-final-pose");
});

test("own upload keeps editable licensed preview rights", () => {
  const rights = musicRightsFor("own_upload");
  assert.equal(rights.editAllowed, true);
  assert.equal(rights.bakeIntoDownloadableMp4, true);
  assert.equal(rights.analysis.localAudioMeasurement, true);
});

test("the music library offers make, reuse and favorite after a track is chosen", () => {
  const library = readFileSync(path.join(process.cwd(), "src/components/studio-2/tiktok-music-library.tsx"), "utf8");
  assert.match(library, /Maak een video op dit nummer/);
  assert.match(library, /Gebruik bij bestaand project/);
  assert.match(library, /Bewaar als favoriet/);
  assert.match(library, /rememberSelectedMusic/);
});

test("a longer story does not loop tiktok music", () => {
  const board = planMusicStoryboard({
    music: reggae,
    request: "Maak een lange video",
    requestedSeconds: 40,
  });
  assert.equal(board.seconds, 22);
  assert.match(board.durationNote, /niet geloopt/);
});
