#!/usr/bin/env python3
"""Assemble Onder de lampen v7 from approved v6 picture and stems. Keeps earlier masters."""
from __future__ import annotations

import json
import math
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageStat

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
P36 = PROD / "prod-51f36"
P37 = PROD / "prod-51f37"
OUT = P37 / "deliver"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
PRODUCTS = ROOT / ".local-media/orders/products/onder-de-lampen/originals"
CLEAN_V6 = CLIP / "onder-de-lampen-clean-v6.mp4"
AUDIO_V6 = SPEECH / "complete-v6.mp3"
AUDIO_V7 = SPEECH / "complete-v7.wav"
AUDIO_V7_MP3 = SPEECH / "complete-v7.mp3"
MUSIC_V4 = SPEECH / "music-v4.mp3"
EFFECTS = SPEECH / "effects.mp3"
BRAND = ROOT / "public/brand/homecheff-mark.png"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"
AUDIO_SECONDS = 46.186
PLAN = P37 / "finish-plan.json"

LINES = [
    {"id": "hello", "speaker": "DESIGNER", "speakerId": "designer", "text": "Hé Rasta… ik verkoop ook boompjes op HomeCheff.", "start": 5.600, "end": 8.804, "file": "hello-15e994b4a8ee7242e6be.mp3"},
    {"id": "count", "speaker": "Rasta", "speakerId": "rasta", "text": "Serieus?! Hoeveel heb je er?", "start": 9.084, "end": 10.756, "file": "count-f15696c041bb8026a4da.mp3"},
    {"id": "lamps", "speaker": "DESIGNER", "speakerId": "designer", "text": "Een stuk of twintig… allemaal binnen, onder de lampen.", "start": 11.036, "end": 14.333, "file": "lamps-8c32a638fa40349f82bc.mp3"},
    {"id": "twenty", "speaker": "Rasta", "speakerId": "rasta", "text": "Twintig…? Brother… ik mag er maar vijf.", "start": 14.613, "end": 17.167, "file": "v6-twenty-a.mp3"},
    {"id": "self", "speaker": "DESIGNER", "speakerId": "designer", "text": "En ik draai ze allemaal zelf… heb er nét nog eentje gedraaid.", "start": 18.051, "end": 21.999, "file": "v4-self-9cde875343d4fae54d3c.mp3"},
    {"id": "same", "speaker": "Rasta", "speakerId": "rasta", "text": "Ja, maar ik kan óók zelf draaien, hoor!", "start": 22.279, "end": 25.065, "file": "v4-same-08da9086edf47058c172.mp3"},
    {"id": "cheff", "speaker": "CHEFF", "speakerId": "cheff", "text": "Mon dieu… laat maar zien die boompjes dan!", "start": 25.345, "end": 27.481, "file": "v3-added-cheff-91bb5db85d77965afbdf.mp3"},
    {"id": "come", "speaker": "DESIGNER", "speakerId": "designer", "text": "Kom… loop maar mee.", "start": 27.761, "end": 29.433, "file": "come-b02a5cf0657dc2fcf5ae.mp3"},
    {"id": "bow", "speaker": "Rasta", "speakerId": "rasta", "text": "Dus als ik er ook zo'n strikje om doe…", "start": 29.713, "end": 31.896, "file": "bow-193f0a5db3a74e4b8bdf.mp3"},
    {"id": "no", "speaker": "Sergio", "speakerId": "sergio", "text": "Nee broer… gaan we niet doen.", "spoken": "Nee broer… gaan we nie doen.", "start": 32.176, "end": 34.176, "file": "v5-no.mp3"},
    {"id": "close", "speaker": "Sergio", "speakerId": "sergio", "text": "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff. Ook zo'n video maken? HomeCheff Studio.", "start": 36.156, "end": 44.716, "file": "close-93e6999bf07e53211780.mp3"},
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def ebur128(path: Path) -> dict[str, float | None]:
    proc = subprocess.run(["ffmpeg", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    summary = proc.stderr.split("Summary:")[-1]
    def grab(label: str) -> float | None:
        import re
        match = re.search(rf"{label}:\s+(-?[0-9.]+)", summary)
        return float(match.group(1)) if match else None
    return {"I": grab("I"), "LRA": grab("LRA"), "TP": grab("Peak")}


def write_progress(step: str, extra: dict | None = None) -> None:
    payload = {"phase": "5.1F.37", "step": step, **(extra or {})}
    (P37 / "progress-51f37.json").write_text(json.dumps(payload, indent=2) + "\n")


def measure_stems() -> list[dict]:
    rows = []
    loud = json.loads((P37 / "qc/v6-loudness.json").read_text())
    key = {
        "hello": "hello_DESIGNER",
        "count": "count_Rasta",
        "lamps": "lamps_DESIGNER",
        "twenty": "twenty_Rasta",
        "self": "self_DESIGNER",
        "same": "same_Rasta",
        "cheff": "cheff_CHEFF",
        "come": "come_DESIGNER",
        "bow": "bow_Rasta",
        "no": "no_Sergio",
        "close": "close_Sergio",
    }
    for line in LINES:
        measured = loud["lines"][key[line["id"]]]
        rows.append({
            "id": line["id"],
            "speakerId": line["speakerId"],
            "lufs": measured["ebur128"]["I"],
            "truePeakDb": measured["ebur128"]["TP"],
            "noiseFloorDb": measured["astats"]["noiseFloor"],
        })
    return rows


def write_finish_input() -> Path:
    stems = measure_stems()
    payload = {
        "width": 1080,
        "height": 1920,
        "duration": AUDIO_SECONDS,
        "stems": stems,
        "speech": [{"id": line["id"], "speakerId": line["speakerId"], "start": line["start"], "end": line["end"]} for line in LINES],
        "productPhotos": [{"start": 34.176, "end": 36.156}, {"start": 36.156, "end": 38.356}],
        "reconstructedProductShots": [{"start": 30.813, "end": 32.176}],
        "productBox": {"x": 160, "y": 90, "width": 760, "height": 1380},
        "faceBoxes": [{"x": 220, "y": 180, "width": 640, "height": 620}],
        "actionBoxes": [{"x": 260, "y": 980, "width": 560, "height": 220}],
        "makerLines": ["Handgemaakt door Wioleta", "@wioletasiwo · HomeCheff"],
        "comedySilence": [{"start": 32.176, "end": 32.40}, {"start": 34.176, "end": 36.156}],
        "lipsync": [{"id": line["id"], "deviationMs": None, "measured": False} for line in LINES],
        "defects": [
            {"id": "dialogue-balance", "kind": "audio", "localFix": True},
            {"id": "product-text-overlap", "kind": "overlay", "localFix": True},
            {"id": "subtitle-safe-area", "kind": "overlay", "localFix": True},
        ],
        "approvedReuse": [
            "onder-de-lampen-clean-v6.mp4",
            "v6-twenty-a.mp3",
            "v5-no.mp3",
            "ef4832aa17b670a7.jpg",
            "8e54ba04e524133a.jpg",
        ],
    }
    path = P37 / "finish-input.json"
    path.write_text(json.dumps(payload, indent=2) + "\n")
    return path


def load_plan() -> dict:
    return json.loads(PLAN.read_text())


def master_audio(plan: dict) -> None:
    work = OUT / "audio"
    work.mkdir(parents=True, exist_ok=True)
    gains = {row["id"]: row for row in plan["dialogue"]}
    processed = []
    for line in LINES:
        src = SPEECH / line["file"]
        dest = work / f"{line['id']}.wav"
        gain = gains[line["id"]]
        filters = [f"highpass=f={int(gain['highpassHz'])}", "aresample=48000", "aformat=channel_layouts=stereo"]
        if gain["denoise"]:
            filters.append("afftdn=nr=8:nf=-30")
        filters.append("equalizer=f=180:t=q:w=1.1:g=-1.5")
        filters.append("equalizer=f=3200:t=q:w=1.2:g=1.8")
        if gain["deess"]:
            filters.append("equalizer=f=6500:t=q:w=1.4:g=-2.5")
        if gain["compress"]:
            filters.append("acompressor=threshold=-18dB:ratio=2.4:attack=12:release=120:makeup=1.5")
        else:
            filters.append("acompressor=threshold=-16dB:ratio=1.8:attack=15:release=140:makeup=1")
        filters.append(f"volume={gain['gainDb']}dB")
        filters.append("afade=t=in:st=0:d=0.012")
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-af", ",".join(filters), str(dest)])
        processed.append((line, dest))

    ducked = work / "music-ducked.wav"
    speech_expr = "+".join([f"between(t,{line['start']:.3f},{line['end']:.3f})" for line in LINES])
    silence_expr = "between(t,32.176,32.400)+between(t,34.176,36.156)"
    duck = 10 ** (-float(plan["musicDuckDb"]) / 20)
    music_filter = (
        f"aresample=48000,aformat=channel_layouts=stereo,"
        f"volume='if({silence_expr},0,if({speech_expr},{duck:.4f},1))':eval=frame,"
        f"afade=t=in:st=0:d=0.08,afade=t=out:st=45.70:d=0.48"
    )
    run(["ffmpeg", "-y", "-v", "error", "-i", str(MUSIC_V4), "-af", music_filter, str(ducked)])

    fx = work / "effects-lift.wav"
    fx_filter = (
        "aresample=48000,aformat=channel_layouts=stereo,"
        "volume='if(between(t,0,5.60),0.55,if(between(t,27.70,29.50),0.42,if(between(t,32.176,36.156),0,0.18)))':eval=frame"
    )
    run(["ffmpeg", "-y", "-v", "error", "-i", str(EFFECTS), "-af", fx_filter, "-t", f"{AUDIO_SECONDS:.3f}", str(fx)])

    inputs = ["-i", str(ducked), "-i", str(fx)]
    filters = ["[0:a]volume=1.0[bed]", "[1:a]volume=1.0[fx]"]
    labels = ["[bed]", "[fx]"]
    for index, (line, dest) in enumerate(processed, start=2):
        inputs += ["-i", str(dest)]
        delay = int(round(line["start"] * 1000))
        filters.append(f"[{index}:a]adelay={delay}|{delay}[s{index}]")
        labels.append(f"[s{index}]")
    filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=longest:normalize=0,atrim=0:{AUDIO_SECONDS:.3f},alimiter=limit=0.89[pre]")
    premix = work / "premix.wav"
    run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filters), "-map", "[pre]", str(premix)])

    measured = ebur128(premix)
    (work / "premix-loudness.json").write_text(json.dumps(measured, indent=2) + "\n")
    target = float(plan["masterLufs"])
    current = measured["I"] if measured["I"] is not None else -20.0
    gain = target - current
    limited = work / "master.wav"
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(premix),
        "-af", f"volume={gain:.2f}dB,alimiter=limit=0.84:attack=5:release=50,loudnorm=I={target}:TP={plan['truePeakDb']}:LRA=8:linear=true",
        "-ar", "48000", "-ac", "2", str(limited),
    ])
    # lock duration and true peak
    run(["ffmpeg", "-y", "-v", "error", "-i", str(limited), "-t", f"{AUDIO_SECONDS:.3f}", "-af", "alimiter=limit=0.84", str(AUDIO_V7)])
    final = ebur128(AUDIO_V7)
    if final["I"] is None or final["I"] > -14.0 or final["I"] < -16.2 or (final["TP"] is not None and final["TP"] > -1.0):
        adjust = (-15.0 - (final["I"] or -15.0))
        corrected = work / "master-corrected.wav"
        run(["ffmpeg", "-y", "-v", "error", "-i", str(AUDIO_V7), "-af", f"volume={adjust:.2f}dB,alimiter=limit=0.79", "-t", f"{AUDIO_SECONDS:.3f}", str(corrected)])
        corrected.replace(AUDIO_V7)
    run(["ffmpeg", "-y", "-v", "error", "-i", str(AUDIO_V7), "-c:a", "libmp3lame", "-q:a", "2", str(AUDIO_V7_MP3)])
    phone = work / "phone-sim.wav"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(AUDIO_V7), "-af", "highpass=f=300,lowpass=f=3400,acompressor=threshold=-18dB:ratio=2:attack=10:release=80", str(phone)])


