#!/usr/bin/env python3
"""Brand Alles uit eigen tuin from the clean 4F.17 master. Leaves 4F.17 and 4F.19 untouched."""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio_credit_badge import credit_origin, write_badge

ROOT = Path(__file__).resolve().parents[1]
SRC = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f17/definitief.mp4")
PREVIOUS = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f19/definitief.mp4")
OUT = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f40/episode1"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def audio_md5(path: Path) -> str:
    return subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0", "-f", "md5", "-"], text=True).strip()


def main() -> None:
    if not SRC.exists():
        raise SystemExit("EPISODE1_CLEAN_MISSING")
    OUT.mkdir(parents=True, exist_ok=True)
    write_badge()
    original = OUT / "alles-uit-eigen-tuin-original.mp4"
    branded = OUT / "alles-uit-eigen-tuin-branded.mp4"
    shutil.copy2(SRC, original)
    x, y = credit_origin(1080, 1620)
    raw = subprocess.check_output([
        sys.executable, str(ROOT / "scripts/brand-existing-video.py"),
        "--source", str(SRC), "--dest", str(branded), "--credit", "on", "--x", str(x), "--y", str(y),
    ], text=True)
    report = json.loads(raw)
    copies = {
        original: CLIP / "alles-uit-eigen-tuin-original.mp4",
        branded: CLIP / "alles-uit-eigen-tuin-branded.mp4",
    }
    for source, dest in copies.items():
        shutil.copy2(source, dest)
    payload = {
        "source": str(SRC),
        "previousApproved": str(PREVIOUS),
        "originalDuration": probe_duration(original),
        "brandedDuration": probe_duration(branded),
        "originalAudio": audio_md5(SRC),
        "brandedAudio": audio_md5(branded),
        "previousAudio": audio_md5(PREVIOUS) if PREVIOUS.exists() else None,
        "credit": report,
        "preserved": [str(SRC), str(PREVIOUS)],
    }
    (OUT / "brand-report.json").write_text(json.dumps(payload, indent=2) + "\n")
    print(json.dumps(payload))


if __name__ == "__main__":
    main()
