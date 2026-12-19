#!/usr/bin/env python3
"""Local QC for Onder de lampen v7.1. Detects duplicate dialogue. No provider calls."""
from __future__ import annotations

import json
import math
import re
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
P38 = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f38"
OUT = P38 / "deliver"
QC = P38 / "qc"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
WHISPER = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f37/qc/models/ggml-tiny.bin"

LINES = [
    {"id": "hello", "speaker": "DESIGNER", "start": 5.600, "end": 8.804, "file": "hello-15e994b4a8ee7242e6be.mp3"},
    {"id": "count", "speaker": "Rasta", "start": 9.084, "end": 10.756, "file": "count-f15696c041bb8026a4da.mp3"},
    {"id": "lamps", "speaker": "DESIGNER", "start": 11.036, "end": 14.333, "file": "lamps-8c32a638fa40349f82bc.mp3"},
    {"id": "twenty", "speaker": "Rasta", "start": 14.613, "end": 17.167, "file": "v6-twenty-a.mp3"},
    {"id": "self", "speaker": "DESIGNER", "start": 18.051, "end": 21.999, "file": "v4-self-9cde875343d4fae54d3c.mp3"},
    {"id": "same", "speaker": "Rasta", "start": 22.279, "end": 25.065, "file": "v4-same-08da9086edf47058c172.mp3"},
    {"id": "cheff", "speaker": "CHEFF", "start": 25.345, "end": 27.481, "file": "v3-added-cheff-91bb5db85d77965afbdf.mp3"},
    {"id": "come", "speaker": "DESIGNER", "start": 27.761, "end": 29.433, "file": "come-b02a5cf0657dc2fcf5ae.mp3"},
    {"id": "bow", "speaker": "Rasta", "start": 29.713, "end": 31.896, "file": "bow-193f0a5db3a74e4b8bdf.mp3"},
    {"id": "no", "speaker": "Sergio", "start": 32.176, "end": 34.176, "file": "v5-no.mp3"},
    {"id": "close", "speaker": "Sergio", "start": 36.156, "end": 44.716, "file": "close-93e6999bf07e53211780.mp3"},
]
OLD = {
    "hello": 5.400,
    "count": 8.884,
    "lamps": 10.836,
    "twenty": 14.413,
    "self": 17.666,
    "same": 19.803,
    "come": 21.569,
    "bow": 25.641,
    "no": 28.104,
    "close": 30.244,
}
COMPARE = [
    ("hello", 5.20, 3.80),
    ("twenty", 14.20, 3.40),
    ("self", 17.80, 4.40),
    ("cheff", 25.10, 2.80),
    ("bow", 29.40, 2.80),
    ("no", 31.80, 2.80),
    ("close", 35.80, 5.20),
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> dict:
    return json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)], text=True))


