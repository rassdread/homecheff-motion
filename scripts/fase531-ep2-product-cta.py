#!/usr/bin/env python3
"""Replace the marketplace card on Onder de lampen with a product CTA.

Local montage only. Picture, voices, music, lipsync and timing stay.
The previous Denzel E cut is not overwritten.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
SRC = Path("/tmp/fase515c/ep2/pictured.mp4")
PREVIOUS = Path("/tmp/fase515c/ep2/onder-de-lampen-e.mp4")
OUT = ROOT / ".local-media/fase531/ep2"
CREDIT = ROOT / "public/studio/official-series-outro/credit-outline.png"
STUDIO = ROOT / "public/studio/official-series-outro/studio-card.png"
END = ROOT / "public/studio/official-series-outro/overlay-1080x1920.png"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"

# Times from the Denzel E assembly report. Maker ends before the product line.
MAKER_START = 37.159
MAKER_END = 38.180
PRODUCT_START = 38.217
PRODUCT_END = 44.182
STUDIO_START = 44.182
STUDIO_END = 47.760
POSE_START = 47.810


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


def main() -> None:
    for path in [SRC, PREVIOUS, CREDIT, STUDIO, END]:
        if not path.exists():
            raise SystemExit(f"MISSING {path}")
    OUT.mkdir(parents=True, exist_ok=True)
    kept = OUT / "onder-de-lampen-e-previous.mp4"
    if not kept.exists():
        shutil.copy2(PREVIOUS, kept)

    full = OUT / "onder-de-lampen-e-product.mp4"
    text = ",".join([
        draw("Handgemaakt door Wioleta", FONT_BOLD, 34, "h*0.78", MAKER_START, MAKER_END),
        draw("@wioletasiwo · HomeCheff", FONT, 26, "h*0.815", MAKER_START, MAKER_END),
        draw("Ook zo’n handgemaakt boompje?", FONT, 30, "h*0.74", PRODUCT_START, PRODUCT_END),
        draw("Ontdek de boompjes op HomeCheff", FONT_BOLD, 32, "h*0.785", PRODUCT_START, PRODUCT_END),
        draw("homecheff.eu", FONT, 26, "h*0.830", PRODUCT_START, PRODUCT_END),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(SRC), "-i", str(CREDIT), "-i", str(STUDIO), "-i", str(END),
        "-filter_complex",
        (
            "[1:v]scale=420:-1[credit];"
            f"[0:v][credit]overlay=64:154:enable='lt(t,{POSE_START:.3f})'[base];"
            "[2:v]scale=1080:1920,format=rgba[studio];"
            "[3:v]format=rgba[end];"
            f"[base][studio]overlay=0:0:enable='between(t,{STUDIO_START:.3f},{STUDIO_END:.3f})'[withstudio];"
            f"[withstudio][end]overlay=0:0:enable='gte(t,{POSE_START:.3f})'[v];"
            f"[v]{text}[out]"
        ),
        "-map", "[out]", "-map", "0:a",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy",
        str(full),
    ])
    master = OUT / "onder-de-lampen-e-product-master.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(full), "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-c:a", "aac", "-b:a", "192k", str(master)])
    mobile = OUT / "onder-de-lampen-e-product-mobile.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(full), "-vf", "scale=720:-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-b:a", "128k", str(mobile)])
    last10 = OUT / "onder-de-lampen-e-product-last10.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-sseof", "-10", "-i", str(full), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", str(last10)])
    end = OUT / "end.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "39.5", "-i", str(full), "-frames:v", "1", str(end)])
    frames = OUT / "frames"
    frames.mkdir(exist_ok=True)
    for stamp in (37.4, 38.0, 39.5, 42.0, 45.5):
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", str(stamp), "-i", str(full), "-frames:v", "1", str(frames / f"t{stamp}.jpg")])
    report = {
        "episode": 2,
        "cta": "discover",
        "orderable": False,
        "productId": "b0cfeaa5-9978-47cf-b7bd-7a4d2ba0d0e9",
        "productUrl": "https://homecheff.eu/product/b0cfeaa5-9978-47cf-b7bd-7a4d2ba0d0e9",
        "duration": probe(full),
        "previous": str(kept),
        "full": str(full),
        "master": str(master),
        "mobile": str(mobile),
        "last10": str(last10),
        "maker": [MAKER_START, MAKER_END],
        "product": [PRODUCT_START, PRODUCT_END],
        "studio": [STUDIO_START, STUDIO_END],
    }
    (OUT / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
