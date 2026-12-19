#!/usr/bin/env python3
"""Duration-locked Onder de lampen v6. Keeps v2/v4/v5 and audio master v4."""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
P52 = PROD / "prod-52"
OUT = PROD / "deliver-51f7"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
AUDIO_V4 = SPEECH / "complete-v4.mp3"
MUSIC_V4 = SPEECH / "music-v4.mp3"
CLEAN_V4 = CLIP / "onder-de-lampen-clean-v4.mp4"
NO_CLIP = PROD / "deliver-51f6/lipsync/no-atelier/clip.mp4"
NO_CLIP_FALLBACK = P52 / "lipsync/no/clip.mp4"
CLOSE_CLIP = P52 / "lipsync/close/clip.mp4"
BRAND = ROOT / "public/brand/homecheff-mark.png"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"
AUDIO_SECONDS = 46.186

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
    {"id": "close-a", "speaker": "Sergio", "text": "Zelf gekookt, gemaakt of gekweekt?", "start": 36.156, "end": 38.700},
    {"id": "close-b", "speaker": "Sergio", "text": "Ontdek en verkoop op HomeCheff.", "start": 38.700, "end": 41.200},
    {"id": "close-c", "speaker": "Sergio", "text": "Ook zo'n video maken? HomeCheff Studio.", "start": 41.200, "end": 44.716},
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def probe_streams(path: Path) -> dict[str, float]:
    raw = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration", "-of", "json", str(path)],
        text=True,
    )
    data = json.loads(raw)
    out: dict[str, float] = {}
    for stream in data.get("streams", []):
        out[str(stream.get("codec_type"))] = float(stream.get("duration") or 0)
    return out


def encode_clip(src: Path, dest: Path, seconds: float, start: float = 0.0) -> None:
    src_dur = probe_duration(src)
    take = min(seconds, max(0.04, src_dur - start))
    hold = max(0.0, seconds - take)
    vf = "fps=24,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p"
    if hold > 0.01:
        vf += f",tpad=stop_mode=clone:stop_duration={hold:.3f}"
    run(["ffmpeg", "-y", "-v", "error", "-threads", "2", "-ss", f"{start:.3f}", "-i", str(src), "-t", f"{seconds:.3f}", "-an", "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", str(dest)])


def kenburns(src: Path, dest: Path, seconds: float, zoom_end: float = 1.08, x_expr: str = "iw/2-(iw/zoom/2)", y_expr: str = "ih/2-(ih/zoom/2)") -> None:
    frames = max(1, int(round(seconds * 24)))
    vf = (
        f"scale=1200:2134:force_original_aspect_ratio=increase,crop=1200:2134,"
        f"zoompan=z='min(1+({zoom_end}-1)*on/{frames},{zoom_end})':x='{x_expr}':y='{y_expr}':d={frames}:s=1080x1920:fps=24,format=yuv420p"
    )
    run(["ffmpeg", "-y", "-v", "error", "-threads", "2", "-loop", "1", "-i", str(src), "-t", f"{seconds:.3f}", "-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", str(dest)])


def plate(name: str) -> Path:
    cleaned = P52 / "plates-clean" / f"{name}.png"
    return cleaned if cleaned.exists() else P52 / name / "plate.png"


def build_picture(parts: Path, extra_hold: float = 0.0) -> tuple[Path, list[dict[str, float | str]]]:
    parts.mkdir(parents=True, exist_ok=True)
    shots: list[tuple[str, Path, float, str]] = [
        ("garden", CLEAN_V4, 29.433, "clip"),
        ("walk", CLEAN_V4, 0.280, "clip-from-29.433"),
        ("arrive", plate("shot-a-arrive"), 0.800, "ken"),
        ("collection", P52 / "shot-b-collection/plate.png", 0.800, "pan"),
        ("rasta", plate("shot-c-rasta"), 0.300, "ken"),
        ("bow", P52 / "shot-d-bow/plate.png", 0.563, "ken"),
    ]
    if extra_hold > 0:
        shots.append(("hold-collection", P52 / "shot-b-collection/plate.png", extra_hold * 0.55, "pan"))
        shots.append(("hold-purple", P52 / "shot-d-purple/plate.png", extra_hold * 0.45, "ken"))
    shots.extend([
        ("no", NO_CLIP if NO_CLIP.exists() else NO_CLIP_FALLBACK, 2.480, "clip"),
        ("land", P52 / "shot-b-collection/plate.png", 1.500, "pan"),
        ("close", CLOSE_CLIP, 8.560, "clip"),
        ("end", plate("shot-g-group"), 1.470, "ken"),
    ])
    concat = parts / "concat.txt"
    lines = []
    timeline = []
    cursor = 0.0
    for name, src, seconds, kind in shots:
        dest = parts / f"{name}.mp4"
        if kind == "clip":
            encode_clip(src, dest, seconds, 0.0)
        elif kind == "clip-from-29.433":
            encode_clip(src, dest, seconds, 29.433)
        elif kind == "pan":
            kenburns(src, dest, seconds, 1.06, "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)-20")
        else:
            kenburns(src, dest, seconds, 1.07)
        lines.append(f"file '{dest}'")
        timeline.append({"shot": name, "start": round(cursor, 3), "end": round(cursor + seconds, 3), "seconds": seconds})
        cursor += seconds
    concat.write_text("\n".join(lines) + "\n")
    picture = parts / "picture.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat), "-c", "copy", str(picture)])
    (parts / "timeline.json").write_text(json.dumps({"plannedSeconds": round(cursor, 3), "shots": timeline}, indent=2) + "\n")
    return picture, timeline