def ebur128(path: Path) -> dict:
    proc = subprocess.run(["ffmpeg", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    summary = proc.stderr.split("Summary:")[-1]

    def grab(label: str):
        match = re.search(rf"{label}:\s+(-?[0-9.]+)", summary)
        return float(match.group(1)) if match else None

    return {"I": grab("I"), "LRA": grab("LRA"), "TP": grab("Peak")}


def to_wav(src: Path, dest: Path, seconds: float | None = None, start: float = 0.0) -> None:
    cmd = ["ffmpeg", "-y", "-v", "error"]
    if start:
        cmd += ["-ss", f"{start:.3f}"]
    cmd += ["-i", str(src)]
    if seconds:
        cmd += ["-t", f"{seconds:.3f}"]
    cmd += ["-ac", "1", "-ar", "8000", str(dest)]
    run(cmd)


def read_wav(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as handle:
        raw = handle.readframes(handle.getnframes())
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32)


def corr(a: np.ndarray, b: np.ndarray) -> float:
    n = min(len(a), len(b))
    if n < 200:
        return 0.0
    a = a[:n] - a[:n].mean()
    b = b[:n] - b[:n].mean()
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    return 0.0 if denom == 0 else float(np.dot(a, b) / denom)


def rms_db(samples: np.ndarray) -> float:
    if samples.size == 0:
        return -120.0
    acc = float(np.mean(samples * samples))
    return -120.0 if acc <= 1 else 10 * math.log10(acc / (32768 ** 2))


def best_corr(hay: np.ndarray, needle: np.ndarray, start_s: float, window_s: float = 0.35) -> float:
    sr = 8000
    start = max(0, int((start_s - window_s) * sr))
    end = min(len(hay) - len(needle), int((start_s + window_s) * sr))
    best = -1.0
    step = 40
    if end <= start:
        return 0.0
    for lag in range(start, end, step):
        best = max(best, corr(hay[lag:lag + len(needle)], needle))
    return best


def framemd5(path: Path, dest: Path) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-map", "0:v:0", "-f", "framemd5", str(dest)])


def make_compares() -> None:
    v7 = CLIP / "onder-de-lampen-preview-v7.mp4"
    v71 = CLIP / "onder-de-lampen-preview-v71.mp4"
    for name, start, dur in COMPARE:
        dest = CLIP / f"onder-de-lampen-compare-v7-v71-{name}.mp4"
        run([
            "ffmpeg", "-y", "-v", "error",
            "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", str(v7),
            "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", str(v71),
            "-filter_complex", "[0:v]scale=540:960[l];[1:v]scale=540:960[r];[l][r]hstack=inputs=2[v];[0:a][1:a]concat=n=2:v=0:a=1[a]",
            "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "160k",
            str(dest),
        ])
        (OUT / dest.name).write_bytes(dest.read_bytes())


def whisper(path: Path, dest: Path) -> str:
    wav = dest.with_suffix(".wav")
    run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-ac", "1", "-ar", "16000", str(wav)])
    if not WHISPER.exists():
        dest.write_text("WHISPER_MODEL_MISSING\n")
        return "WHISPER_MODEL_MISSING"
    subprocess.run(["whisper-cli", "-m", str(WHISPER), "-f", str(wav), "-l", "nl", "-otxt", "-of", str(dest.with_suffix(""))], check=False, capture_output=True)
    txt = dest.with_suffix(".txt")
    text = txt.read_text() if txt.exists() else ""
    dest.write_text(text)
    return text


def residual_old_hits(media: Path, label: str) -> list[dict]:
    work = QC / label
    work.mkdir(parents=True, exist_ok=True)
    to_wav(media, work / "mix.wav")
    hay = read_wav(work / "mix.wav")
    residual = hay.copy()
    needles: dict[str, np.ndarray] = {}
    for line in LINES:
        to_wav(SPEECH / line["file"], work / f"{line['id']}.wav", seconds=1.0)
        needle = read_wav(work / f"{line['id']}.wav")
        needles[line["id"]] = needle
        sr = 8000
        start = max(0, int((line["start"] - 0.25) * sr))
        end = min(len(hay) - len(needle), int((line["start"] + 0.25) * sr))
        best_lag = start
        best_c = -1.0
        for lag in range(start, max(start + 1, end), 8):
            value = corr(hay[lag:lag + len(needle)], needle)
            if value > best_c:
                best_c = value
                best_lag = lag
        segment = residual[best_lag:best_lag + len(needle)]
        n = min(len(segment), len(needle))
        denom = float(np.dot(needle[:n], needle[:n])) or 1.0
        gain = float(np.dot(segment[:n], needle[:n])) / denom
        residual[best_lag:best_lag + n] -= gain * needle[:n]
    rows = []
    for line in LINES:
        if line["id"] not in OLD or abs(OLD[line["id"]] - line["start"]) <= 0.45:
            continue
        rows.append({
            "id": line["id"],
            "oldStart": OLD[line["id"]],
            "corr": round(best_corr(residual, needles[line["id"]], OLD[line["id"]], window_s=0.18), 3),
        })
    return rows


def inspect_mix(label: str, media: Path) -> dict:
    work = QC / label
    work.mkdir(parents=True, exist_ok=True)
    to_wav(media, work / "mix.wav")
    hay = read_wav(work / "mix.wav")
    hits = []
    old_hits = []
    for line in LINES:
        to_wav(SPEECH / line["file"], work / f"{line['id']}.wav", seconds=min(1.2, max(0.4, line["end"] - line["start"])))
        needle = read_wav(work / f"{line['id']}.wav")
        planned = best_corr(hay, needle, line["start"])
        hits.append({"id": line["id"], "plannedCorr": round(planned, 3), "present": planned >= 0.28})
        if line["id"] in OLD and abs(OLD[line["id"]] - line["start"]) > 0.45:
            old = best_corr(hay, needle, OLD[line["id"]], window_s=0.18)
            old_hits.append({"id": line["id"], "oldStart": OLD[line["id"]], "oldCorr": round(old, 3), "duplicate": old >= 0.20})
    silence = hay[int(34.30 * 8000):int(35.80 * 8000)]
    return {
        "label": label,
        "plannedHits": hits,
        "oldTimelineHits": old_hits,
        "duplicateCount": sum(1 for row in old_hits if row["duplicate"]),
        "plannedPresent": sum(1 for row in hits if row["present"]),
        "productSilenceRms": round(rms_db(silence), 2),
    }


def main() -> None:
    QC.mkdir(parents=True, exist_ok=True)
    report: dict = {"phase": "5.1F.38"}
    v7 = CLIP / "onder-de-lampen-preview-v7.mp4"
    v71 = CLIP / "onder-de-lampen-preview-v71.mp4"
    master = SPEECH / "complete-v71.wav"
    extracted = QC / "preview-v71-audio.wav"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(v71), "-vn", "-ac", "2", "-ar", "48000", str(extracted)])

    report["v7"] = inspect_mix("v7", v7)
    report["v6"] = inspect_mix("v6", CLIP / "onder-de-lampen-preview-v6.mp4")
    report["v71"] = inspect_mix("v71", v71)
    report["effects"] = inspect_mix("effects", SPEECH / "effects.mp3")
    report["effectsClean"] = inspect_mix("effects-v71", CLIP / "onder-de-lampen-effects-v71.wav")
    report["music"] = inspect_mix("music-v71", CLIP / "onder-de-lampen-music-v71.wav")

    framemd5(CLIP / "onder-de-lampen-clean-v7.mp4", QC / "clean-v7.framemd5")
    framemd5(CLIP / "onder-de-lampen-clean-v71.mp4", QC / "clean-v71.framemd5")
    v7_frames = (QC / "clean-v7.framemd5").read_text().splitlines()
    v71_frames = (QC / "clean-v71.framemd5").read_text().splitlines()
    hashes7 = [line.split(",")[-1].strip() for line in v7_frames if line and not line.startswith("#")]
    hashes71 = [line.split(",")[-1].strip() for line in v71_frames if line and not line.startswith("#")]
    report["frameCountV7"] = len(hashes7)
    report["frameCountV71"] = len(hashes71)
    report["framesIdentical"] = hashes7 == hashes71 and len(hashes7) > 0

    report["masterLoudness"] = ebur128(master)
    report["previewLoudness"] = ebur128(extracted)
    report["monoLoudness"] = ebur128(P38 / "stems" / "mono-v71.wav")
    report["phoneLoudness"] = ebur128(P38 / "stems" / "phone-sim-v71.wav")
    master_probe = probe(master)
    video_probe = probe(v71)
    audio_dur = float(master_probe["format"]["duration"])
    video_dur = float(video_probe["format"]["duration"])
    report["audioDuration"] = audio_dur
    report["videoDuration"] = video_dur
    report["durationDifference"] = round(abs(video_dur - audio_dur), 3)
    streams = {stream["codec_type"]: stream for stream in video_probe["streams"]}
    report["resolution"] = f"{streams['video']['width']}x{streams['video']['height']}"
    report["fps"] = streams["video"].get("r_frame_rate")

    to_wav(master, QC / "master8.wav")
    to_wav(extracted, QC / "mp48.wav")
    report["mp4VsMasterCorr"] = round(corr(read_wav(QC / "master8.wav"), read_wav(QC / "mp48.wav")), 3)

    report["whisperV7"] = whisper(v7, QC / "whisper-v7")
    report["whisperV71"] = whisper(v71, QC / "whisper-v71")
    report["whisperEffects"] = whisper(SPEECH / "effects.mp3", QC / "whisper-effects")
    report["whisperEffectsClean"] = whisper(CLIP / "onder-de-lampen-effects-v71.wav", QC / "whisper-effects-v71")
    report["whisperMusic"] = whisper(CLIP / "onder-de-lampen-music-v71.wav", QC / "whisper-music-v71")

    make_compares()
    report["v7Residual"] = residual_old_hits(v7, "v7-residual")
    report["v6Residual"] = residual_old_hits(CLIP / "onder-de-lampen-preview-v6.mp4", "v6-residual")
    report["v71Residual"] = residual_old_hits(v71, "v71-residual")
    report["v7NegativeDetected"] = any(row["corr"] >= 0.20 for row in report["v7Residual"])
    report["v71Positive"] = (
        report["v71"]["plannedPresent"] == 11
        and report["v71"]["duplicateCount"] == 0
        and all(row["corr"] < 0.20 for row in report["v71Residual"])
    )
    (QC / "qc-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps({
        "v7DuplicateCount": report["v7"]["duplicateCount"],
        "v71PlannedPresent": report["v71"]["plannedPresent"],
        "v71DuplicateCount": report["v71"]["duplicateCount"],
        "framesIdentical": report["framesIdentical"],
        "masterLoudness": report["masterLoudness"],
        "mp4VsMasterCorr": report["mp4VsMasterCorr"],
        "v7NegativeDetected": report["v7NegativeDetected"],
        "v71Positive": report["v71Positive"],
    }, indent=2))


if __name__ == "__main__":
    main()
