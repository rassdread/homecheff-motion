#!/usr/bin/env python3
"""Assemble Onder de lampen v7.3. Keeps v7.2 picture and v7.1 audio. Moves Sergio promo text and burns Studio credit."""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
P37 = PROD / "prod-51f37"
P40 = PROD / "prod-51f40"
OUT = P40 / "deliver"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
CLEAN_V72 = CLIP / "onder-de-lampen-clean-v72.mp4"
PREVIEW_V72 = CLIP / "onder-de-lampen-preview-v72.mp4"
AUDIO_V71 = SPEECH / "complete-v71.wav"
MARK = ROOT / "public/homecheff-globe-man.png"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"
AUDIO_SECONDS = 46.186
CREDIT_TEXT = "Gemaakt met HomeCheff Studio"
# TikTok/Reels/Shorts top-left safe inset on 1080x1920.
CREDIT_X = 64
CREDIT_Y = 150
PROMO_Y = 1460


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def write_progress(step: str, extra: dict | None = None) -> None:
    P40.mkdir(parents=True, exist_ok=True)
    payload = {"phase": "5.1F.7.3", "step": step, **(extra or {})}
    (P40 / "progress-51f40.json").write_text(json.dumps(payload, indent=2) + "\n")


def card(path: Path, lines: list[tuple[str, ImageFont.FreeTypeFont]], y: int) -> None:
    im = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    yy = y
    for text, font in lines:
        bbox = draw.textbbox((0, 0), text, font=font)
        tw = bbox[2] - bbox[0]
        x = (1080 - tw) // 2
        draw.rounded_rectangle((x - 22, yy - 10, x + tw + 22, yy + (bbox[3] - bbox[1]) + 16), radius=16, fill=(12, 10, 8, 186))
        draw.text((x, yy), text, font=font, fill=(255, 255, 255, 255))
        yy += (bbox[3] - bbox[1]) + 26
    im.save(path)


def globe(height: int) -> Image.Image:
    image = Image.open(MARK).convert("RGBA")
    width, tall = image.size
    pixels = image.load()
    seen = bytearray(width * tall)
    stack = [(x, 0) for x in range(width)] + [(x, tall - 1) for x in range(width)]
    stack += [(0, y) for y in range(tall)] + [(width - 1, y) for y in range(tall)]
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= width or y >= tall:
            continue
        index = y * width + x
        if seen[index]:
            continue
        seen[index] = 1
        red, green, blue, _alpha = pixels[x, y]
        if min(red, green, blue) <= 232:
            continue
        pixels[x, y] = (red, green, blue, 0)
        stack.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    image = image.crop(image.getbbox())
    image.thumbnail((height, height), Image.Resampling.LANCZOS)
    return image


