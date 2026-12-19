#!/usr/bin/env python3
"""Assemble Onder de lampen v6 from v5. Keeps v4, v5 and earlier masters."""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
P52 = PROD / "prod-52"
P36 = PROD / "prod-51f36"
OUT = P36 / "deliver"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
PRODUCTS = ROOT / ".local-media/orders/products/onder-de-lampen/originals"
AUDIO_V4 = SPEECH / "complete-v4.mp3"
AUDIO_V5 = SPEECH / "complete-v5.mp3"
AUDIO_V6 = SPEECH / "complete-v6.mp3"
MUSIC_V4 = SPEECH / "music-v4.mp3"
CLEAN_V5 = CLIP / "onder-de-lampen-clean-v5.mp4"
BRAND = ROOT / "public/brand/homecheff-mark.png"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"
AUDIO_SECONDS = 46.186

LINES = [
    {"id": "hello", "speaker": "DESIGNER", "text": "Hé Rasta… ik verkoop ook boompjes op HomeCheff.", "start": 5.600, "end": 8.804, "file": "hello-15e994b4a8ee7242e6be.mp3"},
    {"id": "count", "speaker": "Rasta", "text": "Serieus?! Hoeveel heb je er?", "start": 9.084, "end": 10.756, "file": "count-f15696c041bb8026a4da.mp3"},
    {"id": "lamps", "speaker": "DESIGNER", "text": "Een stuk of twintig… allemaal binnen, onder de lampen.", "start": 11.036, "end": 14.333, "file": "lamps-8c32a638fa40349f82bc.mp3"},
    {"id": "twenty", "speaker": "Rasta", "text": "Twintig…? Brother… ik mag er maar vijf.", "start": 14.613, "end": 17.167, "file": "v6-twenty-a.mp3"},
    {"id": "self", "speaker": "DESIGNER", "text": "En ik draai ze allemaal zelf… heb er nét nog eentje gedraaid.", "start": 18.051, "end": 21.999, "file": "v4-self-9cde875343d4fae54d3c.mp3"},
    {"id": "same", "speaker": "Rasta", "text": "Ja, maar ik kan óók zelf draaien, hoor!", "start": 22.279, "end": 25.065, "file": "v4-same-08da9086edf47058c172.mp3"},
    {"id": "cheff", "speaker": "CHEFF", "text": "Mon dieu… laat maar zien die boompjes dan!", "start": 25.345, "end": 27.481, "file": "v3-added-cheff-91bb5db85d77965afbdf.mp3"},
    {"id": "come", "speaker": "DESIGNER", "text": "Kom… loop maar mee.", "start": 27.761, "end": 29.433, "file": "come-b02a5cf0657dc2fcf5ae.mp3"},
    {"id": "bow", "speaker": "Rasta", "text": "Dus als ik er ook zo'n strikje om doe…", "start": 29.713, "end": 31.896, "file": "bow-193f0a5db3a74e4b8bdf.mp3"},
    {"id": "no", "speaker": "Sergio", "text": "Nee broer… gaan we niet doen.", "start": 32.176, "end": 34.176, "file": "v5-no.mp3"},
    {"id": "close", "speaker": "Sergio", "text": "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff. Ook zo'n video maken? HomeCheff Studio.", "start": 36.156, "end": 44.716, "file": "close-93e6999bf07e53211780.mp3"},
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def mix_audio() -> None:
    inputs = ["-i", str(MUSIC_V4)]
    filters = ["[0:a]aresample=48000,aformat=channel_layouts=stereo[bed]"]
    labels = ["[bed]"]
    for index, line in enumerate(LINES, start=1):
        inputs += ["-i", str(SPEECH / line["file"])]
        delay = int(round(line["start"] * 1000))
        filters.append(f"[{index}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={delay}|{delay}[s{index}]")
        labels.append(f"[s{index}]")
    filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=first:normalize=0,alimiter=limit=0.95[a]")
    run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filters), "-map", "[a]", "-c:a", "libmp3lame", "-q:a", "2", str(AUDIO_V6)])


def encode_clip(src: Path, dest: Path, seconds: float, start: float = 0.0) -> None:
    src_dur = probe_duration(src)
    take = min(seconds, max(0.04, src_dur - start))
    hold = max(0.0, seconds - take)
    vf = "fps=24,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p"
    if hold > 0.01:
        vf += f",tpad=stop_mode=clone:stop_duration={hold:.3f}"
    run(["ffmpeg", "-y", "-v", "error", "-threads", "2", "-ss", f"{start:.3f}", "-i", str(src), "-t", f"{seconds:.3f}", "-an", "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", str(dest)])


def kenburns(src: Path, dest: Path, seconds: float, zoom_end: float = 1.06, x_expr: str = "iw/2-(iw/zoom/2)", y_expr: str = "ih/2-(ih/zoom/2)") -> None:
    frames = max(1, int(round(seconds * 24)))
    vf = (
        f"scale=1200:2134:force_original_aspect_ratio=increase,crop=1200:2134,"
        f"zoompan=z='min(1+({zoom_end}-1)*on/{frames},{zoom_end})':x='{x_expr}':y='{y_expr}':d={frames}:s=1080x1920:fps=24,format=yuv420p"
    )
    run(["ffmpeg", "-y", "-v", "error", "-threads", "2", "-loop", "1", "-i", str(src), "-t", f"{seconds:.3f}", "-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", str(dest)])


