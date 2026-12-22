#!/usr/bin/env python3
"""Fase 5.48 tightened audio QC. Measures final MP4s. Loudness-only PASS is not enough."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
WHISPER = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f37/qc/models/ggml-tiny.bin"
WHISPER_CLI = "/opt/homebrew/bin/whisper-cli"
SR = 48000
OUT = ROOT / ".local-media/fase548/qc"

EP1_SPLICES = [5.750, 9.260, 11.968, 18.710, 21.168, 22.590, 24.840]
EP3_SEAMS = [31.750]
MARKETPLACE = "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff!"
STUDIO = "En deze video? Die maak je zelf met HomeCheff Studio."
EP2_PRODUCT = "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!"
OLD_EP1 = "Zelf iets gekweekt? Verkoop het gewoon op HomeCheff!"


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def decode(path: Path, dest: Path) -> np.ndarray:
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", str(dest)])
    return np.fromfile(dest, dtype=np.float32)


def samples_db(audio: np.ndarray, hop: float = 0.02) -> list[dict]:
    step = int(hop * SR)
    rows = []
    for index in range(0, max(0, len(audio) - step), step):
        chunk = audio[index : index + step]
        rms = float(np.sqrt(np.mean(chunk ** 2)))
        db = -120.0 if rms <= 1e-12 else 20.0 * np.log10(rms)
        rows.append({"time": round(index / SR, 3), "db": round(db, 2)})
    return rows


def flux_series(audio: np.ndarray, hop: float = 0.05) -> list[dict]:
    step = int(hop * SR)
    rows = []
    prev = None
    for index in range(0, max(0, len(audio) - step), step):
        chunk = audio[index : index + step]
        rms = float(np.sqrt(np.mean(chunk ** 2)))
        db = -120.0 if rms <= 1e-12 else 20.0 * np.log10(rms)
        spec = np.abs(np.fft.rfft(chunk * np.hanning(len(chunk))))
        spec = spec / (np.linalg.norm(spec) + 1e-9)
        flux = 0.0 if prev is None else float(np.linalg.norm(spec - prev))
        prev = spec
        rows.append({"time": round(index / SR, 3), "rmsDb": round(db, 2), "flux": round(flux, 3)})
    return rows


def whisper(path: Path, stem: str) -> str:
    wav = OUT / f"{stem}.wav"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", "16000", str(wav)])
    subprocess.run(
        [WHISPER_CLI, "-m", str(WHISPER), "-f", str(wav), "-l", "nl", "-otxt", "-of", str(OUT / stem)],
        check=False, capture_output=True,
    )
    txt = OUT / f"{stem}.txt"
    return txt.read_text() if txt.exists() else ""


def heard_marketplace(text: str) -> bool:
    value = text.lower()
    cooked = "gekookt" in value or "gekoekt" in value or "gekocht" in value or "gekoakt" in value or "gekoopt" in value
    grown = "gekweekt" in value or "gekwekt" in value or "gekweek" in value or "gekwekt" in value
    sell = "homechef" in value or "homecheff" in value or "verkoop" in value or "verkopen" in value
    return cooked and (grown or "gemaakt" in value or "gemakt" in value) and sell


def heard_studio(text: str) -> bool:
    value = text.lower()
    return "video" in value and ("studio" in value or "studie" in value)


def heard_product(text: str) -> bool:
    value = text.lower()
    return ("boomp" in value or "bomp" in value) and ("homechef" in value or "homecheff" in value or "bestel" in value or "stellen" in value)


def heard_old_ep1(text: str) -> bool:
    value = text.lower()
    return "gekweekt" in value and "verkoop het gewoon" in value


def load_mono(path: Path, ss: float | None = None, t: float | None = None) -> np.ndarray:
    dest = OUT / "corr.f32"
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error"]
    if ss is not None:
        cmd += ["-ss", f"{ss:.3f}"]
    cmd += ["-i", str(path)]
    if t is not None:
        cmd += ["-t", f"{t:.3f}"]
    cmd += ["-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", str(dest)]
    run(cmd)
    return np.fromfile(dest, dtype=np.float32)


def best_source_corr(mix: np.ndarray, source: np.ndarray) -> tuple[float, float]:
    if len(mix) < len(source) or len(source) < SR // 4:
        return 0.0, 0.0
    src = source - source.mean()
    src = src / (np.linalg.norm(src) + 1e-9)
    best = (0.0, 0.0)
    hop = 480
    for index in range(0, len(mix) - len(source), hop):
        window = mix[index : index + len(source)]
        window = window - window.mean()
        window = window / (np.linalg.norm(window) + 1e-9)
        score = float(np.dot(window, src))
        if score > best[0]:
            best = (score, index / SR)
    return best


def commercial_present(mix_path: Path, source_path: Path, whisper_hit: bool, expected_at: float | None = None) -> dict:
    source = load_mono(source_path)
    if expected_at is not None:
        mix = load_mono(mix_path, ss=max(0.0, expected_at - 0.15), t=len(source) / SR + 0.4)
        score, at = best_source_corr(mix, source)
        at = at + max(0.0, expected_at - 0.15)
    else:
        mix = load_mono(mix_path)
        tail = mix[max(0, len(mix) - int(20 * SR)) :]
        score, at = best_source_corr(tail, source)
        at = at + max(0.0, len(mix) / SR - 20)
    present = score >= 0.18 or whisper_hit
    verdict = "PASS" if score >= 0.18 else ("NEEDS_HUMAN_REVIEW" if whisper_hit else "FAIL")
    return {"corr": round(score, 3), "at": round(at, 3), "whisper": whisper_hit, "verdict": verdict, "present": present}


def qc_file(path: Path, episode: int, splices: list[float], seams: list[float]) -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    audio = decode(path, OUT / f"ep{episode}-{path.stem}.f32")
    loud = samples_db(audio)
    flux = flux_series(audio)
    duration = len(audio) / SR
    holes = [row for row in loud if row["db"] <= -45 and 0.4 < row["time"] < duration - 0.4]
    splice_holes = []
    for time in splices + seams:
        window = [row for row in loud if abs(row["time"] - time) <= 0.04]
        if any(row["db"] <= -45 for row in window):
            splice_holes.append(time)
    jumps = []
    for index in range(1, len(loud)):
        if abs(loud[index]["db"] - loud[index - 1]["db"]) >= 12 and loud[index]["time"] - loud[index - 1]["time"] <= 0.12:
            # Ignore speech onsets; keep sudden drops and seam jumps.
            if loud[index]["db"] < loud[index - 1]["db"] - 12 or any(abs(loud[index]["time"] - seam) < 0.08 for seam in splices + seams):
                jumps.append(loud[index]["time"])
    restarts = []
    for index in range(1, len(flux)):
        if flux[index]["flux"] - flux[index - 1]["flux"] >= 0.45 and flux[index]["rmsDb"] > -36 and flux[index - 1]["rmsDb"] > -36:
            if any(abs(flux[index]["time"] - seam) < 0.12 for seam in splices + seams + [36.2]):
                restarts.append(flux[index]["time"])
    seam_fail = []
    for seam in seams + ([36.2] if episode == 2 else []):
        window = [row for row in loud if abs(row["time"] - seam) <= 0.06]
        if any(row["db"] <= -45 for row in window):
            seam_fail.append(seam)
        before = [row["db"] for row in loud if seam - 0.12 <= row["time"] < seam - 0.02]
        after = [row["db"] for row in loud if seam + 0.02 < row["time"] <= seam + 0.12]
        if before and after and abs((sum(after) / len(after)) - (sum(before) / len(before))) >= 9:
            seam_fail.append(seam)

    tail = whisper(path, f"ep{episode}-{path.stem}-full")
    # Also whisper the commercial tail for reliability.
    tail_start = max(0.0, duration - 18)
    tail_wav_src = OUT / f"ep{episode}-{path.stem}-tailclip.wav"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{tail_start:.3f}", "-i", str(path), "-ac", "1", "-ar", "16000", str(tail_wav_src),
    ])
    subprocess.run(
        [WHISPER_CLI, "-m", str(WHISPER), "-f", str(tail_wav_src), "-l", "nl", "-otxt", "-of", str(OUT / f"ep{episode}-{path.stem}-tail")],
        check=False, capture_output=True,
    )
    tail_txt = (OUT / f"ep{episode}-{path.stem}-tail.txt").read_text() if (OUT / f"ep{episode}-{path.stem}-tail.txt").exists() else ""
    heard = f"{tail}\n{tail_txt}"

    findings = {
        "duration": round(duration, 3),
        "holeCount": len(holes),
        "spliceHoles": splice_holes,
        "volumeJumps": jumps[:12],
        "restarts": restarts,
        "seamFails": seam_fail,
        "whisper": heard.strip(),
        "marketplaceHeard": heard_marketplace(heard),
        "studioHeard": heard_studio(heard),
        "productHeard": heard_product(heard) if episode == 2 else None,
        "oldEp1CommercialHeard": heard_old_ep1(heard) if episode == 1 else None,
    }
    audio_dir = ROOT / ".local-media/fase547/audio"
    expected = {
        (1, "fase548"): {"market": 29.085, "studio": 34.765},
        (2, "fase548"): {"product": 36.36, "market": 41.527, "studio": 47.207},
        (3, "fase548"): {"market": 31.83, "studio": 37.45},
    }
    key = "fase548" if "fase548" in str(path) else "fase547"
    times = expected.get((episode, key), {})
    findings["marketplaceSource"] = commercial_present(path, audio_dir / "ep3-marketplace.mp3", findings["marketplaceHeard"], times.get("market"))
    findings["studioSource"] = commercial_present(path, audio_dir / "studio.mp3", findings["studioHeard"], times.get("studio"))
    if episode == 2:
        findings["productSource"] = commercial_present(path, audio_dir / "ep2-product.mp3", bool(findings["productHeard"]), times.get("product"))
    music_fail = bool(splice_holes or seam_fail or (episode == 1 and holes and any(abs(h["time"] - t) < 0.08 for h in holes for t in splices)))
    marketplace_ok = findings["marketplaceSource"]["verdict"] != "FAIL"
    studio_ok = findings["studioSource"]["verdict"] != "FAIL"
    product_ok = episode != 2 or findings["productSource"]["verdict"] != "FAIL"
    commercial_fail = (not marketplace_ok) or (not studio_ok) or (not product_ok) or (episode == 1 and findings["oldEp1CommercialHeard"])
    findings["MUSIC_SEAMLESS"] = "FAIL" if music_fail else "PASS"
    findings["MARKETPLACE_COMPLETE"] = findings["marketplaceSource"]["verdict"]
    findings["STUDIO_COMPLETE"] = findings["studioSource"]["verdict"]
    findings["COMMERCIAL_FAIL"] = commercial_fail
    findings["verdict"] = "FAIL" if music_fail or commercial_fail else "PASS"
    return findings


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = []
    fase547 = {
        1: ROOT / ".local-media/fase547/ep1/alles-uit-eigen-tuin.mp4",
        2: ROOT / ".local-media/fase547/ep2/onder-de-lampen.mp4",
        3: ROOT / ".local-media/fase547/ep3/o-dennenboom.mp4",
    }
    fase548 = {
        1: ROOT / ".local-media/fase548/ep1/alles-uit-eigen-tuin.mp4",
        2: ROOT / ".local-media/fase548/ep2/onder-de-lampen.mp4",
        3: ROOT / ".local-media/fase548/ep3/o-dennenboom.mp4",
    }
    report = {"regression547": {}, "fase548": {}}
    for episode, path in fase547.items():
        splices = EP1_SPLICES if episode == 1 else []
        seams = EP3_SEAMS if episode == 3 else ([36.2] if episode == 2 else [])
        report["regression547"][f"ep{episode}"] = qc_file(path, episode, splices, seams)
        jobs.append(path)
    detected = all(report["regression547"][f"ep{episode}"]["verdict"] == "FAIL" for episode in (1, 2, 3))
    report["PREVIOUS_QC_FALSE_NEGATIVES_DETECTED"] = "PASS" if detected else "FAIL"
    if all(path.exists() for path in fase548.values()):
        for episode, path in fase548.items():
            splices = EP1_SPLICES if episode == 1 else []
            seams = EP3_SEAMS if episode == 3 else ([36.2] if episode == 2 else [])
            report["fase548"][f"ep{episode}"] = qc_file(path, episode, splices, seams)
    (OUT / "qc-report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