def product_plate(src: Path, dest: Path, scale: float, y_shift: int) -> None:
    photo = Image.open(src).convert("RGB")
    fitted = ImageOps.fit(photo, (1080, 1920), method=Image.Resampling.LANCZOS)
    if scale < 0.999 or y_shift:
        canvas = fitted.filter(ImageFilter.GaussianBlur(18))
        nw, nh = int(1080 * scale), int(1920 * scale)
        resized = fitted.resize((nw, nh), Image.Resampling.LANCZOS)
        x = (1080 - nw) // 2
        y = min(1920 - nh, max(0, (1920 - nh) // 2 + y_shift))
        canvas.paste(resized, (x, y))
        fitted = canvas
    dest.parent.mkdir(parents=True, exist_ok=True)
    fitted.save(dest, quality=95)


def encode_still(src: Path, dest: Path, seconds: float) -> None:
    frames = max(1, int(round(seconds * 24)))
    vf = (
        f"scale=1080:1920,zoompan=z='min(1.02,1+0.02*on/{frames})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)+8':d={frames}:s=1080x1920:fps=24,format=yuv420p"
    )
    run(["ffmpeg", "-y", "-v", "error", "-threads", "2", "-loop", "1", "-i", str(src), "-t", f"{seconds:.3f}", "-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", str(dest)])


def rebuild_picture(plan: dict) -> Path:
    parts = OUT / "parts"
    parts.mkdir(parents=True, exist_ok=True)
    purple = parts / "orig-purple.jpg"
    redgreen = parts / "orig-redgreen.jpg"
    product_plate(PRODUCTS / "ef4832aa17b670a7.jpg", purple, 1.0, 0)
    product_plate(PRODUCTS / "8e54ba04e524133a.jpg", redgreen, 1.0, 0)
    head = parts / "head.mp4"
    tail = parts / "tail.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(CLEAN_V6), "-t", "34.176", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", str(head)])
    run(["ffmpeg", "-y", "-v", "error", "-ss", "38.356", "-i", str(CLEAN_V6), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", str(tail)])
    encode_still(purple, parts / "orig-purple.mp4", 1.000)
    encode_still(redgreen, parts / "orig-redgreen.mp4", 0.980)
    encode_still(purple, parts / "orig-purple-2.mp4", 2.200)
    concat = parts / "concat.txt"
    concat.write_text(
        "\n".join([
            f"file '{head}'",
            f"file '{parts / 'orig-purple.mp4'}'",
            f"file '{parts / 'orig-redgreen.mp4'}'",
            f"file '{parts / 'orig-purple-2.mp4'}'",
            f"file '{tail}'",
        ]) + "\n"
    )
    picture = parts / "picture.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat), "-c", "copy", str(picture)])
    return picture


def mux(picture: Path, dest: Path) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(AUDIO_V7), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-t", f"{AUDIO_SECONDS:.3f}", "-movflags", "+faststart", str(dest)])


def wrap_text(text: str, max_chars: int = 32) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        nxt = f"{current} {word}".strip()
        if len(nxt) > max_chars and current:
            lines.append(current)
            current = word
        else:
            current = nxt
    if current:
        lines.append(current)
    if len(lines) <= 2:
        return lines
    return [lines[0], " ".join(lines[1:])]


def make_overlay_pngs(layer_dir: Path, plan: dict) -> dict[str, Path]:
    layer_dir.mkdir(parents=True, exist_ok=True)
    font_lg = ImageFont.truetype(FONT, 54)
    font_md = ImageFont.truetype(FONT, 42)
    font_sm = ImageFont.truetype(FONT_REG, 34)
    paths: dict[str, Path] = {}
    maker_y = 1608
    brand_y = 168

    def card(name: str, lines: list[tuple[str, ImageFont.FreeTypeFont]], y: int) -> Path:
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
        path = layer_dir / f"{name}.png"
        im.save(path)
        paths[name] = path
        return path

    card("maker", [("Handgemaakt door Wioleta", font_md), ("@wioletasiwo · HomeCheff", font_sm)], maker_y)
    card("market", [("Zelf gekookt, gemaakt of gekweekt?", font_md), ("Ontdek en verkoop op HomeCheff", font_lg), ("homecheff.eu", font_sm)], brand_y)
    card("studio", [("Ook zo'n video maken?", font_md), ("HomeCheff Studio", font_lg), ("studio.homecheff.eu", font_sm)], 1460)
    end = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    draw = ImageDraw.Draw(end)
    if BRAND.exists():
        mark = Image.open(BRAND).convert("RGBA")
        mark.thumbnail((148, 148))
        end.alpha_composite(mark, ((1080 - mark.width) // 2, 1488))
    draw.rounded_rectangle((230, 1650, 850, 1838), radius=18, fill=(12, 10, 8, 176))
    draw.text((292, 1672), "HomeCheff", font=font_lg, fill=(255, 255, 255, 255))
    draw.text((328, 1746), "homecheff.eu", font=font_md, fill=(255, 255, 255, 255))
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
        text = "\n".join(wrap_text(line["text"], 34))
        rows.append(f"{i}\n{ts(line['start'])} --> {ts(line['end'])}\n{text}\n")
    path.write_text("\n".join(rows), encoding="utf-8")


def make_subtitle_pngs(layer_dir: Path, plan: dict) -> list[tuple[Path, float, float]]:
    font = ImageFont.truetype(FONT, 46)
    rows = []
    y = int(plan["subtitleY"])
    for line in LINES:
        im = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        draw = ImageDraw.Draw(im)
        wrapped = wrap_text(line["text"], 32)
        heights = []
        widths = []
        for text in wrapped:
            bbox = draw.textbbox((0, 0), text, font=font)
            widths.append(bbox[2] - bbox[0])
            heights.append(bbox[3] - bbox[1])
        block_h = sum(heights) + 18 * (len(wrapped) - 1)
        yy = y
        max_w = max(widths) if widths else 0
        draw.rounded_rectangle((max(48, (1080 - max_w) // 2 - 22), yy - 14, min(1032, (1080 + max_w) // 2 + 22), yy + block_h + 18), radius=16, fill=(12, 10, 8, 196))
        for text, tw, th in zip(wrapped, widths, heights):
            x = max(56, (1080 - tw) // 2)
            draw.text((x, yy), text, font=font, fill=(255, 255, 255, 255))
            yy += th + 18
        path = layer_dir / f"sub-{line['id']}.png"
        im.save(path)
        rows.append((path, line["start"], line["end"]))
    return rows


def burn_overlays(clean: Path, overlays: dict[str, Path], dest: Path, subtitle_rows: list[tuple[Path, float, float]] | None, plan: dict) -> None:
    maker = plan["makerWindow"] or {"start": 34.176, "end": 38.356}
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(clean)]
    for key in ("maker", "market", "studio", "endcard"):
        cmd += ["-loop", "1", "-framerate", "24", "-t", "46.20", "-i", str(overlays[key])]
    filters = [
        "[1:v]format=rgba,fps=24[maker]",
        "[2:v]format=rgba,fps=24[market]",
        "[3:v]format=rgba,fps=24[studio]",
        "[4:v]format=rgba,fps=24[end]",
        f"[0:v][maker]overlay=0:0:eof_action=pass:enable='between(t,{maker['start']:.3f},{maker['end']:.3f})'[v1]",
        "[v1][market]overlay=0:0:eof_action=pass:enable='between(t,38.356,41.500)'[v2]",
        "[v2][studio]overlay=0:0:eof_action=pass:enable='between(t,41.500,44.716)'[v3]",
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


def make_cover() -> Path:
    src = CLIP / "v5-group.png"
    if not src.exists():
        src = PRODUCTS / "ef4832aa17b670a7.jpg"
    im = Image.open(src).convert("RGB")
    cover = ImageOps.fit(im, (1080, 1920), method=Image.Resampling.LANCZOS)
    path = OUT / "onder-de-lampen-cover-v7.jpg"
    cover.save(path, quality=92)
    return path


def social_preview(frame: Path, dest: Path, size: tuple[int, int]) -> None:
    im = Image.open(frame).convert("RGB").resize(size, Image.Resampling.LANCZOS)
    overlay = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    w, h = size
    draw.rectangle((0, 0, w, int(h * 0.08)), fill=(255, 40, 40, 50))
    draw.rectangle((0, int(h * 0.82), w, h), fill=(255, 40, 40, 50))
    draw.rectangle((int(w * 0.88), int(h * 0.35), w, int(h * 0.82)), fill=(255, 40, 40, 50))
    draw.rectangle((int(w * 0.08), int(h * 0.70), int(w * 0.86), int(h * 0.80)), outline=(80, 220, 120, 180), width=2)
    out = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
    out.save(dest, quality=90)


def main() -> None:
    P37.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    (P37 / "qc").mkdir(parents=True, exist_ok=True)
    write_progress("plan")
    finish_input = write_finish_input()
    subprocess.check_call(["npx", "tsx", str(ROOT / "scripts/plan-publish-finish.ts"), str(finish_input), str(PLAN)], cwd=str(ROOT))
    plan = load_plan()
    write_progress("audio", {"plan": str(PLAN)})
    master_audio(plan)
    write_progress("picture")
    picture = rebuild_picture(plan)
    clean = OUT / "onder-de-lampen-clean-v7.mp4"
    mux(picture, clean)
    layers = OUT / "layers"
    overlays = make_overlay_pngs(layers, plan)
    write_srt(layers / "onder-de-lampen-nl-v7.srt")
    branded = OUT / "onder-de-lampen-branded-v7.mp4"
    subtitled = OUT / "onder-de-lampen-subtitled-v7.mp4"
    subtitle_only = OUT / "onder-de-lampen-subonly-v7.mp4"
    subtitle_rows = make_subtitle_pngs(layers, plan)
    write_progress("overlays")
    burn_overlays(clean, overlays, branded, None, plan)
    burn_overlays(clean, overlays, subtitled, subtitle_rows, plan)
    # subtitle-only: burn subtitles on clean without brand overlays
    empty = dict(overlays)
    # reuse burn with brand disabled by copying clean and overlaying only subs
    cmd_clean = clean
    burn_overlays_subs_only(cmd_clean, subtitle_rows, subtitle_only)
    preview = OUT / "onder-de-lampen-preview-v7.mp4"
    shutil.copy2(subtitled, preview)
    cover = make_cover()
    timeline = {
        "duration": AUDIO_SECONDS,
        "base": "v6",
        "audio": str(AUDIO_V7),
        "picture": "v6 garden through punchline, original product photos rebuilt, v6 close and end",
        "makerWindow": plan["makerWindow"],
        "subtitleY": plan["subtitleY"],
        "sources": {
            "cleanV6": str(CLEAN_V6),
            "audioV6": str(AUDIO_V6),
            "musicV4": str(MUSIC_V4),
            "effects": str(EFFECTS),
            "purple": str(PRODUCTS / "ef4832aa17b670a7.jpg"),
            "redgreen": str(PRODUCTS / "8e54ba04e524133a.jpg"),
        },
        "lines": LINES,
    }
    (OUT / "timeline-v7.json").write_text(json.dumps(timeline, indent=2) + "\n")
    for name in (
        "onder-de-lampen-clean-v7.mp4",
        "onder-de-lampen-branded-v7.mp4",
        "onder-de-lampen-subtitled-v7.mp4",
        "onder-de-lampen-preview-v7.mp4",
        "onder-de-lampen-subonly-v7.mp4",
        "onder-de-lampen-cover-v7.jpg",
    ):
        src = OUT / name if name != "onder-de-lampen-cover-v7.jpg" else cover
        if src.exists():
            shutil.copy2(src, CLIP / name)
    shutil.copy2(AUDIO_V7, CLIP / "onder-de-lampen-audio-v7.wav")
    shutil.copy2(layers / "onder-de-lampen-nl-v7.srt", CLIP / "onder-de-lampen-nl-v7.srt")
    shutil.copy2(OUT / "timeline-v7.json", CLIP / "onder-de-lampen-timeline-v7.json")
    report = {
        "clean": str(clean),
        "branded": str(branded),
        "subtitled": str(subtitled),
        "preview": str(preview),
        "subonly": str(subtitle_only),
        "audioV6Preserved": str(AUDIO_V6),
        "audioV7": str(AUDIO_V7),
        "cover": str(cover),
        "durations": {p.name: probe_duration(p) for p in (clean, branded, subtitled, preview, AUDIO_V7)},
        "master": ebur128(AUDIO_V7),
    }
    (OUT / "assemble-report.json").write_text(json.dumps(report, indent=2) + "\n")
    write_progress("assembled", report)
    print(json.dumps(report))


def burn_overlays_subs_only(clean: Path, subtitle_rows: list[tuple[Path, float, float]], dest: Path) -> None:
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(clean)]
    filters = []
    last = "[0:v]"
    next_index = 1
    for i, (path, start, end) in enumerate(subtitle_rows):
        cmd += ["-loop", "1", "-framerate", "24", "-t", "46.20", "-i", str(path)]
        filters.append(f"[{next_index}:v]format=rgba,fps=24[sub{i}]")
        out = f"[vs{i}]"
        enable = f"between(t,{start:.3f},{end:.3f})"
        filters.append(f"{last}[sub{i}]overlay=0:0:eof_action=pass:enable='{enable}'{out}")
        last = out
        next_index += 1
    filters.append(f"{last}fps=24,format=yuv420p[vout]")
    cmd += ["-filter_complex", ";".join(filters), "-map", "[vout]", "-map", "0:a:0", "-t", "46.186", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", str(dest)]
    run(cmd)


if __name__ == "__main__":
    main()
