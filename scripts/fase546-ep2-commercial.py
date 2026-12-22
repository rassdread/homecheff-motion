#!/usr/bin/env python3
"""Replace the Onder de lampen commercial with a product close.

Keeps the story through the last spoken syllable.
Removes Sergio's commercial scene, the old marketplace speech and the extra end wait.
Does not generate a new voice. Reuses the approved Emma Studio take.
The previous master is not overwritten.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
SRC = ROOT / ".local-media/fase546/sources/onder-de-lampen-v3.mp4"
MUSIC = ROOT / ".local-media/fase546/sources/onder-de-lampen-music-v73.wav"
EMMA = ROOT / ".local-media/fase546/audio/emma-studio-vo.wav"
PRODUCTS = ROOT / ".local-media/fase546/products"
OUT = ROOT / ".local-media/fase546/ep2"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"

STORY_END = 36.20
POSE_START = 47.81
PRODUCT_SECONDS = 5.20
POSE_SECONDS = 4.40


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip())


def draw(text: str, font: str, size: int, y: str, start: float, end: float) -> str:
    safe = text.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    return (
        f"drawtext=fontfile='{font}':text='{safe}':x=(w-text_w)/2:y={y}:fontsize={size}:"
        f"fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:"
        f"enable='between(t,{start:.3f},{end:.3f})'"
    )


def still(src: Path, dest: Path, seconds: float) -> None:
    frames = max(1, int(round(seconds * 24)))
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-loop", "1", "-i", str(src),
        "-vf",
        "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,"
        f"zoompan=z='min(zoom+0.0008,1.06)':d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=24,"
        "format=yuv420p",
        "-frames:v", str(frames), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(dest),
    ])


def main() -> None:
    for path in [SRC, MUSIC, EMMA]:
        if not path.exists():
            raise SystemExit(f"MISSING {path}")
    OUT.mkdir(parents=True, exist_ok=True)
    previous = OUT / "onder-de-lampen-v3-previous.mp4"
    if not previous.exists():
        shutil.copy2(SRC, previous)

    story_v = OUT / "story.mp4"
    story_a = OUT / "story.m4a"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(SRC), "-t", f"{STORY_END:.3f}",
        "-vf", "scale=1080:1920,fps=24,format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(story_v),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(SRC), "-t", f"{STORY_END:.3f}",
        "-vn", "-ac", "2", "-ar", "48000", "-c:a", "aac", str(story_a),
    ])

    shots = [
        PRODUCTS / "1fec5f66-f27f-49b1-8a51-9f492cbaa323-0.jpg",
        PRODUCTS / "710bb3c0-5145-4d2b-97b1-d79b4d1b383b-0.jpg",
        PRODUCTS / "6115e348-69c5-41f9-a82f-703e93f76a18-0.jpg",
        PRODUCTS / "9d9f8624-95eb-4161-af65-61eac265ddb0-1.jpg",
    ]
    each = PRODUCT_SECONDS / len(shots)
    product_parts: list[Path] = []
    for index, shot in enumerate(shots):
        if not shot.exists():
            raise SystemExit(f"MISSING {shot}")
        part = OUT / f"product-{index}.mp4"
        still(shot, part, each)
        product_parts.append(part)
    product_list = OUT / "product.txt"
    product_list.write_text("".join(f"file '{part}'\n" for part in product_parts))
    product_raw = OUT / "product-raw.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(product_list), "-c", "copy", str(product_raw)])

    product_v = OUT / "product.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(product_raw),
        "-vf", ",".join([
            draw("Handgemaakt door Wioleta", FONT, 24, "h*0.035", 0, PRODUCT_SECONDS),
            draw("@wioletasiwo · HomeCheff", FONT, 20, "h*0.062", 0, PRODUCT_SECONDS),
            draw("Ook zo’n handgemaakt boompje?", FONT_BOLD, 28, "h*0.905", 0.15, PRODUCT_SECONDS),
            draw("Bestel ’m op HomeCheff!", FONT_BOLD, 28, "h*0.938", 0.15, PRODUCT_SECONDS),
            draw("homecheff.eu", FONT, 22, "h*0.968", 0.15, PRODUCT_SECONDS),
        ]),
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(product_v),
    ])

    pose_v = OUT / "pose.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{POSE_START:.3f}", "-i", str(SRC), "-t", f"{POSE_SECONDS:.3f}",
        "-vf", "scale=1080:1920,fps=24,format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(pose_v),
    ])

    picture_list = OUT / "picture.txt"
    picture_list.write_text(f"file '{story_v}'\nfile '{product_v}'\nfile '{pose_v}'\n")
    picture = OUT / "picture.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(picture_list), "-c", "copy", str(picture)])

    duration = probe(picture)
    close_seconds = duration - STORY_END
    music = OUT / "close-music.m4a"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", "36.20", "-i", str(MUSIC),
        "-af", f"atrim=duration={close_seconds:.3f},afade=t=out:st={max(0.2, close_seconds - 1.2):.3f}:d=1.2,volume=0.55",
        "-ac", "2", "-ar", "48000", "-c:a", "aac", str(music),
    ])
    emma = OUT / "emma.m4a"
    emma_delay = PRODUCT_SECONDS + 0.15
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(EMMA),
        "-af", f"adelay={int(emma_delay * 1000)}|{int(emma_delay * 1000)},apad=pad_dur={close_seconds:.3f},atrim=duration={close_seconds:.3f}",
        "-ac", "2", "-ar", "48000", "-c:a", "aac", str(emma),
    ])
    close_a = OUT / "close.m4a"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(music), "-i", str(emma),
        "-filter_complex", "[0:a][1:a]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]",
        "-map", "[a]", "-c:a", "aac", str(close_a),
    ])
    soundtrack = OUT / "soundtrack.m4a"
    audio_list = OUT / "audio.txt"
    audio_list.write_text(f"file '{story_a}'\nfile '{close_a}'\n")
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(audio_list), "-c", "copy", str(soundtrack)])

    full = OUT / "onder-de-lampen-commercial.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-i", str(soundtrack),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-af", "apad", "-t", f"{duration:.3f}", str(full),
    ])
    master = OUT / "onder-de-lampen-commercial-master.mp4"
    mobile = OUT / "onder-de-lampen-commercial-mobile.mp4"
    last12 = OUT / "onder-de-lampen-commercial-last12.mp4"
    shutil.copy2(full, master)
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(full),
        "-vf", "scale=720:1280", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", str(mobile),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{max(0, probe(full) - 12):.3f}", "-i", str(full),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", str(last12),
    ])
    end = OUT / "end.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{probe(full) - 0.4:.3f}", "-i", str(full), "-frames:v", "1", str(end)])
    frames = OUT / "frames"
    frames.mkdir(exist_ok=True)
    for stamp in (35.6, 36.4, 37.8, 39.4, 41.6, 43.2, 45.2):
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{stamp:.2f}", "-i", str(full), "-frames:v", "1", str(frames / f"t{stamp:.1f}.jpg")])

    report = {
        "episode": 2,
        "previousDuration": 52.388,
        "duration": round(probe(full), 3),
        "storyEnd": STORY_END,
        "productSeconds": PRODUCT_SECONDS,
        "poseSeconds": POSE_SECONDS,
        "commercialSeconds": round(probe(full) - STORY_END, 3),
        "commercialVoice": "Emma studio take reused; product sentence not recorded",
        "emmaVoiceId": "9HBoEQ8LqyvVZFYDodnr",
        "productVoiceGenerated": False,
        "providerCostUsd": 0,
        "full": str(full),
        "master": str(master),
        "mobile": str(mobile),
        "last12": str(last12),
        "previous": str(previous),
    }
    (OUT / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
