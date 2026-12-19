import { mkdir, copyFile, access } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { tiktokExportPolicy } from "@/lib/tiktok/export-policy";
import { requireFfmpegPath } from "@/lib/ffmpeg/resolve-app-ffmpeg";

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg_exit_${code}`))));
  });
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

export async function prepareTikTokExport(input: {
  userId: string;
  sourceVideo: string;
  voicePath?: string | null;
  sfxPath?: string | null;
  ambiencePath?: string | null;
  picturePath?: string | null;
  removeOriginalBackgroundMusic?: boolean;
}): Promise<{ filePath: string; usedSeparateAudio: boolean; watermarkAdded: boolean }> {
  const policy = tiktokExportPolicy();
  const dir = path.join(process.cwd(), ".local-media", "tiktok", "exports", input.userId);
  await mkdir(dir, { recursive: true });
  const stem = input.removeOriginalBackgroundMusic ? "tiktok-export-no-bed" : "tiktok-export";
  const filePath = path.join(dir, `${stem}.mp4`);
  const ffmpeg = await requireFfmpegPath();
  const picture = input.picturePath && await exists(input.picturePath) ? input.picturePath : input.sourceVideo;
  const voice = input.voicePath && await exists(input.voicePath) ? input.voicePath : localDemoStemCandidates().dialogue;
  const sfx = input.sfxPath && await exists(input.sfxPath) ? input.sfxPath : localDemoStemCandidates().effects;
  const ambience = input.ambiencePath && await exists(input.ambiencePath) ? input.ambiencePath : localDemoStemCandidates().ambience;

  if (input.removeOriginalBackgroundMusic && await exists(picture) && await exists(voice)) {
    const args = ["-y", "-i", picture, "-i", voice];
    const mixInputs = ["[1:a]"];
    if (await exists(sfx)) {
      args.push("-i", sfx);
      mixInputs.push(`[${mixInputs.length + 1}:a]`);
    }
    if (await exists(ambience)) {
      args.push("-i", ambience);
      mixInputs.push(`[${mixInputs.length + 1}:a]`);
    }
    if (mixInputs.length > 1) {
      args.push("-filter_complex", `${mixInputs.join("")}amix=inputs=${mixInputs.length}:duration=longest:dropout_transition=0[a]`, "-map", "0:v", "-map", "[a]");
    } else {
      args.push("-map", "0:v", "-map", "1:a");
    }
    args.push("-c:v", "copy", "-c:a", "aac", "-shortest", "-movflags", "+faststart", filePath);
    await run(ffmpeg, args);
    return { filePath, usedSeparateAudio: true, watermarkAdded: policy.addStudioWatermark };
  }

  if (!(await exists(input.sourceVideo))) {
    throw new Error("source_video_missing");
  }
  await copyFile(input.sourceVideo, filePath);
  return { filePath, usedSeparateAudio: false, watermarkAdded: false };
}

export function localDemoVideoCandidates(): string[] {
  const root = path.join(process.cwd(), ".local-media", "orders", "approved-opening", "clip");
  return [
    path.join(root, "onder-de-lampen-zonder-studio-v73.mp4"),
    path.join(root, "onder-de-lampen-clean-v73.mp4"),
    path.join(root, "onder-de-lampen-preview-v73.mp4"),
  ];
}

export function localDemoStemCandidates(): { dialogue: string; effects: string; ambience: string; music: string } {
  const root = path.join(process.cwd(), ".local-media", "orders", "approved-opening", "clip");
  return {
    dialogue: path.join(root, "onder-de-lampen-dialogue-v73.wav"),
    effects: path.join(root, "onder-de-lampen-effects-v73.wav"),
    ambience: path.join(root, "onder-de-lampen-ambience-v73.wav"),
    music: path.join(root, "onder-de-lampen-music-v73.wav"),
  };
}
