/**
 * 4F.13 assembly. Uses the new reggae, opening, Sergio line and group ending.
 * The later wide smile is left out. No new provider call.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9";
const MEDIA = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";
const OUT = path.join(ROOT, "film/4f13");
const PARTS = path.join(OUT, "parts");
const MUSIC_SEEK = 0.85;

type Cut = {
  id: string;
  file: string;
  ss: number;
  t?: number;
  still?: boolean;
  crop?: string;
  audio?: boolean;
  gain?: number;
  audioFile?: string;
  lead?: number;
  caption?: string;
};

const cuts: Cut[] = [
  { id: "pitch", file: "lipsync/rasta-opening-4f13.mp4", ss: 0, audio: true, caption: "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?" },
  { id: "entrance", file: "motion/cheff-entrance-4f11.mp4", ss: 0.35, t: 1.2 },
  { id: "surprise", file: "lipsync/cheff-surprise-4f11.mp4", ss: 0, audio: true, gain: 3.72, caption: "Mon dieu! Rasta, niet dát soort planten!" },
  { id: "grown", file: "lipsync/rasta-grown.mp4", ss: 0, audio: true, caption: "Maar brother, het heet toch GROWN?" },
  { id: "bed", file: "vegetable-bed.png", ss: 0, t: 1.15, still: true },
  { id: "punch", file: "lipsync/cheff-punchline-4f11.mp4", ss: 0, audio: true, caption: "GROWN, mon ami. Niet blowen!" },
  { id: "hold", file: "motion/cheff-speak-4f11-close.mp4", ss: 0.3, t: 0.35 },
  { id: "produce", file: "lipsync/cheff-produce-4f11.mp4", ss: 0, audio: true, gain: 1.64, caption: "Die tomaten, paprika's en pepers mogen er wél op!" },
  { id: "tomatoes-say", file: "lipsync/rasta-tomatoes.mp4", ss: 0, t: 0.85, audio: true, audioFile: "audio/rasta-tomatoes.mp3", gain: 0.7, caption: "Oké brother… tomaatjes dan!" },
  { id: "tomatoes-show", file: "motion/rasta-basket-4f11.mp4", ss: 1.2, t: 1.4, crop: "700:1050:430:620" },
  { id: "broer", file: "lipsync/rasta-broer.mp4", ss: 0, audio: true, caption: "Broer… kan jij niks doen?" },
  { id: "back", file: "motion/sergio-back.mp4", ss: 0.2, t: 1.15 },
  { id: "sergio", file: "lipsync/sergio-dry-4f13.mp4", ss: 0, audio: true, caption: "Ik maak die regels niet, man." },
  { id: "sergio-after", file: "motion/sergio-presence-4f13.mp4", ss: 1.7, t: 1.15 },
  { id: "group", file: "motion/group-dance-4f13.mp4", ss: 0, t: 2.05 },
];

function run(args: string[]) {
  try {
    execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
  } catch (error) {
    const stderr = error && typeof error === "object" && "stderr" in error ? String((error as { stderr: Buffer }).stderr) : "";
    throw new Error(stderr.split("\n").slice(-18).join("\n"));
  }
}

function duration(file: string): number {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
}

function frame(cut: Cut, out: string) {
  const source = path.join(ROOT, cut.file);
  if (cut.still) {
    run(["-y", "-loop", "1", "-i", source, "-t", (cut.t ?? 1).toFixed(3), "-an", "-vf", "fps=24,scale=1080:1620:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", out]);
    return;
  }
  const args = ["-y", "-ss", cut.ss.toFixed(3), "-i", source];
  if (cut.t) args.push("-t", cut.t.toFixed(3));
  const vf = cut.crop
    ? `crop=${cut.crop},fps=24,scale=1080:1620:flags=lanczos,format=yuv420p`
    : "fps=24,scale=1080:1620:flags=lanczos,format=yuv420p";
  args.push("-an", "-vf", vf, "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", out);
  run(args);
}

function mix(video: string, rows: Array<Cut & { start: number; length: number }>, cursor: number, music: boolean, out: string) {
  const dialogues = rows.filter((row) => row.audio);
  const garden = path.join(MEDIA, "sfx-garden.mp3");
  const musicFile = path.join(OUT, "reggae-instrumental.mp3");
  const args = ["-y", "-i", video];
  dialogues.forEach((row) => args.push("-i", path.join(ROOT, row.audioFile ?? row.file)));
  args.push("-i", garden);
  if (music) args.push("-i", musicFile);
  const dialogueFilters = dialogues.map((row, index) => {
    const delay = Math.max(0, Math.round((row.start - (row.lead ?? 0)) * 1000));
    const gain = row.gain ?? 1;
    return `[${index + 1}:a]aresample=48000,adelay=${delay}|${delay},volume=${gain}[d${index}]`;
  });
  const gardenIndex = dialogues.length + 1;
  const musicIndex = gardenIndex + 1;
  const punch = rows.find((row) => row.id === "punch");
  let musicLevel = "0.8";
  for (const row of dialogues) {
    const start = Math.max(0, row.start - (row.lead ?? 0));
    const end = row.id === "punch" && punch ? punch.start + 2.4 : start + row.length + (row.lead ?? 0);
    const level = row.id === "punch" ? "0.04" : "0.16";
    musicLevel = `if(between(t\\,${start.toFixed(3)}\\,${end.toFixed(3)})\\,${level}\\,${musicLevel})`;
  }
  const musicEnd = (MUSIC_SEEK + cursor).toFixed(3);
  const filter = [
    ...dialogueFilters,
    `${dialogues.map((_, index) => `[d${index}]`).join("")}amix=inputs=${dialogues.length}:normalize=0:duration=longest,apad=whole_dur=${cursor.toFixed(3)}[dx]`,
    `[${gardenIndex}:a]aresample=48000,aloop=loop=-1:size=2000000000,atrim=0:${cursor.toFixed(3)},volume=${music ? "0.35" : "0.8"}[amb]`,
    music
      ? `[${musicIndex}:a]aresample=48000,atrim=${MUSIC_SEEK.toFixed(3)}:${musicEnd},asetpts=PTS-STARTPTS,volume='${musicLevel}'[mus]`
      : "",
    music
      ? "[dx][amb][mus]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.95,aresample=48000[a]"
      : "[dx][amb]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95,aresample=48000[a]",
  ].filter(Boolean).join(";");
  run([...args, "-filter_complex", filter, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out]);
}

function slice(src: string, ss: number, length: number, dest: string) {
  run(["-y", "-i", src, "-ss", ss.toFixed(3), "-t", length.toFixed(3), "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", dest]);
}

function main() {
  mkdirSync(PARTS, { recursive: true });
  const rows: Array<Cut & { start: number; length: number; part: string }> = [];
  let cursor = 0;
  for (const cut of cuts) {
    const part = path.join(PARTS, `${cut.id}.mp4`);
    frame(cut, part);
    const length = duration(part);
    rows.push({ ...cut, start: cursor, length, part });
    cursor += length;
  }
  const list = path.join(PARTS, "picture.txt");
  writeFileSync(list, rows.map((row) => `file '${row.part}'`).join("\n"));
  const picture = path.join(PARTS, "picture.mp4");
  run(["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", picture]);
  const voices = path.join(OUT, "animatie-stemmen.mp4");
  const mixed = path.join(OUT, "animatie-muziek.mp4");
  mix(picture, rows, cursor, false, voices);
  mix(picture, rows, cursor, true, mixed);
  const timeline = rows.map((row) => ({
    id: row.id,
    start: Number(row.start.toFixed(3)),
    length: Number(row.length.toFixed(3)),
    caption: row.caption ?? null,
  }));
  writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
  const review = path.join(OUT, "beoordeling");
  mkdirSync(review, { recursive: true });
  const old = path.join(ROOT, "film/4f12/animatie-muziek.mp4");
  const span = (id: string) => {
    const row = timeline.find((item) => item.id === id);
    if (!row) throw new Error(id);
    return row;
  };
  const pitch = span("pitch");
  const sergio = span("sergio");
  const after = span("sergio-after");
  const group = span("group");
  slice(mixed, pitch.start, pitch.length, path.join(review, "opening-nieuw.mp4"));
  slice(old, 0, 5.708, path.join(review, "opening-oud.mp4"));
  slice(mixed, sergio.start, after.start + after.length - sergio.start, path.join(review, "sergio-nieuw.mp4"));
  slice(old, 23.208, 1.167, path.join(review, "sergio-oud.mp4"));
  slice(mixed, after.start, after.length, path.join(review, "gezicht-nieuw.mp4"));
  slice(old, 24.375, 1.5, path.join(review, "gezicht-oud.mp4"));
  slice(mixed, group.start, group.length, path.join(review, "eind-nieuw.mp4"));
  slice(old, 25.875, 3.583, path.join(review, "eind-oud.mp4"));
  console.log(JSON.stringify({ voices: duration(voices), mixed: duration(mixed), picture: Number(cursor.toFixed(3)) }));
}

main();
