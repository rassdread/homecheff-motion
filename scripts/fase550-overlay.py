#!/usr/bin/env python3
"""Fase 5.50: add episode labels as a local text overlay.

Only the picture changes. The original audio stream is copied without re-encoding.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
OUT = ROOT / ".local-media/fase550"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

EPISODES = [
    {
        "key": "ep1",
        "stem": "alles-uit-eigen-tuin",
        "source": ROOT / ".local-media/fase549/ep1/alles-uit-eigen-tuin.mp4",
        "label": "Deel 1",
        "subtitle": None,
        "duration": 39.208,
    },
    {
        "key": "ep2",
        "stem": "onder-de-lampen",
        "source": ROOT / ".local-media/fase549/ep2/onder-de-lampen.mp4",
        "label": "Deel 2",
        "subtitle": None,
        "duration": 51.708,
    },
    {
        "key": "ep3",
        "stem": "o-dennenboom",
        "source": ROOT / ".local-media/fase548/ep3/o-dennenboom.mp4",
        "label": "Deel 3",
        "subtitle": "Kerstspecial",
        "duration": 41.930,
    },
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip())


def audio_md5(path: Path) -> str:
    return subprocess.check_output(
        [FFMPEG, "-hide_banner", "-loglevel", "error", "-i", str(path), "-map", "0:a", "-c", "copy", "-f", "md5", "-"],
        text=True,
    ).strip()


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fade_alpha() -> str:
    # Quiet fade-in, hold, fade-out. Fully gone at 3.00 s.
    return (
        "if(lt(t,0.35),t/0.35,"
        "if(lt(t,2.65),1,"
        "if(lt(t,3.00),(3.00-t)/0.35,0)))"
    )


def draw(text: str, size: int, y: int) -> str:
    safe = text.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    return (
        f"drawtext=fontfile='{FONT_BOLD}':text='{safe}':x=(w-text_w)/2:y={y}:fontsize={size}:"
        f"fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:"
        f"alpha='{fade_alpha()}':enable='lt(t,3.00)'"
    )


def overlay_episode(episode: dict) -> dict:
    source = Path(episode["source"])
    work = OUT / episode["key"]
    work.mkdir(parents=True, exist_ok=True)
    stem = episode["stem"]
    full = work / f"{stem}.mp4"
    master = work / f"{stem}-master.mp4"
    mobile = work / f"{stem}-mobile.mp4"

    filters = [draw(episode["label"], 58, 52)]
    if episode["subtitle"]:
        filters.append(draw(episode["subtitle"], 36, 118))

    before_audio = audio_md5(source)
    before_duration = probe(source)
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(source),
        "-vf", ",".join(filters),
        "-map", "0:v", "-map", "0:a",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-c:a", "copy",
        "-movflags", "+faststart",
        str(full),
    ])
    run(["cp", str(full), str(master)])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(full),
        "-vf", "scale=720:-2",
        "-map", "0:v", "-map", "0:a",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "copy",
        "-movflags", "+faststart",
        str(mobile),
    ])
    end = work / "end.jpg"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{max(0.0, probe(full) - 0.35):.3f}", "-i", str(full),
        "-frames:v", "1", str(end),
    ])

    after_audio = audio_md5(full)
    mobile_audio = audio_md5(mobile)
    after_duration = probe(full)
    if before_audio != after_audio or before_audio != mobile_audio:
        raise SystemExit(f"AUDIO_CHANGED_{episode['key']}")
    if abs(after_duration - before_duration) > 0.02:
        raise SystemExit(f"DURATION_CHANGED_{episode['key']} {before_duration} -> {after_duration}")

    report = {
        "episode": episode["key"],
        "label": episode["label"],
        "subtitle": episode["subtitle"],
        "source": str(source),
        "sourceSha256": file_sha256(source),
        "durationBefore": round(before_duration, 3),
        "durationAfter": round(after_duration, 3),
        "audioMd5Before": before_audio,
        "audioMd5After": after_audio,
        "audioIdentical": True,
        "full": str(full),
        "master": str(master),
        "mobile": str(mobile),
        "end": str(end),
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def main() -> None:
    missing = [str(episode["source"]) for episode in EPISODES if not Path(episode["source"]).exists()]
    if missing:
        raise SystemExit("MISSING " + ", ".join(missing))
    locked = {
        str(ROOT / ".local-media/fase549/ep1/alles-uit-eigen-tuin.mp4"): file_sha256(ROOT / ".local-media/fase549/ep1/alles-uit-eigen-tuin.mp4"),
        str(ROOT / ".local-media/fase549/ep2/onder-de-lampen.mp4"): file_sha256(ROOT / ".local-media/fase549/ep2/onder-de-lampen.mp4"),
        str(ROOT / ".local-media/fase548/ep3/o-dennenboom.mp4"): file_sha256(ROOT / ".local-media/fase548/ep3/o-dennenboom.mp4"),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    reports = {episode["key"]: overlay_episode(episode) for episode in EPISODES}
    after = {path: file_sha256(Path(path)) for path in locked}
    if after != locked:
        raise SystemExit("SOURCE_EXPORTS_CHANGED")
    reports["sourcesUnchanged"] = True
    (OUT / "overlay-report.json").write_text(json.dumps(reports, indent=2))
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
