/**
 * Registers existing local test media on the phase 4D.1 customer project.
 * The old files lived in the macOS temp folder and are gone.
 * This does not point the customer player at a research film.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const database = process.env.DATABASE_URL ?? "";
if (!database.includes("127.0.0.1") && !database.includes("localhost")) {
  throw new Error("LOCAL_DATABASE_REQUIRED");
}
if (!database.includes("homecheff_phase4d1")) {
  throw new Error("LOCAL_DATABASE_REQUIRED");
}

const root = process.cwd();
const clip = path.join(root, "public/fixtures/phase4f2a-clip.mp4");
const tone = path.join(root, "public/fixtures/phase4f2a-tone.wav");
const music = path.join(root, "tmp/free-music-masters/fm_oga_happy_clappy_loop.wav");
for (const file of [clip, tone, music]) {
  if (!statSync(file).isFile()) throw new Error(`missing ${file}`);
}

function ffmpeg(args: string[]) {
  const ran = spawnSync("ffmpeg", args, { encoding: "utf8" });
  if (ran.status !== 0) {
    throw new Error(ran.stderr?.slice(-400) || "ffmpeg failed");
  }
}

const prisma = new PrismaClient();
async function main() {
const user = await prisma.user.findUnique({ where: { email: "phase4d1-customer@localhost.test" } });
if (!user) throw new Error("customer missing");
const project = await prisma.animationProject.findFirst({
  where: { id: "cmxoxj28500072jb1lk2bet8y", ownerId: user.id },
  include: { renderVersions: true },
});
if (!project) throw new Error("project missing");
const version = project.renderVersions.find((row) => row.renderVersionNumber === 1);
if (!version) throw new Error("version missing");

const dir = path.join(root, ".local-media", "creative", project.id);
mkdirSync(dir, { recursive: true });
const picture = path.join(dir, "picture.mp4");
const voice = path.join(dir, "voice.m4a");
const musicOut = path.join(dir, "music.m4a");
const video = path.join(dir, "version-1.mp4");
ffmpeg(["-y", "-stream_loop", "-1", "-i", clip, "-t", "8", "-vf", "scale=640:360", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", picture]);
ffmpeg(["-y", "-stream_loop", "-1", "-i", tone, "-t", "8", "-c:a", "aac", voice]);
ffmpeg(["-y", "-stream_loop", "-1", "-i", music, "-t", "8", "-c:a", "aac", musicOut]);
ffmpeg([
  "-y", "-i", picture, "-i", voice, "-i", musicOut,
  "-filter_complex", "[1:a]volume=1[a1];[2:a]volume=1[a2];[a1][a2]amix=inputs=2:duration=first:dropout_transition=0[a]",
  "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-shortest", "-movflags", "+faststart", video,
]);
writeFileSync(path.join(dir, "spoken.txt"), "GROWN, mon ami. Niet blown!\n");
writeFileSync(path.join(dir, "subtitle.txt"), "GROWN, mon ami. Niet blowen!\n");

const handoff = (project.studioHandoffJson ?? {}) as { creativeProduction?: Record<string, unknown> };
const creative = { ...(handoff.creativeProduction ?? {}) };
const versions = Array.isArray(creative.versions) ? [...(creative.versions as Array<Record<string, unknown>>)] : [];
const existing = versions.findIndex((row) => row.number === 1);
const row = { number: 1, path: video, versionId: version.id };
if (existing >= 0) versions[existing] = { ...versions[existing], ...row };
else versions.push(row);
creative.versions = versions;
creative.motionPath = picture;
creative.voicePath = voice;
creative.musicPath = musicOut;
creative.customerLayers = {
  spoken: "GROWN, mon ami. Niet blown!",
  subtitle: "GROWN, mon ami. Niet blowen!",
  website: "",
  musicVolume: 1,
  voiceVolume: 1,
  separateAudio: true,
  bakedText: false,
  picturePath: picture,
  voicePath: voice,
  musicPath: musicOut,
};
await prisma.animationProject.update({
  where: { id: project.id },
  data: { studioHandoffJson: { ...handoff, creativeProduction: creative } },
});
console.log(JSON.stringify({ projectId: project.id, video, bytes: statSync(video).size }));
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await prisma.$disconnect();
  process.exit(1);
}).then(() => prisma.$disconnect());
