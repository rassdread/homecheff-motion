#!/usr/bin/env python3
"""Local QC for Onder de lampen v7. Measurements only; no provider calls."""
from __future__ import annotations

import json
import math
import re
import struct
import subprocess
import wave
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageStat

ROOT = Path(__file__).resolve().parents[1]
P37 = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f37"
OUT = P37 / "deliver"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
QC = P37 / "qc"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
PREVIEW = CLIP / "onder-de-lampen-preview-v7.mp4"
CLEAN = CLIP / "onder-de-lampen-clean-v7.mp4"
AUDIO = SPEECH / "complete-v7.wav"

LINES = [
    {"id": "hello", "speaker": "DESIGNER", "start": 5.600, "end": 8.804},
    {"id": "count", "speaker": "Rasta", "start": 9.084, "end": 10.756},
    {"id": "lamps", "speaker": "DESIGNER", "start": 11.036, "end": 14.333},
    {"id": "twenty", "speaker": "Rasta", "start": 14.613, "end": 17.167},
    {"id": "self", "speaker": "DESIGNER", "start": 18.051, "end": 21.999},
    {"id": "same", "speaker": "Rasta", "start": 22.279, "end": 25.065},
    {"id": "cheff", "speaker": "CHEFF", "start": 25.345, "end": 27.481},
    {"id": "come", "speaker": "DESIGNER", "start": 27.761, "end": 29.433},
    {"id": "bow", "speaker": "Rasta", "start": 29.713, "end": 31.896},
    {"id": "no", "speaker": "Sergio", "start": 32.176, "end": 34.176},
    {"id": "close", "speaker": "Sergio", "start": 36.156, "end": 44.716},
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> dict:
    raw = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)], text=True)
    return json.loads(raw)