def mux(picture: Path, audio: Path, dest: Path, seconds: float) -> None:
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(audio),
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
        "-ar", "48000", "-ac", "2", "-t", f"{seconds:.3f}", "-dn", "-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart", str(dest),
    ])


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

    card("maker", [("Handgemaakt door Wioleta", font_md), ("@wioletasiwo · HomeCheff", font_sm)], 220)
    card("market", [("Zelf gekookt, gemaakt of gekweekt?", font_md), ("Ontdek en verkoop op HomeCheff", font_lg), ("homecheff.eu", font_sm)], 1120)
    card("studio", [("Ook zo'n video maken?", font_md), ("HomeCheff Studio", font_lg), ("studio.homecheff.eu", font_sm)], 1120)
    end = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    draw = ImageDraw.Draw(end)
    if BRAND.exists():
        mark = Image.open(BRAND).convert("RGBA")
        mark.thumbnail((108, 108))
        end.alpha_composite(mark, ((1080 - mark.width) // 2, 1288))
    draw.rounded_rectangle((210, 1410, 870, 1580), radius=18, fill=(12, 10, 8, 176))
    draw.text((292, 1428), "HomeCheff", font=font_lg, fill=(255, 255, 255, 255))
    draw.text((318, 1496), "homecheff.eu", font=font_md, fill=(255, 255, 255, 255))
    end_path = layer_dir / "endcard.png"
    end.save(end_path)
    paths["endcard"] = end_path
    return paths


def wrap_text(text: str, font: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    words = text.split()
    rows: list[str] = []
    current = ""
    dummy = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    for word in words:
        trial = word if not current else f"{current} {word}"
        if dummy.textbbox((0, 0), trial, font=font)[2] <= max_width:
            current = trial
        else:
            if current:
                rows.append(current)
            current = word
    if current:
        rows.append(current)
    return rows or [text]


def write_srt(path: Path, shift: float = 0.0, hold_at: float = 32.176) -> None:
    def ts(sec: float) -> str:
        ms = int(round(sec * 1000))
        h, rem = divmod(ms, 3600000)
        m, rem = divmod(rem, 60000)
        s, milli = divmod(rem, 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{milli:03d}"

    rows = []
    for i, line in enumerate(LINES, 1):
        start = line["start"] + (shift if line["start"] >= hold_at else 0)
        end = line["end"] + (shift if line["start"] >= hold_at else 0)
        rows.append(f"{i}\n{ts(start)} --> {ts(end)}\n{line['text']}\n")
    path.write_text("\n".join(rows), encoding="utf-8")


def make_subtitle_pngs(layer_dir: Path, shift: float = 0.0) -> list[tuple[Path, float, float]]:
    font = ImageFont.truetype(FONT_REG, 34)
    rows = []
    for line in LINES:
        im = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        draw = ImageDraw.Draw(im)
        wrapped = wrap_text(line["text"], font, 920)
        heights = []
        widths = []
        for text in wrapped:
            bbox = draw.textbbox((0, 0), text, font=font)
            widths.append(bbox[2] - bbox[0])
            heights.append(bbox[3] - bbox[1])
        block_h = sum(heights) + 12 * (len(wrapped) - 1)
        y = 1468 - block_h
        max_w = max(widths)
        x0 = (1080 - max_w) // 2
        draw.rounded_rectangle((x0 - 18, y - 12, x0 + max_w + 18, y + block_h + 14), radius=14, fill=(12, 10, 8, 186))
        yy = y
        for text, tw, th in zip(wrapped, widths, heights):
            draw.text(((1080 - tw) // 2, yy), text, font=font, fill=(255, 255, 255, 255))
            yy += th + 12
        path = layer_dir / f"sub-{line['id']}.png"
        im.save(path)
        start = line["start"] + (shift if line["start"] >= 32.176 else 0)
        end = line["end"] + (shift if line["start"] >= 32.176 else 0)
        rows.append((path, start, end))
    return rows


def burn_overlays(clean: Path, overlays: dict[str, Path], dest: Path, seconds: float, shift: float, subtitle_rows: list[tuple[Path, float, float]] | None) -> None:
    maker_start, maker_end = 30.513, 31.313
    market_start, market_end = 36.156 + shift, 40.400 + shift
    studio_start, studio_end = 40.400 + shift, 44.716 + shift
    end_start, end_end = 44.716 + shift, seconds
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(clean)]
    for key in ("maker", "market", "studio", "endcard"):
        cmd += ["-loop", "1", "-framerate", "24", "-t", f"{seconds:.3f}", "-i", str(overlays[key])]
    filters = [
        "[1:v]format=rgba,fps=24[maker]",
        "[2:v]format=rgba,fps=24[market]",
        "[3:v]format=rgba,fps=24[studio]",
        "[4:v]format=rgba,fps=24[end]",
        f"[0:v][maker]overlay=0:0:eof_action=pass:enable='between(t,{maker_start:.3f},{maker_end:.3f})'[v1]",
        f"[v1][market]overlay=0:0:eof_action=pass:enable='between(t,{market_start:.3f},{market_end:.3f})'[v2]",
        f"[v2][studio]overlay=0:0:eof_action=pass:enable='between(t,{studio_start:.3f},{studio_end:.3f})'[v3]",
        f"[v3][end]overlay=0:0:eof_action=pass:enable='between(t,{end_start:.3f},{end_end:.3f})'[v4]",
    ]
    last = "[v4]"
    next_index = 5
    if subtitle_rows:
        for i, (path, start, end) in enumerate(subtitle_rows):
            cmd += ["-loop", "1", "-framerate", "24", "-t", f"{seconds:.3f}", "-i", str(path)]
            filters.append(f"[{next_index}:v]format=rgba,fps=24[sub{i}]")
            out = f"[vs{i}]"
            filters.append(f"{last}[sub{i}]overlay=0:0:eof_action=pass:enable='between(t,{start:.3f},{end:.3f})'{out}")
            last = out
            next_index += 1
    filters.append(f"{last}fps=24,format=yuv420p[vout]")
    cmd += [
        "-filter_complex", ";".join(filters), "-map", "[vout]", "-map", "0:a:0",
        "-t", f"{seconds:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-r", "24", "-pix_fmt", "yuv420p", "-c:a", "copy", "-dn", "-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart", str(dest),
    ]
    run(cmd)
    streams = probe_streams(dest)
    if abs(streams.get("video", 0) - streams.get("audio", 0)) > 0.08:
        raise SystemExit(f"DURATION_MISMATCH {dest} {streams}")


def make_long_audio(dest: Path, extra: float) -> None:
    run([
        "ffmpeg", "-y", "-v", "error",
        "-i", str(AUDIO_V4), "-i", str(MUSIC_V4),
        "-filter_complex",
        f"[0:a]atrim=0:32.176,asetpts=PTS-STARTPTS[a0];"
        f"[1:a]atrim=32.176:{32.176 + extra:.3f},asetpts=PTS-STARTPTS[ah];"
        f"[0:a]atrim=32.176:{AUDIO_SECONDS:.3f},asetpts=PTS-STARTPTS[a1];"
        f"[a0][ah][a1]concat=n=3:v=0:a=1[a]",
        "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", str(dest),
    ])


def export_cut(tag: str, extra_hold: float) -> dict[str, object]:
    cut = OUT / tag
    cut.mkdir(parents=True, exist_ok=True)
    picture, timeline = build_picture(cut / "parts", extra_hold)
    seconds = AUDIO_SECONDS + extra_hold
    audio = AUDIO_V4
    if extra_hold:
        audio = cut / "complete-long.m4a"
        make_long_audio(audio, extra_hold)
    clean = cut / f"onder-de-lampen-clean-{tag}.mp4"
    mux(picture, audio, clean, seconds)
    layers = cut / "layers"
    overlays = make_overlay_pngs(layers)
    write_srt(layers / "onder-de-lampen-nl.srt", extra_hold)
    branded = cut / f"onder-de-lampen-branded-{tag}.mp4"
    subtitled = cut / f"onder-de-lampen-subtitled-{tag}.mp4"
    preview = cut / f"onder-de-lampen-preview-{tag}.mp4"
    subtitle_rows = make_subtitle_pngs(layers, extra_hold)
    burn_overlays(clean, overlays, branded, seconds, extra_hold, None)
    burn_overlays(clean, overlays, subtitled, seconds, extra_hold, subtitle_rows)
    shutil.copy2(subtitled, preview)
    for path in (clean, branded, subtitled, preview):
        shutil.copy2(path, CLIP / path.name)
    report = {
        "tag": tag,
        "seconds": seconds,
        "timeline": timeline,
        "files": {p.name: {"duration": probe_duration(p), "streams": probe_streams(p)} for p in (clean, branded, subtitled, preview)},
    }
    (cut / "assemble-report.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    main_report = export_cut("v7", 0.0)
    long_report = export_cut("v7-long", 3.0)
    summary = {"main": main_report, "long": long_report, "audioV4Preserved": str(AUDIO_V4)}
    (OUT / "assemble-report.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
