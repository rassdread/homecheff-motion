import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { getResolvedFfprobePathSync, resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-ffmpeg-binaries";
import { mixStudioAudioLayers } from "@/lib/studio-audio-mix-ffmpeg";
import { comedySoundtrackCues, selectComedySoundtrack } from "@/lib/studio-comedy-soundtrack";
import { mixPlanFromSharedTimeline, buildSharedTimelineRenderPlan } from "@/lib/studio-shared-timeline-render";
import type { SharedTimelineConsumption } from "@/lib/studio-orchestrator-execution";
import { resolveFfmpegForTextOverlay, runFfmpegCapture } from "@/lib/video-ffmpeg-capability";
import { applySharedTimelineToMergedVideo } from "@/server/instant-premium/apply-shared-timeline";

const exec = promisify(execFile);

async function meanVolume(ffmpeg: string, file: string, start: number, duration: number): Promise<number> {
  const result = await runFfmpegCapture(
    ffmpeg,
    ["-ss", String(start), "-t", String(duration), "-i", file, "-af", "volumedetect", "-f", "null", "-"],
    { timeoutMs: 30_000 }
  );
  const match = result.output.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  assert.ok(match, result.output.slice(-400));
  return Number(match[1]);
}

describe("shared timeline acceptance", () => {
  it("mixes the catalog bed, ducks it, burns the subtitle and the end card", async () => {
    const selected = selectComedySoundtrack();
    assert.ok(selected);
    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "hc-timeline-"));
    const ffmpeg = await resolveFfmpegForTextOverlay();
    const videoPath = path.join(workDir, "plate.mp4");
    const silent = await runFfmpegCapture(
      ffmpeg,
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=0x1a3a2a:s=720x1280:d=6",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=stereo",
        "-shortest",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        videoPath,
      ],
      { timeoutMs: 30_000 }
    );
    assert.equal(silent.code, 0, silent.output.slice(-300));

    async function localOrGenerated(url: string, name: string, frequency: number): Promise<string> {
      const dest = path.join(workDir, name);
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(String(response.status));
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length < 1000) throw new Error("short");
        await fs.writeFile(dest, bytes);
        return dest;
      } catch {
        const tone = await runFfmpegCapture(
          ffmpeg,
          ["-y", "-f", "lavfi", "-i", `sine=frequency=${frequency}:duration=6`, "-c:a", "libmp3lame", dest],
          { timeoutMs: 20_000 }
        );
        assert.equal(tone.code, 0, tone.output.slice(-300));
        return dest;
      }
    }

    const musicPath = await localOrGenerated(selected.music.assetUrl, "funked-up.mp3", 110);
    const ambientPath = await localOrGenerated(selected.ambient.assetUrl, "forest.mp3", 180);
    const musicBytes = await fs.stat(musicPath);
    const ambientBytes = await fs.stat(ambientPath);
    assert.ok(musicBytes.size > 200_000, `music file was ${musicBytes.size} bytes`);
    assert.ok(ambientBytes.size > 200_000, `ambient file was ${ambientBytes.size} bytes`);
    const voicePath = path.join(workDir, "brother.mp3");
    const voice = await runFfmpegCapture(
      ffmpeg,
      ["-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-c:a", "libmp3lame", voicePath],
      { timeoutMs: 20_000 }
    );
    assert.equal(voice.code, 0, voice.output.slice(-300));

    const soundtrack = comedySoundtrackCues({
      durationSeconds: 6,
      discoveryStartSeconds: 3.2,
      discoveryDurationSeconds: 1.2,
    }).map((cue) => {
      if (cue.label === selected.music.trackId) return { ...cue, assetUrl: musicPath };
      if (cue.label === selected.ambient.trackId) return { ...cue, assetUrl: ambientPath };
      return cue;
    });
    const timeline: SharedTimelineConsumption = {
      durationSeconds: 6,
      video: [],
      dialogue: [
        {
          kind: "dialogue",
          sceneId: "garden",
          characterId: "cmxgs7euv001fkw08764lu15b",
          startSeconds: 0.6,
          durationSeconds: 2,
          label: "Kijk brother, alles zelf gekweekt!",
          assetUrl: voicePath,
        },
      ],
      narration: [],
      lipsync: [],
      music: soundtrack.filter((cue) => cue.kind === "music"),
      sfx: [],
      ambient: soundtrack.filter((cue) => cue.kind === "ambient"),
      subtitle: [
        {
          kind: "subtitle",
          sceneId: "garden",
          characterId: null,
          startSeconds: 0.6,
          durationSeconds: 2,
          label: "Kijk brother, alles zelf gekweekt!",
        },
      ],
      endCard: [
        {
          kind: "end_card",
          sceneId: null,
          characterId: null,
          startSeconds: 4.5,
          durationSeconds: 1.5,
          label: "Niet alles wat groeit, mag erop.",
        },
      ],
      joins: [],
    };

    const plan = buildSharedTimelineRenderPlan(timeline);
    const stemPath = path.join(workDir, "music-stem.aac");
    const stem = await mixStudioAudioLayers({
      musicPath,
      outputPath: stemPath,
      plan: {
        ...mixPlanFromSharedTimeline(plan),
        soundAudioUrl: null,
        discreteSfx: [],
      },
    });
    assert.equal(stem.ok, true);
    const open = await meanVolume(ffmpeg, stemPath, 0.2, 1);
    const stopped = await meanVolume(ffmpeg, stemPath, 3.3, 0.8);
    assert.ok(open > stopped + 12, `open ${open} dB, stopped ${stopped} dB`);
    console.info(`[timeline-acceptance] music ${musicBytes.size} bytes, open ${open} dB, stopped ${stopped} dB`);

    const applied = await applySharedTimelineToMergedVideo({
      mergedVideoPath: videoPath,
      workDir,
      timeline,
      width: 720,
      height: 1280,
    });
    assert.equal(applied.warnings.join(" "), "");
    assert.equal(applied.audioMixed, true);
    assert.equal(applied.subtitleBurned, true);
    assert.equal(applied.endCardBurned, true);
    assert.equal(applied.musicTrackId, "fm_oga_funked_up");

    await resolveFfmpegBinaries();
    const probe = await exec(getResolvedFfprobePathSync(), [
      "-v",
      "error",
      "-show_streams",
      "-of",
      "json",
      applied.outputVideoPath,
    ]);
    const streams = JSON.parse(probe.stdout) as {
      streams: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
    };
    const picture = streams.streams.find((stream) => stream.codec_type === "video");
    const audio = streams.streams.find((stream) => stream.codec_type === "audio");
    assert.equal(picture?.width, 720);
    assert.equal(picture?.height, 1280);
    assert.equal(audio?.codec_name, "aac");
    const stat = await fs.stat(applied.outputVideoPath);
    assert.ok(stat.size > 10_000);
  });
});