def credit_plate() -> Path:
    glyph = globe(36)
    font = ImageFont.truetype(FONT, 24)
    probe = ImageDraw.Draw(Image.new("RGBA", (4, 4)))
    text_w, text_h = probe.textbbox((0, 0), CREDIT_TEXT, font=font)[2:]
    pad, gap = 12, 8
    width = pad + glyph.width + gap + text_w + pad
    height = max(glyph.height, text_h) + pad
    badge = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    pen = ImageDraw.Draw(badge)
    pen.rounded_rectangle((0, 0, width - 1, height - 1), radius=12, fill=(8, 10, 14, 168))
    badge.alpha_composite(glyph, (pad, (height - glyph.height) // 2))
    pen.text((pad + glyph.width + gap, (height - text_h) // 2 - 1), CREDIT_TEXT, font=font, fill=(255, 255, 255, 245))
    plate = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    plate.alpha_composite(badge, (CREDIT_X, CREDIT_Y))
    path = OUT / "layers" / "credit.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    plate.save(path)
    badge.save(OUT / "layers" / "credit-badge.png")
    return path


def load_layers() -> tuple[dict[str, Path], list[tuple[Path, float, float]]]:
    src = P37 / "deliver/layers"
    dest = OUT / "layers"
    dest.mkdir(parents=True, exist_ok=True)
    overlays: dict[str, Path] = {}
    for name in ("maker", "studio", "endcard"):
        source = src / f"{name}.png"
        if not source.exists():
            raise SystemExit(f"LAYER_MISSING {source}")
        target = dest / f"{name}.png"
        shutil.copy2(source, target)
        overlays[name] = target
    font_lg = ImageFont.truetype(FONT, 54)
    font_md = ImageFont.truetype(FONT, 42)
    font_sm = ImageFont.truetype(FONT_REG, 34)
    market = dest / "market.png"
    card(market, [("Zelf gekookt, gemaakt of gekweekt?", font_md), ("Ontdek en verkoop op HomeCheff", font_lg), ("homecheff.eu", font_sm)], PROMO_Y)
    overlays["market"] = market
    overlays["credit"] = credit_plate()
    lines = [
        ("hello", 5.600, 8.804),
        ("count", 9.084, 10.756),
        ("lamps", 11.036, 14.333),
        ("twenty", 14.613, 17.167),
        ("self", 18.051, 21.999),
        ("same", 22.279, 25.065),
        ("cheff", 25.345, 27.481),
        ("come", 27.761, 29.433),
        ("bow", 29.713, 31.896),
        ("no", 32.176, 34.176),
        ("close", 36.156, 44.716),
    ]
    rows = []
    for name, start, end in lines:
        source = src / f"sub-{name}.png"
        if not source.exists():
            raise SystemExit(f"SUB_MISSING {source}")
        target = dest / f"sub-{name}.png"
        shutil.copy2(source, target)
        rows.append((target, start, end))
    return overlays, rows


def burn(clean: Path, overlays: dict[str, Path], dest: Path, subtitle_rows: list[tuple[Path, float, float]] | None, credit: bool, commercial: bool) -> None:
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(clean)]
    keys: list[str] = []
    if commercial:
        keys.extend(["maker", "market", "studio", "endcard"])
    if credit:
        keys.append("credit")
    for key in keys:
        cmd += ["-loop", "1", "-framerate", "24", "-t", "46.20", "-i", str(overlays[key])]
    filters = []
    last = "[0:v]"
    next_index = 1
    enable = {
        "maker": "between(t,34.176,38.356)",
        "market": "between(t,38.356,41.500)",
        "studio": "between(t,41.500,44.716)",
        "endcard": "between(t,44.716,46.200)",
        "credit": "gte(t,0)",
    }
    for key in keys:
        filters.append(f"[{next_index}:v]format=rgba,fps=24[{key}]")
        out = f"[v{key}]"
        filters.append(f"{last}[{key}]overlay=0:0:eof_action=pass:enable='{enable[key]}'{out}")
        last = out
        next_index += 1
    if subtitle_rows:
        for i, (path, start, end) in enumerate(subtitle_rows):
            cmd += ["-loop", "1", "-framerate", "24", "-t", "46.20", "-i", str(path)]
            filters.append(f"[{next_index}:v]format=rgba,fps=24[sub{i}]")
            out = f"[vs{i}]"
            window = f"between(t,{start:.3f},{end:.3f})"
            if start < 44.72 and end > 36.16:
                window = f"({window})*not(between(t,36.16,46.20))"
            filters.append(f"{last}[sub{i}]overlay=0:0:eof_action=pass:enable='{window}'{out}")
            last = out
            next_index += 1
    filters.append(f"{last}fps=24,format=yuv420p[vout]")
    cmd += [
        "-filter_complex", ";".join(filters),
        "-map", "[vout]", "-map", "0:a:0",
        "-frames:v", "1109", "-t", "46.186",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p",
        "-c:a", "copy", "-movflags", "+faststart", str(dest),
    ]
    run(cmd)


def excerpt(src: Path, dest: Path, start: float, length: float) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-ss", f"{start:.3f}", "-t", f"{length:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", "-movflags", "+faststart", str(dest)])


def side_by_side(left: Path, right: Path, dest: Path) -> None:
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(left), "-i", str(right),
        "-filter_complex", "[0:v]scale=540:960[l];[1:v]scale=540:960[r];[l][r]hstack=inputs=2[v]",
        "-map", "[v]", "-map", "1:a:0", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(dest),
    ])


def main() -> None:
    if not CLEAN_V72.exists() or not PREVIEW_V72.exists():
        raise SystemExit("V72_MISSING")
    OUT.mkdir(parents=True, exist_ok=True)
    write_progress("layers")
    overlays, subtitle_rows = load_layers()
    clean = OUT / "onder-de-lampen-clean-v73.mp4"
    shutil.copy2(CLEAN_V72, clean)
    publication = OUT / "onder-de-lampen-preview-v73.mp4"
    without = OUT / "onder-de-lampen-zonder-studio-v73.mp4"
    branded = OUT / "onder-de-lampen-branded-v73.mp4"
    subtitled = OUT / "onder-de-lampen-subtitled-v73.mp4"
    subonly = OUT / "onder-de-lampen-subonly-v73.mp4"
    write_progress("publication")
    burn(clean, overlays, publication, subtitle_rows, credit=True, commercial=True)
    write_progress("without-credit")
    burn(clean, overlays, without, subtitle_rows, credit=False, commercial=True)
    write_progress("branded-master")
    burn(clean, overlays, branded, None, credit=True, commercial=True)
    write_progress("subtitled-commercial")
    shutil.copy2(without, subtitled)
    write_progress("subtitle-only")
    burn(clean, overlays, subonly, subtitle_rows, credit=False, commercial=False)
    compare_versions = OUT / "onder-de-lampen-compare-v72-v73.mp4"
    compare_brand = OUT / "onder-de-lampen-compare-branding-v73.mp4"
    write_progress("comparisons")
    side_by_side(PREVIEW_V72, publication, compare_versions)
    side_by_side(without, publication, compare_brand)
    names = [
        "onder-de-lampen-clean-v73.mp4",
        "onder-de-lampen-preview-v73.mp4",
        "onder-de-lampen-zonder-studio-v73.mp4",
        "onder-de-lampen-branded-v73.mp4",
        "onder-de-lampen-subtitled-v73.mp4",
        "onder-de-lampen-subonly-v73.mp4",
        "onder-de-lampen-compare-v72-v73.mp4",
        "onder-de-lampen-compare-branding-v73.mp4",
    ]
    for name in names:
        shutil.copy2(OUT / name, CLIP / name)
    shutil.copy2(AUDIO_V71, CLIP / "onder-de-lampen-audio-v73.wav")
    for stem in ("dialogue", "music", "effects", "ambience"):
        source = CLIP / f"onder-de-lampen-{stem}-v71.wav"
        if source.exists():
            shutil.copy2(source, CLIP / f"onder-de-lampen-{stem}-v73.wav")
    shutil.copy2(CLIP / "onder-de-lampen-nl-v72.srt", CLIP / "onder-de-lampen-nl-v73.srt")
    shutil.copy2(CLIP / "onder-de-lampen-cover-v72.jpg", CLIP / "onder-de-lampen-cover-v73.jpg")
    timeline = {
        "duration": AUDIO_SECONDS,
        "base": "v7.2",
        "audio": str(AUDIO_V71),
        "picture": "v7.2 picture unchanged",
        "marketY": PROMO_Y,
        "studioY": 1460,
        "credit": {"text": CREDIT_TEXT, "x": CREDIT_X, "y": CREDIT_Y},
        "preserved": ["v7.2", "v7.1", "v7", "audio-master-v7.1"],
    }
    (OUT / "timeline-v73.json").write_text(json.dumps(timeline, indent=2) + "\n")
    shutil.copy2(OUT / "timeline-v73.json", CLIP / "onder-de-lampen-timeline-v73.json")
    report = {
        "preview": str(CLIP / "onder-de-lampen-preview-v73.mp4"),
        "durations": {name: probe_duration(CLIP / name) for name in names if name.endswith(".mp4")},
        "v72Preserved": (CLIP / "onder-de-lampen-preview-v72.mp4").exists(),
        "v71Preserved": (CLIP / "onder-de-lampen-preview-v71.mp4").exists(),
    }
    (OUT / "assemble-report.json").write_text(json.dumps(report, indent=2) + "\n")
    write_progress("assembled", report)
    print(json.dumps(report))


if __name__ == "__main__":
    main()
