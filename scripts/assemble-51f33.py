#!/usr/bin/env python3
"""Assemble Onder de lampen 5.1F on the audio-v4 timeline. No provider calls."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
FIN = PROD / "finish-51f32"
OUT = PROD / "deliver-51f33"
AUDIO = ROOT / ".local-media/speech/local-episode-onder-de-lampen/complete-v4.mp3"
OPENING = ROOT / ".local-media/orders/approved-opening/edit-51f30/opening-plus-entrance-v3.mp4"
MEET = ROOT / ".local-media/orders/scene-plates/garden-meet-final/plate.png"
BRAND = ROOT / "public/brand/homecheff-mark.png"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"

LINES = [
    {"id": "hello", "speaker": "DESIGNER", "text": "Hé Rasta… ik verkoop ook boompjes op HomeCheff.", "start": 5.600, "end": 8.804},
    {"id": "count", "speaker": "Rasta", "text": "Serieus?! Hoeveel heb je er?", "start": 9.084, "end": 10.756},
    {"id": "lamps", "speaker": "DESIGNER", "text": "Een stuk of twintig… allemaal binnen, onder de lampen.", "start": 11.036, "end": 14.333},
    {"id": "twenty", "speaker": "Rasta", "text": "TWINTIG?! Brother, ik mag er maar vijf!", "start": 14.613, "end": 17.771},
    {"id": "self", "speaker": "DESIGNER", "text": "En ik draai ze allemaal zelf… heb er nét nog eentje gedraaid.", "start": 18.051, "end": 21.999},
    {"id": "same", "speaker": "Rasta", "text": "Ja, maar ik kan óók zelf draaien, hoor!", "start": 22.279, "end": 25.065},
    {"id": "cheff", "speaker": "CHEFF", "text": "Mon dieu… laat maar zien die boompjes dan!", "start": 25.345, "end": 27.481},
    {"id": "come", "speaker": "DESIGNER", "text": "Kom… loop maar mee.", "start": 27.761, "end": 29.433},
    {"id": "bow", "speaker": "Rasta", "text": "Dus als ik er ook zo'n strikje om doe…", "start": 29.713, "end": 31.896},
    {"id": "no", "speaker": "Sergio", "text": "Nee broer, gaan we NIET doen.", "start": 32.176, "end": 34.656},
    {"id": "close", "speaker": "Sergio", "text": "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff. Ook zo'n video maken? HomeCheff Studio.", "start": 36.156, "end": 44.716},
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def encode_clip(src: Path, dest: Path, seconds: float, start: float = 0.0) -> None:
    src_dur = probe_duration(src)
    take = min(seconds, max(0.04, src_dur - start))
    hold = max(0.0, seconds - take)
    vf = "fps=24,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p"
    if hold > 0.01:
        vf += f",tpad=stop_mode=clone:stop_duration={hold:.3f}"
    run([
        "ffmpeg", "-y", "-v", "error", "-threads", "2", "-ss", f"{start:.3f}", "-i", str(src),
        "-t", f"{seconds:.3f}", "-an", "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-r", "24", "-pix_fmt", "yuv420p", str(dest),
    ])


def encode_still(src: Path, dest: Path, seconds: float) -> None:
    run([
        "ffmpeg", "-y", "-v", "error", "-threads", "2", "-loop", "1", "-i", str(src), "-t", f"{seconds:.3f}",
        "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=24,format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", str(dest),
    ])


def close_source() -> Path:
    clip = PROD / "lipsync/close/clip.mp4"
    record = PROD / "lipsync/close/record.json"
    if clip.exists() and record.exists():
        data = json.loads(record.read_text())
        if data.get("status") == "COMPLETED":
            return clip
    return PROD / "sergio-close-safe/clip.mp4"


def build_picture(parts_dir: Path) -> Path:
    parts_dir.mkdir(parents=True, exist_ok=True)
    rasta_react = parts_dir / "rasta-react.png"
    run(["ffmpeg", "-y", "-v", "error", "-ss", "1.10", "-i", str(FIN / "twenty-clean.mp4"), "-frames:v", "1", str(rasta_react)])

    def hold_from(src: Path, name: str) -> Path:
        dest = parts_dir / f"{name}.png"
        run(["ffmpeg", "-y", "-v", "error", "-sseof", "-0.08", "-i", str(src), "-frames:v", "1", str(dest)])
        return dest

    shots: list[tuple[str, Path, float, float | None]] = [
        ("opening", OPENING, 5.600, 0.0),
        ("hello", PROD / "lipsync/hello/clip.mp4", 3.204, 0.0),
        ("react-hello", hold_from(PROD / "lipsync/hello/clip.mp4", "react-hello"), 0.280, None),
        ("count", PROD / "lipsync/count/clip.mp4", 1.672, 0.0),
        ("react-count", hold_from(PROD / "lipsync/count/clip.mp4", "react-count"), 0.280, None),
        ("lamps", PROD / "lipsync/lamps/clip.mp4", 3.297, 0.0),
        ("react-lamps", hold_from(PROD / "lipsync/lamps/clip.mp4", "react-lamps"), 0.280, None),
        ("twenty", FIN / "twenty-clean.mp4", 3.158, 0.0),
        ("react-twenty", hold_from(FIN / "twenty-clean.mp4", "react-twenty"), 0.280, None),
        ("self", PROD / "lipsync/self/clip.mp4", 3.948, 0.0),
        ("react-self", hold_from(PROD / "lipsync/self/clip.mp4", "react-self"), 0.280, None),
        ("same", PROD / "lipsync/same/clip.mp4", 2.786, 0.0),
        ("react-same", hold_from(PROD / "lipsync/same/clip.mp4", "react-same"), 0.280, None),
        ("cheff", PROD / "lipsync/cheff/clip.mp4", 2.136, 0.0),
        ("react-cheff", hold_from(PROD / "lipsync/cheff/clip.mp4", "react-cheff"), 0.280, None),
        ("come", PROD / "lipsync/come/clip.mp4", 1.672, 0.0),
        ("walk", PROD / "walk-motion/clip.mp4", 0.280, 0.4),
        ("overview", FIN / "reveal-overview.mp4", 0.600, 0.0),
        ("pan", FIN / "reveal-pan.mp4", 0.600, 0.0),
        ("purple", FIN / "reveal-purple.mp4", 0.500, 0.0),
        ("bow", FIN / "reveal-bow.mp4", 0.483, 0.0),
        ("rasta-bow", rasta_react, 0.280, None),
        ("no", PROD / "lipsync/no/clip.mp4", 2.480, 0.0),
        ("pause", FIN / "group-collection.png", 1.500, None),
        ("close", close_source(), 8.560, 0.0),
        ("end", FIN / "group-collection.png", 1.470, None),
    ]
    concat = parts_dir / "concat.txt"
    lines = []
    total = 0.0
    for name, src, seconds, start in shots:
        dest = parts_dir / f"{name}.mp4"
        if start is None:
            encode_still(src, dest, seconds)
        else:
            encode_clip(src, dest, seconds, start)
        lines.append(f"file '{dest}'")
        total += seconds
    concat.write_text("\n".join(lines) + "\n")
    picture = parts_dir / "picture.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat), "-c", "copy", str(picture)])
    (parts_dir / "timeline.json").write_text(json.dumps({"plannedSeconds": round(total, 3), "shots": [s[0] for s in shots]}, indent=2) + "\n")
    return picture


def mux(picture: Path, dest: Path) -> None:
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(AUDIO),
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-shortest", "-movflags", "+faststart", str(dest),
    ])


def make_overlay_pngs(layer_dir: Path) -> dict[str, Path]:
    layer_dir.mkdir(parents=True, exist_ok=True)
    font_lg = ImageFont.truetype(FONT, 54)
    font_md = ImageFont.truetype(FONT, 42)
    font_sm = ImageFont.truetype(FONT_REG, 36)
    paths = {}

    def card(name: str, lines: list[tuple[str, ImageFont.FreeTypeFont]], y: int) -> Path:
        im = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        draw = ImageDraw.Draw(im)
        yy = y
        for text, font in lines:
            bbox = draw.textbbox((0, 0), text, font=font)
            tw = bbox[2] - bbox[0]
            x = (1080 - tw) // 2
            draw.rounded_rectangle((x - 22, yy - 10, x + tw + 22, yy + (bbox[3] - bbox[1]) + 16), radius=16, fill=(12, 10, 8, 170))
            draw.text((x, yy), text, font=font, fill=(255, 255, 255, 255))
            yy += (bbox[3] - bbox[1]) + 28
        path = layer_dir / f"{name}.png"
        im.save(path)
        paths[name] = path
        return path

    card("maker", [("Handgemaakt door Wioleta", font_md)], 1560)
    card("market", [("Zelf gekookt, gemaakt of gekweekt?", font_md), ("Ontdek en verkoop op HomeCheff", font_lg), ("homecheff.eu", font_sm)], 1480)
    card("studio", [("Ook zo'n video maken?", font_md), ("HomeCheff Studio", font_lg), ("studio.homecheff.eu", font_sm)], 1480)

    end = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    draw = ImageDraw.Draw(end)
    if BRAND.exists():
        mark = Image.open(BRAND).convert("RGBA")
        mark.thumbnail((120, 120))
        end.alpha_composite(mark, ((1080 - mark.width) // 2, 168))
    draw.rounded_rectangle((180, 300, 900, 470), radius=18, fill=(12, 10, 8, 160))
    draw.text((250, 322), "HomeCheff", font=font_lg, fill=(255, 255, 255, 255))
    draw.text((268, 392), "homecheff.eu", font=font_md, fill=(255, 255, 255, 255))
    end_path = layer_dir / "endcard.png"
    end.save(end_path)
    paths["endcard"] = end_path
    return paths


def write_srt(path: Path) -> None:
    def ts(sec: float) -> str:
        ms = int(round(sec * 1000))
        h, rem = divmod(ms, 3600000)
        m, rem = divmod(rem, 60000)
        s, milli = divmod(rem, 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{milli:03d}"
    rows = []
    for i, line in enumerate(LINES, 1):
        rows.append(f"{i}\n{ts(line['start'])} --> {ts(line['end'])}\n{line['text']}\n")
    path.write_text("\n".join(rows), encoding="utf-8")


def burn_overlays(clean: Path, overlays: dict[str, Path], dest: Path, srt: Path | None) -> None:
    # Timed overlays as separate PNG layers.
    filters = [
        "[1:v]format=rgba[maker]",
        "[2:v]format=rgba[market]",
        "[3:v]format=rgba[studio]",
        "[4:v]format=rgba[end]",
        "[0:v][maker]overlay=0:0:enable='between(t,29.70,32.10)'[v1]",
        "[v1][market]overlay=0:0:enable='between(t,36.16,40.40)'[v2]",
        "[v2][studio]overlay=0:0:enable='between(t,40.40,44.72)'[v3]",
        "[v3][end]overlay=0:0:enable='between(t,44.72,46.20)'[v4]",
    ]
    last = "[v4]"
    cmd = [
        "ffmpeg", "-y", "-v", "error", "-i", str(clean),
        "-i", str(overlays["maker"]), "-i", str(overlays["market"]),
        "-i", str(overlays["studio"]), "-i", str(overlays["endcard"]),
    ]
    if srt:
        srt_escaped = str(srt).replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
        filters.append(
            f"{last}subtitles=filename='{srt_escaped}':force_style='FontName=Arial\\,FontSize=18\\,PrimaryColour=&H00FFFFFF\\,OutlineColour=&H80000000\\,BorderStyle=3\\,Outline=2\\,Shadow=0\\,MarginV=220\\,Alignment=2'[vout]"
        )
        last = "[vout]"
    else:
        filters.append(f"{last}null[vout]")
        last = "[vout]"
    cmd += ["-filter_complex", ";".join(filters), "-map", last, "-map", "0:a:0",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p",
            "-c:a", "copy", "-movflags", "+faststart", str(dest)]
    run(cmd)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    parts = OUT / "parts"
    picture = build_picture(parts)
    clean = OUT / "onder-de-lampen-clean-v4.mp4"
    mux(picture, clean)
    layers = OUT / "layers"
    overlays = make_overlay_pngs(layers)
    srt = layers / "onder-de-lampen-nl.srt"
    write_srt(srt)
    branded = OUT / "onder-de-lampen-branded-v4.mp4"
    subtitled = OUT / "onder-de-lampen-subtitled-v4.mp4"
    burn_overlays(clean, overlays, branded, None)
    burn_overlays(clean, overlays, subtitled, srt)
    preview = OUT / "onder-de-lampen-preview-v4.mp4"
    run(["cp", str(subtitled), str(preview)])
    report = {
        "clean": str(clean),
        "branded": str(branded),
        "subtitled": str(subtitled),
        "preview": str(preview),
        "closeSource": str(close_source()),
        "durations": {p.name: probe_duration(p) for p in (clean, branded, subtitled, preview)},
    }
    (OUT / "assemble-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report))


if __name__ == "__main__":
    main()
