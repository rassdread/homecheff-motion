/**
 * Local edit of the accepted garden shots.
 * The clean film has no on-screen text. The final cut adds subtitles and an end card.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9";
const MEDIA = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";
const OUT = path.join(ROOT, "film");
const PARTS = path.join(OUT, "parts");
const FONT = "/tmp/hc-edit-font.ttf";

type Cut = {
  id: string;
  file: string;
  ss: number;
  t?: number;
  audio?: boolean;
  lead?: number;
  caption?: string;
};

const cuts: Cut[] = [
  { id: "pitch", file: "lipsync/rasta-pitch.mp4", ss: 0, audio: true, caption: "Kijk brother, alles zelf gekweekt!\\NHelemaal biologisch. Kan dit ook op HomeCheff?" },
  { id: "entrance", file: "motion/cheff-entrance.mp4", ss: 0.4, t: 1.15 },
  { id: "surprise", file: "lipsync/cheff-surprise.mp4", ss: 0, audio: true, caption: "Mon dieu! Rasta, niet dát soort planten!" },
  { id: "grown", file: "lipsync/rasta-grown.mp4", ss: 0, audio: true, caption: "Maar brother, het heet toch GROWN?" },
  { id: "beat", file: "motion/cheff-speak.mp4", ss: 0.6, t: 0.4 },
  { id: "punch", file: "lipsync/cheff-punchline.mp4", ss: 0, audio: true, caption: "GROWN, mon ami. Niet blowen!" },
  { id: "hold", file: "motion/cheff-speak.mp4", ss: 1.2, t: 0.35 },
  { id: "produce", file: "lipsync/cheff-produce.mp4", ss: 0, audio: true, caption: "Die tomaten, paprika's en pepers mogen er wél op!" },
  { id: "tomatoes", file: "lipsync/rasta-tomatoes.mp4", ss: 0, audio: true, caption: "Oké brother… tomaatjes dan!" },
  { id: "broer", file: "lipsync/rasta-broer.mp4", ss: 0, audio: true, caption: "Broer… kan jij niks doen?" },
  { id: "back", file: "motion/sergio-back.mp4", ss: 0.2, t: 1.15 },
  { id: "sergio", file: "lipsync/sergio-line-v2.mp4", ss: 0.5, audio: true, lead: 0.5, caption: "Ik maak die regels niet, man." },
  { id: "wink", file: "motion/sergio-wink.mp4", ss: 0.15, t: 1.55 },
  { id: "group", file: "motion/group-end.mp4", ss: 0.3, t: 3.5 },
];

function run(args: string[]) {
  try {
    execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
  } catch (error) {
    const stderr = error && typeof error === "object" && "stderr" in error ? String((error as { stderr: Buffer }).stderr) : "";
    throw new Error(stderr.split("\n").slice(-15).join("\n"));
  }
}

function duration(file: string): number {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
}

function assTime(seconds: number): string {
  const cent = Math.round(seconds * 100);
  const cs = cent % 100;
  const total = Math.floor(cent / 100);
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function frame(input: string, ss: number, length: number | undefined, out: string) {
  const args = ["-y", "-ss", ss.toFixed(3), "-i", input];
  if (length) args.push("-t", length.toFixed(3));
  args.push(
    "-an",
    "-vf", "fps=24,scale=1080:1620:flags=lanczos,format=yuv420p",
    "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
    out,
  );
  run(args);
}

function main() {
  mkdirSync(PARTS, { recursive: true });
  copyFileSync("/System/Library/Fonts/Supplemental/Arial Bold.ttf", FONT);
  writeFileSync(path.join(PARTS, "endcard.txt"), "Alles uit eigen tuin");
  const rows: Array<Cut & { start: number; length: number; part: string }> = [];
  let cursor = 0;
  for (const cut of cuts) {
    const source = path.join(ROOT, cut.file);
    const part = path.join(PARTS, `${cut.id}.mp4`);
    frame(source, cut.ss, cut.t, part);
    const length = duration(part);
    rows.push({ ...cut, start: cursor, length, part });
    cursor += length;
  }
  const list = path.join(PARTS, "clean.txt");
  writeFileSync(list, rows.map((row) => `file '${row.part}'`).join("\n"));
  const cleanVideo = path.join(PARTS, "clean-video.mp4");
  run(["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", cleanVideo]);

  const dialogues = rows.filter((row) => row.audio);
  const garden = path.join(MEDIA, "sfx-garden.mp3");
  const rustle = path.join(MEDIA, "sfx-rustle.mp3");
  const audioArgs = ["-y", "-i", cleanVideo];
  dialogues.forEach((row) => audioArgs.push("-i", path.join(ROOT, row.file)));
  audioArgs.push("-i", garden, "-i", rustle);
  const dialogueFilters = dialogues.map((row, index) => {
    const delay = Math.max(0, Math.round((row.start - (row.lead ?? 0)) * 1000));
    return `[${index + 1}:a]aresample=48000,adelay=${delay}|${delay},volume=1[d${index}]`;
  });
  const mixLabels = dialogues.map((_, index) => `[d${index}]`).join("");
  const gardenIndex = dialogues.length + 1;
  const rustleIndex = dialogues.length + 2;
  const filter = [
    ...dialogueFilters,
    `${mixLabels}amix=inputs=${dialogues.length}:normalize=0:duration=longest,apad=whole_dur=${cursor.toFixed(3)},asplit=2[dx][dxside]`,
    `[${gardenIndex}:a]aresample=48000,aloop=loop=-1:size=2000000000,atrim=0:${cursor.toFixed(3)},volume=0.22[amb]`,
    `[${rustleIndex}:a]aresample=48000,volume=0.18,atrim=0:1.2,apad=whole_dur=${cursor.toFixed(3)}[rus]`,
    "[amb][dxside]sidechaincompress=threshold=0.015:ratio=8:attack=25:release=350[ambd]",
    "[dx][ambd][rus]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.95,aresample=48000[a]",
  ].join(";");
  const clean = path.join(OUT, "alles-uit-eigen-tuin-schoon.mp4");
  run([...audioArgs, "-filter_complex", filter, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", clean]);

  writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(rows.map((row) => ({ id: row.id, start: Number(row.start.toFixed(3)), length: Number(row.length.toFixed(3)), caption: row.caption ?? null })), null, 2));
  console.log(JSON.stringify({ clean: duration(clean), picture: Number(cursor.toFixed(3)) }));
  return;
  const events = rows
    .filter((row) => row.caption)
    .map((row) => `Dialogue: 0,${assTime(row.start)},${assTime(row.start + row.length)},Default,,0,0,0,,${row.caption}`)
    .join("\n");
  const ass = path.join(PARTS, "ondertitel.ass");
  writeFileSync(ass, `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,58,&H00FFFFFF,&H000000FF,&H00000000,&HA0000000,-1,0,0,0,100,100,0,0,1,4,0,2,70,70,250,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events}
`);

  const cardStill = path.join(PARTS, "endcard.png");
  const card = path.join(PARTS, "endcard.mp4");
  run([
    "-y", "-ss", "1", "-i", path.join(ROOT, "motion/group-end.mp4"), "-frames:v", "1",
    "-filter_complex",
    `[0:v]scale=270:480,boxblur=16:2,scale=1080:1920,format=yuv420p,drawtext=fontfile=${FONT}:text=HomeCheff:fontsize=96:fontcolor=white:x=(w-text_w)/2:y=(h/2)-90,drawtext=fontfile=${FONT}:textfile=${path.join(PARTS, "endcard.txt")}:fontsize=46:fontcolor=white:x=(w-text_w)/2:y=(h/2)+30[v]`,
    "-map", "[v]", cardStill,
  ]);
  run(["-y", "-loop", "1", "-i", cardStill, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "2.6", "-vf", "fps=24,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", card]);
  const joined = path.join(PARTS, "with-card.txt");
  writeFileSync(joined, `file '${clean}'\nfile '${card}'\n`);
  const joinedVideo = path.join(PARTS, "with-card.mp4");
  run(["-y", "-f", "concat", "-safe", "0", "-i", joined, "-c", "copy", joinedVideo]);
  const final = path.join(OUT, "alles-uit-eigen-tuin.mp4");
  run(["-y", "-i", joinedVideo, "-vf", `ass=${ass}`, "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-c:a", "copy", "-pix_fmt", "yuv420p", final]);
  console.log(JSON.stringify({ clean: duration(clean), final: duration(final), picture: Number(cursor.toFixed(3)) }));
}

main();