def product_plate(src: Path, dest: Path) -> None:
    photo = Image.open(src).convert("RGB")
    fitted = ImageOps.fit(photo, (1080, 1920), method=Image.Resampling.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    fitted.save(dest, quality=95)


def plate(name: str) -> Path:
    cleaned = P52 / "plates-clean" / f"{name}.png"
    return cleaned if cleaned.exists() else P52 / name / "plate.png"


def build_picture(parts: Path) -> Path:
    parts.mkdir(parents=True, exist_ok=True)
    purple = parts / "orig-purple.jpg"
    redgreen = parts / "orig-redgreen.jpg"
    product_plate(PRODUCTS / "ef4832aa17b670a7.jpg", purple)
    product_plate(PRODUCTS / "8e54ba04e524133a.jpg", redgreen)
    shots: list[tuple[str, Path, float, str, float]] = [
        ("garden-a", CLEAN_V5, 14.613, "clip", 0.0),
        ("twenty", P36 / "lipsync/twenty/clip.mp4", 3.438, "clip", 0.0),
        ("garden-b", CLEAN_V5, 11.382, "clip", 18.051),
        ("walk", CLEAN_V5, 0.280, "clip", 29.433),
        ("arrive", plate("shot-a-arrive"), 1.100, "ken", 0.0),
        ("collection", P52 / "shot-b-collection/plate.png", 0.700, "pan", 0.0),
        ("bow", P52 / "shot-d-bow/plate.png", 0.663, "ken", 0.0),
        ("no", P52 / "lipsync/no/clip.mp4", 2.000, "clip", 0.0),
        ("orig-purple", purple, 1.000, "ken", 0.0),
        ("orig-redgreen", redgreen, 0.980, "ken", 0.0),
        ("orig-purple-2", purple, 2.200, "ken", 0.0),
        ("close", P52 / "lipsync/close/clip.mp4", 6.360, "clip", 2.200),
        ("end", plate("shot-g-group"), 1.470, "ken", 0.0),
    ]
    concat = parts / "concat.txt"
    lines = []
    timeline = []
    cursor = 0.0
    for name, src, seconds, kind, start in shots:
        dest = parts / f"{name}.mp4"
        if kind == "clip":
            encode_clip(src, dest, seconds, start)
        elif kind == "pan":
            kenburns(src, dest, seconds, 1.05, "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)-16")
        else:
            kenburns(src, dest, seconds, 1.05)
        lines.append(f"file '{dest}'")
        timeline.append({"shot": name, "start": round(cursor, 3), "end": round(cursor + seconds, 3), "seconds": seconds})
        cursor += seconds
    concat.write_text("\n".join(lines) + "\n")
    picture = parts / "picture.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat), "-c", "copy", str(picture)])
    (parts / "timeline.json").write_text(json.dumps({"plannedSeconds": round(cursor, 3), "shots": timeline}, indent=2) + "\n")
    return picture


def mux(picture: Path, dest: Path) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(AUDIO_V6), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-t", f"{AUDIO_SECONDS:.3f}", "-movflags", "+faststart", str(dest)])


def make_overlay_pngs(layer_dir: Path) -> dict[str, Path]:
    layer_dir.mkdir(parents=True, exist_ok=True)
    font_lg = ImageFont.truetype(FONT, 52)
    font_md = ImageFont.truetype(FONT, 40)
    font_sm = ImageFont.truetype(FONT_REG, 34)
    paths: dict[str, Path] = {}

    def card(name: str, lines: list[tuple[str, ImageFont.FreeTypeFont]], y: int) -> Path:
        im = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        draw = ImageDraw.Draw(im)
        yy = y
        for text, font in lines:
            bbox = draw.textbbox((0, 0), text, font=font)
            tw = bbox[2] - bbox[0]
            x = (1080 - tw) // 2
            draw.rounded_rectangle((x - 22, yy - 10, x + tw + 22, yy + (bbox[3] - bbox[1]) + 16), radius=16, fill=(12, 10, 8, 176))
            draw.text((x, yy), text, font=font, fill=(255, 255, 255, 255))
            yy += (bbox[3] - bbox[1]) + 26
        path = layer_dir / f"{name}.png"
        im.save(path)
        paths[name] = path
        return path

    card("maker", [("Handgemaakt door Wioleta", font_md), ("@wioletasiwo · HomeCheff", font_sm)], 1688)
    card("market", [("Zelf gekookt, gemaakt of gekweekt?", font_md), ("Ontdek en verkoop op HomeCheff", font_lg), ("homecheff.eu", font_sm)], 80)
    card("studio", [("Ook zo'n video maken?", font_md), ("HomeCheff Studio", font_lg), ("studio.homecheff.eu", font_sm)], 1480)
    end = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    draw = ImageDraw.Draw(end)
    if BRAND.exists():
        mark = Image.open(BRAND).convert("RGBA")
        mark.thumbnail((88, 88))
        end.alpha_composite(mark, ((1080 - mark.width) // 2, 1548))
    draw.rounded_rectangle((250, 1648, 830, 1818), radius=18, fill=(12, 10, 8, 170))
    draw.text((318, 1668), "HomeCheff", font=font_lg, fill=(255, 255, 255, 255))
    draw.text((336, 1738), "homecheff.eu", font=font_md, fill=(255, 255, 255, 255))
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


def make_subtitle_pngs(layer_dir: Path) -> list[tuple[Path, float, float]]:
    font = ImageFont.truetype(FONT_REG, 34)
    rows = []
    for line in LINES:
        im = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        draw = ImageDraw.Draw(im)
        text = line["text"]
        bbox = draw.textbbox((0, 0), text, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        x = max(40, (1080 - tw) // 2)
        y = 1688
        draw.rounded_rectangle((x - 18, y - 10, min(1040, x + tw + 18), y + th + 16), radius=14, fill=(12, 10, 8, 186))
        draw.text((x, y), text, font=font, fill=(255, 255, 255, 255))
        path = layer_dir / f"sub-{line['id']}.png"
        im.save(path)
        rows.append((path, line["start"], line["end"]))
    return rows


def burn_overlays(clean: Path, overlays: dict[str, Path], dest: Path, subtitle_rows: list[tuple[Path, float, float]] | None) -> None:
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(clean)]
    for key in ("maker", "market", "studio", "endcard"):
        cmd += ["-loop", "1", "-framerate", "24", "-t", "46.20", "-i", str(overlays[key])]
    filters = [
        "[1:v]format=rgba,fps=24[maker]",
        "[2:v]format=rgba,fps=24[market]",
        "[3:v]format=rgba,fps=24[studio]",
        "[4:v]format=rgba,fps=24[end]",
        "[0:v][maker]overlay=0:0:eof_action=pass:enable='between(t,34.176,36.156)'[v1]",
        "[v1][market]overlay=0:0:eof_action=pass:enable='between(t,36.156,40.400)'[v2]",
        "[v2][studio]overlay=0:0:eof_action=pass:enable='between(t,40.400,44.716)'[v3]",
        "[v3][end]overlay=0:0:eof_action=pass:enable='between(t,44.716,46.200)'[v4]",
    ]
    last = "[v4]"
    next_index = 5
    if subtitle_rows:
        for i, (path, start, end) in enumerate(subtitle_rows):
            cmd += ["-loop", "1", "-framerate", "24", "-t", "46.20", "-i", str(path)]
            filters.append(f"[{next_index}:v]format=rgba,fps=24[sub{i}]")
            out = f"[vs{i}]"
            enable = f"between(t,{start:.3f},{end:.3f})"
            if start < 44.72 and end > 36.16:
                enable = f"({enable})*not(between(t,36.16,46.20))"
            filters.append(f"{last}[sub{i}]overlay=0:0:eof_action=pass:enable='{enable}'{out}")
            last = out
            next_index += 1
    filters.append(f"{last}fps=24,format=yuv420p[vout]")
    cmd += ["-filter_complex", ";".join(filters), "-map", "[vout]", "-map", "0:a:0", "-t", "46.186", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", str(dest)]
    run(cmd)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    mix_audio()
    picture = build_picture(OUT / "parts")
    clean = OUT / "onder-de-lampen-clean-v6.mp4"
    mux(picture, clean)
    layers = OUT / "layers"
    overlays = make_overlay_pngs(layers)
    write_srt(layers / "onder-de-lampen-nl.srt")
    branded = OUT / "onder-de-lampen-branded-v6.mp4"
    subtitled = OUT / "onder-de-lampen-subtitled-v6.mp4"
    subtitle_rows = make_subtitle_pngs(layers)
    burn_overlays(clean, overlays, branded, None)
    burn_overlays(clean, overlays, subtitled, subtitle_rows)
    preview = OUT / "onder-de-lampen-preview-v6.mp4"
    shutil.copy2(subtitled, preview)
    for name in ("onder-de-lampen-clean-v6.mp4", "onder-de-lampen-branded-v6.mp4", "onder-de-lampen-subtitled-v6.mp4", "onder-de-lampen-preview-v6.mp4"):
        shutil.copy2(OUT / name, CLIP / name)
    report = {
        "clean": str(clean),
        "branded": str(branded),
        "subtitled": str(subtitled),
        "preview": str(preview),
        "audioV4Preserved": str(AUDIO_V4),
        "audioV5Preserved": str(AUDIO_V5),
        "audioV6": str(AUDIO_V6),
        "durations": {p.name: probe_duration(p) for p in (clean, branded, subtitled, preview, AUDIO_V6)},
    }
    (OUT / "assemble-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report))


if __name__ == "__main__":
    main()