def ebur128(path: Path) -> dict:
    proc = subprocess.run(["ffmpeg", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    summary = proc.stderr.split("Summary:")[-1]
    def grab(label: str):
        match = re.search(rf"{label}:\s+(-?[0-9.]+)", summary)
        return float(match.group(1)) if match else None
    return {"I": grab("I"), "LRA": grab("LRA"), "TP": grab("Peak")}


def extract_wav(src: Path, dest: Path) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-ac", "1", "-ar", "16000", str(dest)])


def read_wav(path: Path):
    with wave.open(str(path), "rb") as handle:
        sr = handle.getframerate()
        raw = handle.readframes(handle.getnframes())
    samples = struct.unpack("<" + "h" * (len(raw) // 2), raw)
    return sr, samples


def rms_db(chunk) -> float:
    if not chunk:
        return -120.0
    acc = sum(s * s for s in chunk) / len(chunk)
    return -120.0 if acc <= 1 else 10 * math.log10(acc / (32768 ** 2))


def frame_at(video: Path, t: float, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.3f}", "-i", str(video), "-frames:v", "1", str(dest)])


def mouth_energy(image: Image.Image) -> float:
    w, h = image.size
    crop = image.crop((int(w * 0.32), int(h * 0.38), int(w * 0.68), int(h * 0.58))).convert("L")
    stat = ImageStat.Stat(crop)
    return float(stat.var[0])


def audio_envelope(samples, sr, start, end, hop=0.04167):
    values = []
    t = start
    while t < end:
        a = int(t * sr)
        b = int(min(len(samples), (t + hop) * sr))
        values.append(rms_db(samples[a:b]))
        t += hop
    return values


def correlate(a: list[float], b: list[float]) -> tuple[int, float]:
    if not a or not b:
        return 0, 0.0
    n = min(len(a), len(b))
    a = a[:n]
    b = b[:n]
    best_lag = 0
    best = -1e9
    for lag in range(-4, 5):
        score = 0.0
        count = 0
        for i in range(n):
            j = i + lag
            if 0 <= j < n:
                score += a[i] * b[j]
                count += 1
        if count:
            score /= count
        if score > best:
            best = score
            best_lag = lag
    return best_lag, best


def black_or_frozen(video: Path) -> dict:
    proc = subprocess.run(["ffmpeg", "-i", str(video), "-vf", "blackdetect=d=0.08:pic_th=0.96,freezedetect=n=0.003:d=0.4", "-an", "-f", "null", "-"], capture_output=True, text=True)
    blacks = re.findall(r"black_start:([0-9.]+).*black_end:([0-9.]+)", proc.stderr)
    freezes = re.findall(r"freeze_start: ([0-9.]+)", proc.stderr)
    return {"black": blacks, "freezeStarts": freezes}


def social_sheet(frame: Path, dest: Path, size: tuple[int, int]) -> None:
    im = Image.open(frame).convert("RGB").resize(size, Image.Resampling.LANCZOS)
    overlay = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    w, h = size
    draw.rectangle((0, 0, w, int(h * 0.08)), fill=(220, 40, 40, 55))
    draw.rectangle((0, int(h * 0.82), w, h), fill=(220, 40, 40, 55))
    draw.rectangle((int(w * 0.88), int(h * 0.32), w, int(h * 0.82)), fill=(220, 40, 40, 55))
    Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB").save(dest, quality=90)


def main() -> None:
    QC.mkdir(parents=True, exist_ok=True)
    frames = QC / "final"
    frames.mkdir(exist_ok=True)
    report: dict = {"files": {}, "lines": [], "windows": {}}
    for path in [PREVIEW, CLEAN, CLIP / "onder-de-lampen-branded-v7.mp4", CLIP / "onder-de-lampen-subtitled-v7.mp4", CLIP / "onder-de-lampen-subonly-v7.mp4", AUDIO]:
        info = probe(path)
        video = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
        audio = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
        report["files"][path.name] = {
            "duration": float(info["format"]["duration"]),
            "width": video.get("width") if video else None,
            "height": video.get("height") if video else None,
            "fps": video.get("r_frame_rate") if video else None,
            "audioDuration": float(audio["duration"]) if audio and audio.get("duration") else None,
        }
    report["loudness"] = ebur128(AUDIO)
    report["previewLoudness"] = ebur128(PREVIEW)
    extract_wav(AUDIO, QC / "v7.wav")
    sr, samples = read_wav(QC / "v7.wav")
    # per speaker window loudness from master
    speakers = {}
    for line in LINES:
        chunk = samples[int(line["start"] * sr):int(line["end"] * sr)]
        speakers.setdefault(line["speaker"], []).append(rms_db(chunk))
        dest = frames / f"p-{line['start']:.2f}.jpg"
        frame_at(PREVIEW, min(line["start"] + 0.35, line["end"] - 0.05), dest)
    report["speakerRms"] = {name: round(sum(vals) / len(vals), 2) for name, vals in speakers.items()}

    # lipsync: mouth variance vs audio envelope on clean picture
    extract_wav(CLEAN, QC / "clean-v7.wav")
    _, clean_samples = read_wav(QC / "clean-v7.wav")
    measured = 0
    max_dev = 0
    unverified = 0
    for line in LINES:
        visible = line["id"] not in {"bow"}  # bow is on product/atelier, mouth may be small
        times = []
        t = line["start"]
        mouths = []
        tmp = QC / "lip-tmp"
        tmp.mkdir(exist_ok=True)
        while t < line["end"] - 0.04:
            fp = tmp / f"{line['id']}-{t:.2f}.jpg"
            frame_at(CLEAN, t, fp)
            mouths.append(mouth_energy(Image.open(fp)))
            times.append(t)
            t += 1 / 12
            if len(mouths) >= 10:
                break
        env = audio_envelope(clean_samples, sr, line["start"], line["start"] + len(mouths) / 12)
        # normalize
        def norm(vals):
            if not vals:
                return vals
            lo, hi = min(vals), max(vals)
            if hi - lo < 1e-6:
                return [0.0] * len(vals)
            return [(v - lo) / (hi - lo) for v in vals]
        lag, score = correlate(norm(mouths), norm(env[:len(mouths)]))
        deviation_ms = int(round(lag * (1000 / 12)))
        status = "NOT_CHECKED"
        if visible and mouths and max(mouths) - min(mouths) > 8:
            measured += 1
            max_dev = max(max_dev, abs(deviation_ms))
            status = "MEASURED"
        else:
            unverified += 1
            status = "UNVERIFIED"
        report["lines"].append({
            "id": line["id"],
            "speaker": line["speaker"],
            "start": line["start"],
            "end": line["end"],
            "mouthSamples": len(mouths),
            "mouthRange": round((max(mouths) - min(mouths)), 2) if mouths else 0,
            "lagFrames": lag,
            "deviationMs": deviation_ms if status == "MEASURED" else None,
            "score": round(score, 3),
            "status": status,
        })

    stamps = [0.8, 2.4, 3.6, 7.0, 9.8, 15.2, 16.8, 26.3, 31.7, 33.0, 34.6, 35.6, 37.2, 39.2, 42.0, 45.4, 46.05]
    for t in stamps:
        frame_at(PREVIEW, t, frames / f"p-{t:.2f}.jpg")
        frame_at(CLEAN, t, frames / f"c-{t:.2f}.jpg")
    last = frames / "last.jpg"
    frame_at(PREVIEW, 46.05, last)
    last_im = Image.open(last).convert("L")
    report["lastFrameMean"] = round(ImageStat.Stat(last_im).mean[0], 2)
    report["blackFreeze"] = black_or_frozen(PREVIEW)
    # social previews
    social = QC / "social"
    social.mkdir(exist_ok=True)
    for size in [(360, 640), (390, 844), (430, 932), (1080, 1920)]:
        social_sheet(frames / "p-15.20.jpg", social / f"sub-{size[0]}x{size[1]}.jpg", size)
        social_sheet(frames / "p-37.20.jpg", social / f"product-{size[0]}x{size[1]}.jpg", size)
        social_sheet(frames / "p-45.40.jpg", social / f"end-{size[0]}x{size[1]}.jpg", size)
    # phone sim intelligibility: dialogue windows vs music-only windows
    phone = OUT / "audio/phone-sim.wav"
    if phone.exists():
        extract_wav(phone, QC / "phone.wav")
        psr, psamples = read_wav(QC / "phone.wav")
        report["phoneSpeechRms"] = round(rms_db(psamples[int(25.345 * psr):int(27.481 * psr)]), 2)
        report["phoneOpenRms"] = round(rms_db(psamples[int(1.5 * psr):int(3.2 * psr)]), 2)
    report["lipsyncMeasured"] = measured
    report["lipsyncUnverified"] = unverified
    report["maxDeviationMs"] = max_dev
    (QC / "v7-qc.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps({k: report[k] for k in ("loudness", "speakerRms", "lipsyncMeasured", "lipsyncUnverified", "maxDeviationMs", "lastFrameMean")}, indent=2))


if __name__ == "__main__":
    main()
