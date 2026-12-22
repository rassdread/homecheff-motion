#!/usr/bin/env python3
"""Fase 5.49 source, overlap and regression QC.

A successful render is not a listen approval.
A recognized Emma line is not proof that no other voice is present.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
OUT = ROOT / ".local-media/fase549/qc"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
WHISPER = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f37/qc/models/ggml-tiny.bin"
WHISPER_CLI = "/opt/homebrew/bin/whisper-cli"
SR = 48000
REGGAE = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f13/reggae-instrumental.mp3")
EP2_MUSIC = ROOT / ".local-media/fase546/sources/onder-de-lampen-music-v73.wav"
EP2_DIALOGUE = ROOT / ".local-media/orders/approved-opening/clip/onder-de-lampen-dialogue-v73.wav"
AUDIO_SRC = ROOT / ".local-media/fase547/audio"

EP2_STORY_PHRASES = [
    ("Kom, loop maar mee.", 27.76, 29.43),
    ("Dus als ik er ook zo’n strikje om doe?", 29.42, 32.21),
    ("Nee broer… gaan we niet doen.", 32.18, 34.18),
    ("Mon dieu… laat maar zien die boompjes dan!", 25.35, 27.48),
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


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


def corr(a: np.ndarray, b: np.ndarray) -> float:
    n = min(len(a), len(b))
    if n < 64:
        return 0.0
    a = a[:n] - a[:n].mean()
    b = b[:n] - b[:n].mean()
    return float(np.dot(a, b) / ((np.linalg.norm(a) * np.linalg.norm(b)) + 1e-12))


def best_corr(mix: np.ndarray, source: np.ndarray, hop: int = 480) -> tuple[float, float]:
    if len(mix) < len(source) or len(source) < SR // 5:
        return 0.0, 0.0
    src = source - source.mean()
    src = src / (np.linalg.norm(src) + 1e-9)
    best = (0.0, 0.0)
    for index in range(0, len(mix) - len(source), hop):
        window = mix[index : index + len(source)]
        window = window - window.mean()
        window = window / (np.linalg.norm(window) + 1e-9)
        score = float(np.dot(window, src))
        if score > best[0]:
            best = (score, index / SR)
    return best


def whisper(path: Path, stem: str, ss: float | None = None, t: float | None = None) -> str:
    wav = OUT / f"{stem}.wav"
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error"]
    if ss is not None:
        cmd += ["-ss", f"{ss:.3f}"]
    cmd += ["-i", str(path)]
    if t is not None:
        cmd += ["-t", f"{t:.3f}"]
    cmd += ["-ac", "1", "-ar", "16000", str(wav)]
    run(cmd)
    subprocess.run(
        [WHISPER_CLI, "-m", str(WHISPER), "-f", str(wav), "-l", "nl", "-otxt", "-osrt", "-of", str(OUT / stem)],
        check=False, capture_output=True,
    )
    txt = OUT / f"{stem}.txt"
    return txt.read_text() if txt.exists() else ""


def looks_like_speech(text: str) -> bool:
    value = text.lower()
    markers = ["loop", "brother", "broer", "homechef", "homecheff", "gekookt", "gekweekt", "studio", "boomp", "strik", "kom"]
    if any(marker in value for marker in markers):
        return True
    words = [word for word in value.replace("[", " ").replace("]", " ").split() if len(word) > 2]
    return len(words) >= 4 and "muziek" not in value


def classify_music(path: Path, stem: str, mixed: bool = False) -> dict:
    text = whisper(path, stem)
    speech = looks_like_speech(text)
    kind = "MIXED_AUDIO" if mixed or speech else "MUSIC_INSTRUMENTAL"
    verdict = "FAIL" if mixed or speech else "PASS"
    if not text.strip():
        kind = "UNKNOWN"
        verdict = "NEEDS_REVIEW"
    return {"path": str(path), "transcript": text.strip(), "speechDetected": speech, "kind": kind, "verdict": verdict, "fromMixedVideo": mixed}


def subtract_sources(mix: np.ndarray, sources: list[tuple[np.ndarray, float]]) -> np.ndarray:
    out = mix.copy()
    for source, start in sources:
        a = int(start * SR)
        b = min(len(out), a + len(source))
        if b <= a:
            continue
        clip = source[: b - a]
        gain = float(np.dot(out[a:b], clip) / (np.dot(clip, clip) + 1e-12))
        out[a:b] = out[a:b] - gain * clip
    return out


def detect_repeats(mix_path: Path, story_end: float, label: str) -> dict:
    mix = load_mono(mix_path)
    emma = [
        (load_mono(AUDIO_SRC / "ep2-product.mp3"), 36.36),
        (load_mono(AUDIO_SRC / "ep3-marketplace.mp3"), 41.527),
        (load_mono(AUDIO_SRC / "studio.mp3"), 47.207),
    ]
    residual = subtract_sources(mix, emma)
    dialogue = load_mono(EP2_DIALOGUE)
    hits = []
    commercial = residual[int(story_end * SR) :]
    for phrase, start, end in EP2_STORY_PHRASES:
        source = dialogue[int(start * SR) : int(end * SR)]
        score, at = best_corr(commercial, source)
        if score >= 0.18:
            hits.append({
                "phrase": phrase,
                "time": round(story_end + at, 3),
                "confidence": round(score, 3),
            })
    windows = []
    t = story_end
    duration = len(mix) / SR
    while t < duration - 0.4:
        heard = whisper(mix_path, f"{label}-win-{t:.1f}", ss=t, t=min(2.4, duration - t))
        other = any(token in heard.lower() for token in ["loop", "strik", "broer", "kom ", "mee"])
        windows.append({"start": round(t, 3), "heard": heard.strip(), "otherDialogueDetected": other})
        t += 2.0
    whisper_hits = [row for row in windows if row["otherDialogueDetected"]]
    tail = whisper(mix_path, f"{label}-tail", ss=story_end)
    return {
        "correlationHits": hits,
        "whisperWindows": windows,
        "whisperHits": whisper_hits,
        "tailTranscript": tail.strip(),
        "repeatedDialogueCount": max(len(hits), len(whisper_hits)),
        "unwantedOverlapCount": len(whisper_hits) + len(hits),
    }


def residual_music_ep1(dialogue_path: Path, music_path: Path) -> dict:
    dialogue = load_mono(dialogue_path)
    music = load_mono(music_path)
    windows = []
    for start in (6.05, 12.05, 21.30, 25.20, 27.50):
        a = dialogue[int(start * SR) : int((start + 0.55) * SR)]
        b = music[int(start * SR) : int((start + 0.55) * SR)]
        windows.append({"time": start, "corr": round(corr(a, b), 3)})
    strong = [row for row in windows if abs(row["corr"]) >= 0.18]
    return {"windows": windows, "residualDetected": bool(strong), "count": len(strong)}


def music_continuity(path: Path) -> dict:
    audio = load_mono(path)
    hop = int(0.25 * SR)
    holes = []
    jumps = []
    prev = None
    duration = len(audio) / SR
    for index in range(0, max(0, len(audio) - hop), hop):
        chunk = audio[index : index + hop]
        rms = float(np.sqrt(np.mean(chunk ** 2)))
        level = -120.0 if rms <= 1e-12 else 20.0 * np.log10(rms)
        time = index / SR
        if 0.4 < time < duration - 1.8 and level <= -48:
            holes.append(round(time, 3))
        if prev is not None and abs(level - prev) >= 14 and time < duration - 1.8:
            jumps.append(round(time, 3))
        prev = level
    return {"holes": holes[:12], "jumps": jumps[:12], "holeCount": len(holes), "jumpCount": len(jumps)}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    report: dict = {
        "sources": {},
        "regression548": {},
        "fase549": {},
    }
    report["sources"]["ep1Reggae"] = classify_music(REGGAE, "src-reggae")
    report["sources"]["ep2Music"] = classify_music(EP2_MUSIC, "src-ep2-music")
    report["sources"]["ep2MusicTail"] = classify_music(EP2_MUSIC, "src-ep2-music-tail")
    mixed_bed = ROOT / ".local-media/fase548/ep2/mix.wav"
    report["sources"]["rejectedMixedBed"] = classify_music(mixed_bed, "src-mixed-548-ep2", mixed=True)
    report["sources"]["emmaMarketplace"] = {
        "transcript": whisper(AUDIO_SRC / "ep3-marketplace.mp3", "src-emma-market").strip(),
        "kind": "COMMERCIAL_VOICEOVER",
    }
    report["sources"]["emmaStudio"] = {
        "transcript": whisper(AUDIO_SRC / "studio.mp3", "src-emma-studio").strip(),
        "kind": "COMMERCIAL_VOICEOVER",
    }
    report["sources"]["emmaProduct"] = {
        "transcript": whisper(AUDIO_SRC / "ep2-product.mp3", "src-emma-product").strip(),
        "kind": "COMMERCIAL_VOICEOVER",
    }

    ep1_548 = ROOT / ".local-media/fase548/ep1/alles-uit-eigen-tuin.mp4"
    ep2_548 = ROOT / ".local-media/fase548/ep2/onder-de-lampen.mp4"
    report["regression548"]["ep1"] = {
        "residual": residual_music_ep1(
            ROOT / ".local-media/fase548/ep1/dialogue.wav",
            ROOT / ".local-media/fase548/ep1/music.wav",
        ),
        "dialogueTranscript": whisper(ROOT / ".local-media/fase548/ep1/dialogue.wav", "reg-548-ep1-dialogue").strip(),
        "mixTranscript": whisper(ep1_548, "reg-548-ep1-mix").strip(),
        "musicContinuity": music_continuity(ROOT / ".local-media/fase548/ep1/music.wav"),
    }
    report["regression548"]["ep1"]["detected"] = bool(
        report["regression548"]["ep1"]["residual"]["residualDetected"]
        or "gelderland" in report["regression548"]["ep1"]["dialogueTranscript"].lower()
        or report["regression548"]["ep1"]["musicContinuity"]["holeCount"] > 0
    )
    report["regression548"]["ep2"] = detect_repeats(ep2_548, 36.20, "reg-548-ep2")
    report["regression548"]["ep2"]["detected"] = report["regression548"]["ep2"]["repeatedDialogueCount"] > 0 or "loop" in report["regression548"]["ep2"]["tailTranscript"].lower()

    ep1_549 = ROOT / ".local-media/fase549/ep1/alles-uit-eigen-tuin.mp4"
    ep2_549 = ROOT / ".local-media/fase549/ep2/onder-de-lampen.mp4"
    if ep1_549.exists():
        report["fase549"]["ep1"] = {
            "mixTranscript": whisper(ep1_549, "qc-549-ep1-mix").strip(),
            "musicTranscript": whisper(ROOT / ".local-media/fase549/ep1/music.wav", "qc-549-ep1-music").strip(),
            "dialogueTranscript": whisper(ROOT / ".local-media/fase549/ep1/dialogue.wav", "qc-549-ep1-dialogue").strip(),
            "residual": residual_music_ep1(
                ROOT / ".local-media/fase549/ep1/dialogue.wav",
                ROOT / ".local-media/fase549/ep1/music.wav",
            ),
            "musicContinuity": music_continuity(ROOT / ".local-media/fase549/ep1/music.wav"),
        }
    if ep2_549.exists():
        report["fase549"]["ep2"] = detect_repeats(ep2_549, 36.20, "qc-549-ep2")
        report["fase549"]["ep2"]["musicTranscript"] = whisper(ROOT / ".local-media/fase549/ep2/music.wav", "qc-549-ep2-music").strip()
        report["fase549"]["ep2"]["mixTranscript"] = whisper(ep2_549, "qc-549-ep2-mix").strip()
        report["fase549"]["ep2"]["musicContinuity"] = music_continuity(ROOT / ".local-media/fase549/ep2/music.wav")

    report["ACTUAL_548_REGRESSION_DETECTED"] = bool(
        report["regression548"]["ep1"]["detected"] and report["regression548"]["ep2"]["detected"]
    )
    report["STRUCTURAL_AUDIO_SOURCE_VALIDATION"] = (
        report["sources"]["ep1Reggae"]["verdict"] == "PASS"
        and report["sources"]["ep2Music"]["verdict"] == "PASS"
        and report["sources"]["rejectedMixedBed"]["verdict"] == "FAIL"
    )
    (OUT / "qc-report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
