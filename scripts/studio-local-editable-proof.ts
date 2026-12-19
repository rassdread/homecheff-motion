/**
 * Local proof export for an editable customer project.
 * Uses the existing revision assembler. No provider and no HomeCheff production database.
 */
process.env.DATABASE_URL = "postgresql://sergioarrias@127.0.0.1:5432/homecheff_phase4d1";

import { spawnSync } from "node:child_process";
import { copyFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";

const PROJECT_ID = "local-editable-daily";
const root = process.cwd();
const dir = path.join(root, ".local-media", "creative", PROJECT_ID);
const stems = path.join(dir, "stems");

function ffmpeg(args: string[]): void {
  const ran = spawnSync("ffmpeg", ["-y", ...args], { encoding: "utf8" });
  if (ran.status !== 0) throw new Error(ran.stderr?.slice(-400) || "ffmpeg failed");
}

function meanVolume(file: string, frequency: number): number {
  const ran = spawnSync("ffmpeg", ["-i", file, "-af", `bandpass=f=${frequency}:width_type=h:w=30,volumedetect`, "-f", "null", "-"], { encoding: "utf8" });
  const match = `${ran.stderr}`.match(/mean_volume:\s*(-?\d+(?:\.\d+)?) dB/);
  if (!match) throw new Error(`no volume at ${frequency} for ${file}`);
  return Number(match[1]);
}

async function main(): Promise<void> {
  const { prisma } = await import("../src/lib/prisma");
  const { commitCustomerRevision } = await import("../src/server/studio/customer-local-revision");
  await mkdir(stems, { recursive: true });
  const clip = (name: string) => path.join(stems, name);
  const clips = [clip("clip-a.mp4", "red"), clip("clip-b.mp4", "green"), clip("clip-c.mp4", "blue")];
  const colors = ["0x8C3A2F", "0x2F6B4F", "0x243E66"];
  clips.forEach((file, index) => {
    ffmpeg(["-f", "lavfi", "-i", `color=c=${colors[index]}:s=320x180:d=1.4`, "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "veryfast", file]);
  });
  const list = path.join(stems, "clips.txt");
  await import("node:fs/promises").then((fs) => fs.writeFile(list, clips.map((file) => `file '${file}'`).join("\n")));
  const picture = path.join(stems, "picture.mp4");
  ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", picture]);
  const lineA = path.join(stems, "line-a.m4a");
  const lineB = path.join(stems, "line-b.m4a");
  const voice = path.join(stems, "voice.m4a");
  const music = path.join(stems, "music.m4a");
  const sfx = path.join(stems, "sfx.m4a");
  const logo = path.join(stems, "logo.png");
  ffmpeg(["-f", "lavfi", "-i", "sine=frequency=1000:duration=1.3:sample_rate=44100", "-c:a", "aac", lineA]);
  ffmpeg(["-f", "lavfi", "-i", "sine=frequency=1400:duration=1.3:sample_rate=44100", "-c:a", "aac", lineB]);
  ffmpeg(["-i", lineA, "-i", lineB, "-filter_complex", "[0:a]apad=pad_dur=0.3[a];[a][1:a]concat=n=2:v=0:a=1,apad=pad_dur=1.6[aout]", "-map", "[aout]", "-c:a", "aac", voice]);
  ffmpeg(["-f", "lavfi", "-i", "sine=frequency=200:duration=4.2:sample_rate=44100", "-c:a", "aac", music]);
  ffmpeg(["-f", "lavfi", "-i", "sine=frequency=3200:duration=0.12:sample_rate=44100", "-c:a", "aac", sfx]);
  ffmpeg(["-f", "lavfi", "-i", "color=c=0xFF00FF:s=64x64", "-frames:v", "1", logo]);

  const steve = await prisma.user.findUnique({ where: { email: "steve@homecheff.eu" }, select: { id: true } });
  if (!steve) throw new Error("steve missing");
  const sample = await prisma.projectRenderVersion.findFirst({ where: { project: { ownerId: steve.id } }, select: { sourceImageSetId: true } });
  if (!sample?.sourceImageSetId) throw new Error("image set missing");
  const other = await prisma.user.findUnique({ where: { email: "phase4d1-customer@localhost.test" }, select: { id: true } });
  const pictureFile = path.join(dir, "version-1.mp4");
  await copyFile(picture, pictureFile);
  const handoff = {
    creativeProduction: {
      customerLayers: {
        separateAudio: true,
        bakedText: false,
        picturePath: picture,
        voicePath: voice,
        musicPath: music,
        logoPath: logo,
        spoken: "Verse oogst. Tot vanavond.",
        subtitle: "Verse oogst",
        onscreen: "€24,95",
        website: "homecheff.eu",
        musicVolume: 1,
        editability: "full",
      },
      sourceLayers: [
        { kind: "clip", path: clips[0] },
        { kind: "clip", path: clips[1] },
        { kind: "clip", path: clips[2] },
        { kind: "voice", path: lineA },
        { kind: "voice", path: lineB },
        { kind: "music", path: music },
        { kind: "sfx", path: sfx },
        { kind: "logo", path: logo },
      ],
      versions: [{ number: 1, path: pictureFile }],
      preparedOnly: false,
    },
  };
  await prisma.animationProject.upsert({
    where: { id: PROJECT_ID },
    update: { title: "Dagelijkse proef", status: "completed", studioHandoffJson: handoff },
    create: {
      id: PROJECT_ID,
      ownerId: steve.id,
      title: "Dagelijkse proef",
      status: "completed",
      projectType: "classic",
      userPrompt: "creative-preset:dagelijkse-proef",
      instantOutputDurationSeconds: 4,
      studioHandoffJson: handoff,
    },
  });
  const existingSeed = await prisma.projectRenderVersion.findFirst({ where: { projectId: PROJECT_ID, renderVersionNumber: 1 } });
  const seed = existingSeed ?? await prisma.projectRenderVersion.create({
    data: {
      projectId: PROJECT_ID,
      renderVersionNumber: 1,
      kind: "initial",
      status: "completed",
      sourceImageSetId: sample.sourceImageSetId,
      isDefault: true,
      finalVideoUrl: `/api/studio/creative-production/media?projectId=${PROJECT_ID}&version=1`,
      promptSnapshot: { localProof: true },
      storyboardSnapshot: { role: "clean-picture" },
      settingsSnapshot: { role: "source" },
      versionNote: "Onbewerkt beeld, zonder tekst",
      completedAt: new Date(),
    },
  });
  const base = {
    userId: steve.id,
    projectId: PROJECT_ID,
    sourceVersionId: seed.id,
    spoken: "Verse oogst. Tot vanavond.",
    voiceVolume: 1,
    textSize: 4,
    textX: 0.5,
    textY: 0.72,
    textColor: "white",
    studioCredit: true,
    timecode: null,
    timecodeEnd: null,
    logoPath: logo,
  };
  const first = await commitCustomerRevision({
    ...base,
    instruction: "Eerste versie met prijs, twee ondertitels, logo rechts en eindkaart.",
    subtitle: "Verse oogst",
    onscreen: "€24,95",
    website: "homecheff.eu",
    musicVolume: 1,
    logoSide: "right",
    cues: [
      { text: "Verse oogst", start: 0.35, end: 1.55 },
      { text: "Tot vanavond", start: 1.9, end: 3.7 },
    ],
  });
  const undoneWebsite = "proef.example";
  const second = await commitCustomerRevision({
    ...base,
    sourceVersionId: seed.id,
    instruction: "Prijs €19,95, muziek 20 procent zachter, eerste ondertitel nieuw, logo links. Eindkaart ongedaan gemaakt.",
    subtitle: "Nu in de aanbieding",
    onscreen: "€19,95",
    website: "homecheff.eu",
    musicVolume: 0.8,
    logoSide: "left",
    cues: [
      { text: "Nu in de aanbieding", start: 0.35, end: 1.55 },
      { text: "Tot vanavond", start: 1.9, end: 3.7 },
    ],
  });
  const stored = await prisma.animationProject.findUnique({ where: { id: PROJECT_ID }, select: { studioHandoffJson: true } });
  const versions = (stored?.studioHandoffJson as { creativeProduction?: { versions?: Array<{ number: number; path: string }> } } | null)?.creativeProduction?.versions ?? [];
  const fileOf = (number: number) => versions.find((item) => item.number === number)?.path ?? "";
  const exportA = fileOf(first.versionNumber);
  const exportB = fileOf(second.versionNumber);
  const frames = path.join(dir, "frames");
  await mkdir(frames, { recursive: true });
  const grab = (file: string, at: string, name: string) => ffmpeg(["-ss", at, "-i", file, "-frames:v", "1", path.join(frames, name)]);
  grab(exportA, "0.6", "a-price.png");
  grab(exportA, "2.3", "a-second-line.png");
  grab(exportA, "3.9", "a-end.png");
  grab(exportB, "0.6", "b-price.png");
  grab(exportB, "2.3", "b-second-line.png");
  grab(exportB, "0.6", "b-logo.png");
  grab(exportB, "3.9", "b-end.png");
  const voiceBefore = await stat(voice);
  const film = await stat("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f19/definitief.mp4");
  const isolated = other ? await prisma.animationProject.count({ where: { id: PROJECT_ID, ownerId: other.id } }) : null;
  const seriesLeak = other ? await prisma.animationProject.count({ where: { ownerId: other.id, bundleKey: "wat-mag-er-op-homecheff" } }) : null;
  console.log(JSON.stringify({
    first,
    second,
    undoneWebsiteNotExported: undoneWebsite,
    musicDb: { before: meanVolume(exportA, 200), after: meanVolume(exportB, 200) },
    voiceDb: { before: meanVolume(exportA, 1000), after: meanVolume(exportB, 1000) },
    voiceBytes: voiceBefore.size,
    original4f19Bytes: film.size,
    isolated,
    seriesLeak,
    frames,
    exportA,
    exportB,
  }, null, 2));
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "failed");
  process.exit(1);
});
