#!/usr/bin/env python3
"""Fase 5.49: rebuild episode 1 and 2 audio from checked separate sources.

Episode 3 is locked and is never read for remounting or rewritten.
No residual music subtraction. No mixed story fragment as a music bed.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
OUT = ROOT / ".local-media/fase549"
AUDIO_SRC = ROOT / ".local-media/fase547/audio"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
REGGAE = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f13/reggae-instrumental.mp3")
GARDEN = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/sfx-garden.mp3")
CHEFF_SURPRISE = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/audio/cheff-surprise.mp3")
CHEFF_PRODUCE = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/audio/cheff-produce.mp3")
CHEFF_PUNCH = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/lipsync/cheff-punchline-4f11.mp4")
SERGIO = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/lipsync/sergio-dry-4f13.mp4")
EP1_PICTURE = ROOT / ".local-media/fase548/ep1/branded.mp4"
EP2_PICTURE = ROOT / ".local-media/fase548/ep2/picture.mp4"
EP2_LIVE = ROOT / ".local-media/fase546/ep2/onder-de-lampen-commercial.mp4"
EP2_MUSIC = ROOT / ".local-media/fase546/sources/onder-de-lampen-music-v73.wav"
EP2_DIALOGUE = ROOT / ".local-media/orders/approved-opening/clip/onder-de-lampen-dialogue-v73.wav"
EP3_LOCK = [
    ROOT / ".local-media/fase548/ep3/o-dennenboom.mp4",
    ROOT / ".local-media/fase548/ep3/o-dennenboom-master.mp4",
    ROOT / ".local-media/fase548/ep3/mix.wav",
    ROOT / ".local-media/fase548/ep3/music.wav",
]
EP1_RASTA = {
    "opening": ROOT / ".local-media/fase515/listen-e/ep1-opening.mp3",
    "grown": ROOT / ".local-media/fase515/listen-e/ep1-grown.mp3",
    "tomatoes": ROOT / ".local-media/fase515/listen-e/ep1-tomatoes.mp3",
    "broer": ROOT / ".local-media/fase515/listen-e/ep1-broer.mp3",
}
EP2_DENZEL = {
    "count": ROOT / ".local-media/fase515/listen-e/ep2-count.mp3",
    "twenty": ROOT / ".local-media/fase515/listen-e/ep2-twenty.mp3",
    "same": ROOT / ".local-media/fase515/listen-e/ep2-same.mp3",
    "bow": ROOT / ".local-media/fase515/listen-e/ep2-bow.mp3",
}
SR = 48000
MUSIC_SEEK = 0.85
EP1_DURATION = 39.208
EP2_STORY_END = 36.20
EP2_DURATION = 51.708
MARKETPLACE = "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff!"
STUDIO_LINE = "En deze video? Die maak je zelf met HomeCheff Studio."
EP2_PRODUCT = "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!"


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip())


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def decode(path: Path, dest: Path, ss: float | None = None, t: float | None = None) -> np.ndarray:
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error"]
    if ss is not None:
        cmd += ["-ss", f"{ss:.3f}"]
    cmd += ["-i", str(path)]
    if t is not None:
        cmd += ["-t", f"{t:.3f}"]
    cmd += ["-vn", "-ac", "2", "-ar", str(SR), "-f", "f32le", str(dest)]
    run(cmd)
    audio = np.fromfile(dest, dtype=np.float32)
    if audio.size == 0:
        return np.zeros((0, 2), dtype=np.float32)
    return audio.reshape(-1, 2)


def write_wav(path: Path, audio: np.ndarray) -> None:
    pcm = np.clip(audio, -1.0, 1.0)
    frames = (pcm * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(SR)
        handle.writeframes(frames.tobytes())


def write_mp3(wav: Path, mp3: Path) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "2", str(mp3),
    ])


def fit(audio: np.ndarray, samples: int) -> np.ndarray:
    if len(audio) == samples:
        return audio
    if len(audio) > samples:
        return audio[:samples]
    out = np.zeros((samples, 2), dtype=np.float32)
    out[: len(audio)] = audio
    return out


def rms(audio: np.ndarray) -> float:
    if audio.size == 0:
        return 0.0
    return float(np.sqrt(np.mean(np.square(audio))))


def db(audio: np.ndarray) -> float:
    value = rms(audio)
    return -120.0 if value <= 1e-12 else 20.0 * np.log10(value)


def overlay(base: np.ndarray, clip: np.ndarray, start: float, gain: float = 1.0) -> np.ndarray:
    out = base.copy()
    a = int(round(start * SR))
    b = min(len(out), a + len(clip))
    if a >= len(out) or b <= a:
        return out
    out[a:b] += clip[: b - a] * gain
    return out


def limiter(audio: np.ndarray, peak: float = 0.95) -> np.ndarray:
    current = float(np.max(np.abs(audio))) if audio.size else 0.0
    if current > peak:
        audio = audio * (peak / current)
    return audio.astype(np.float32)


def fade_out(audio: np.ndarray, seconds: float = 1.6) -> np.ndarray:
    out = audio.copy()
    fade = min(len(out), max(1, int(seconds * SR)))
    ramp = np.linspace(1.0, 0.0, fade, dtype=np.float32)[:, None]
    out[-fade:] *= ramp
    return out


def duck(music: np.ndarray, speech: np.ndarray, amount: float = 0.72) -> np.ndarray:
    env = np.abs(speech).mean(axis=1)
    win = int(0.05 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    smooth = np.convolve(env, kernel, mode="same")
    gain = np.ones_like(smooth)
    gain[smooth > 0.018] = amount
    gain = np.convolve(gain, kernel, mode="same")
    return music * gain[:, None]


def beat_period(audio: np.ndarray, start: float, end: float) -> float:
    hop = 480
    sl = audio[int(start * SR) : int(end * SR)].mean(axis=1)
    n = max(1, len(sl) // hop)
    env = np.array([np.mean(sl[i * hop : (i + 1) * hop] ** 2) for i in range(n)], dtype=np.float32)
    env = env - env.mean()
    best = (0.0, 73)
    for lag in range(30, 120):
        if lag >= len(env):
            break
        num = float(np.dot(env[:-lag], env[lag:]))
        if num > best[0]:
            best = (num, lag)
    period = best[1] * 0.01
    if period < 0.5:
        period *= 2
    return period


def healthy_end(audio: np.ndarray, floor_db: float = -42.0) -> float:
    hop = int(0.05 * SR)
    last = 0.0
    for index in range(0, len(audio) - hop, hop):
        if db(audio[index : index + hop]) > floor_db:
            last = (index + hop) / SR
    return last


def continue_on_bar(audio: np.ndarray, target_samples: int, body_start: float, body_end: float, beat: float) -> np.ndarray:
    """Keep the original playhead, then continue from a healthy bar with a long crossfade."""
    bar = max(1, int(round(beat * 4 * SR)))
    fade = min(bar * 2, max(int(0.8 * SR), bar))
    healthy_b = min(len(audio), max(1, int(body_end * SR)))
    body_a = max(0, int(body_start * SR))
    body = audio[body_a:healthy_b]
    if len(body) < bar * 2:
        body = audio[:healthy_b] if healthy_b > bar else audio
    usable = max(bar, (len(body) // bar) * bar)
    body = body[:usable]
    out = audio[: min(len(audio), healthy_b, target_samples)].copy()
    if len(out) >= target_samples:
        return out[:target_samples]
    guard = 0
    while len(out) < target_samples and guard < 16:
        guard += 1
        take = min(len(body), target_samples - len(out) + fade)
        chunk = body[:take].copy()
        if fade > 8 and len(out) > fade and len(chunk) > fade:
            ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
            out[-fade:] = out[-fade:] * (1.0 - ramp) + chunk[:fade] * ramp
            out = np.concatenate([out, chunk[fade:]], axis=0)
        else:
            out = np.concatenate([out, chunk], axis=0)
    if len(out) < target_samples:
        out = np.concatenate([out, np.zeros((target_samples - len(out), 2), dtype=np.float32)], axis=0)
    return out[:target_samples]


def speech_gain(clip: np.ndarray, target_db: float = -18.0) -> np.ndarray:
    current = db(clip)
    if current <= -80:
        return clip
    gain = 10 ** ((target_db - current) / 20.0)
    return clip * float(np.clip(gain, 0.35, 4.2))


def loop_ambience(source: np.ndarray, samples: int, gain: float) -> np.ndarray:
    if len(source) < 32:
        return np.zeros((samples, 2), dtype=np.float32)
    reps = int(np.ceil(samples / len(source)))
    tiled = np.tile(source, (reps, 1))[:samples]
    fade = min(int(0.04 * SR), len(source) // 4)
    if fade > 8:
        ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
        for start in range(len(source), samples, len(source)):
            end = min(samples, start + fade)
            n = end - start
            tiled[start:end] = tiled[start:end] * ramp[:n] + source[:n] * (1.0 - ramp[:n])
    return tiled * gain


def mux(picture: Path, wav: Path, dest: Path, duration: float) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-i", str(wav),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-t", f"{duration:.3f}", str(dest),
    ])


def export_variants(full: Path, stem: str, out_dir: Path) -> dict[str, str]:
    master = out_dir / f"{stem}-master.mp4"
    mobile = out_dir / f"{stem}-mobile.mp4"
    last15 = out_dir / f"{stem}-last15.mp4"
    run(["cp", str(full), str(master)])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(full),
        "-vf", "scale=720:-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "aac", "-ar", "48000", "-movflags", "+faststart", str(mobile),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{max(0, probe(full) - 15):.3f}", "-i", str(full),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-ar", "48000",
        "-movflags", "+faststart", str(last15),
    ])
    end = out_dir / "end.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{probe(full) - 0.35:.3f}", "-i", str(full), "-frames:v", "1", str(end)])
    return {"full": str(full), "master": str(master), "mobile": str(mobile), "last15": str(last15), "end": str(end)}


def remount_ep1() -> dict:
    work = OUT / "ep1"
    work.mkdir(parents=True, exist_ok=True)
    duration = EP1_DURATION
    target = int(round(duration * SR))
    dialogue = np.zeros((target, 2), dtype=np.float32)
    placements = [
        (EP1_RASTA["opening"], 0.00, -17.0),
        (CHEFF_SURPRISE, 6.96, -18.0),
        (EP1_RASTA["grown"], 9.291, -17.0),
        (CHEFF_PUNCH, 13.14, -17.5),
        (CHEFF_PRODUCE, 15.88, -17.5),
        (EP1_RASTA["tomatoes"], 18.749, -17.0),
        (EP1_RASTA["broer"], 22.665, -17.0),
        (SERGIO, 26.06, -17.5),
    ]
    for path, start, level in placements:
        clip = speech_gain(decode(path, work / f"{path.stem}.f32"), level)
        dialogue = overlay(dialogue, clip, start, 1.0)
    garden = decode(GARDEN, work / "garden.f32")
    ambience = loop_ambience(garden, target, 0.22)
    voices = limiter(dialogue + ambience)

    reggae = decode(REGGAE, work / "reggae.f32")
    beat = beat_period(reggae, 6.0, 26.0)
    healthy = min(29.4, healthy_end(reggae, -36.0) - 0.35)
    start = int(MUSIC_SEEK * SR)
    continued = continue_on_bar(reggae, start + target, 8.0, healthy, beat)
    bed = fit(continued[start : start + target], target)
    bed *= 0.28
    bed = fade_out(bed, 1.7)

    market = decode(AUDIO_SRC / "ep3-marketplace.mp3", work / "market.f32")
    studio = decode(AUDIO_SRC / "studio.mp3", work / "studio.f32")
    market_start = 29.085
    studio_start = 34.765
    speech = voices.copy()
    speech = overlay(speech, market, market_start, 1.28)
    speech = overlay(speech, studio, studio_start, 1.28)
    mix = limiter(duck(bed, speech, 0.74) + speech)

    write_wav(work / "dialogue.wav", speech)
    write_wav(work / "music.wav", bed)
    write_wav(work / "mix.wav", mix)
    write_mp3(work / "mix.wav", work / "alles-uit-eigen-tuin-mix.mp3")
    write_mp3(work / "music.wav", work / "alles-uit-eigen-tuin-music.mp3")
    write_mp3(work / "dialogue.wav", work / "alles-uit-eigen-tuin-dialogue.mp3")

    full = work / "alles-uit-eigen-tuin.mp4"
    mux(EP1_PICTURE, work / "mix.wav", full, duration)
    variants = export_variants(full, "alles-uit-eigen-tuin", work)
    report = {
        "episode": 1,
        "duration": round(probe(full), 3),
        "picture": str(EP1_PICTURE),
        "musicOffset": MUSIC_SEEK,
        "beat": round(beat, 3),
        "healthyEnd": round(healthy, 3),
        "marketStart": market_start,
        "studioStart": studio_start,
        "commercials": [MARKETPLACE, STUDIO_LINE],
        "sources": {
            "dialogue": [str(path) for path, *_ in placements],
            "ambience": str(GARDEN),
            "music": str(REGGAE),
            "residualSubtraction": False,
        },
        "mixMp3": str(work / "alles-uit-eigen-tuin-mix.mp3"),
        "musicMp3": str(work / "alles-uit-eigen-tuin-music.mp3"),
        "dialogueMp3": str(work / "alles-uit-eigen-tuin-dialogue.mp3"),
        **variants,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def remount_ep2() -> dict:
    work = OUT / "ep2"
    work.mkdir(parents=True, exist_ok=True)
    duration = EP2_DURATION
    target = int(round(duration * SR))
    story = decode(EP2_LIVE, work / "story.f32", t=EP2_STORY_END)
    music_src = decode(EP2_MUSIC, work / "ep2music.f32")
    beat = beat_period(music_src, 18.0, 31.0)
    healthy = min(45.6, healthy_end(music_src, -48.0))
    continued = continue_on_bar(music_src, target, 36.20, healthy, beat)
    # Keep original musical position: film time t uses source time t.
    bed = fit(continued, target)
    story_level = rms(story[int(30.0 * SR) : int(31.4 * SR)]) or 1e-6
    music_level = rms(bed[int(37.0 * SR) : int(38.4 * SR)]) or 1e-6
    bed *= float(np.clip((story_level * 0.42) / music_level, 0.8, 8.0))
    bed = fade_out(bed, 1.4)

    mix = np.zeros((target, 2), dtype=np.float32)
    keep = min(len(story), int(round(EP2_STORY_END * SR)))
    mix[:keep] = story[:keep]
    fade = int(0.18 * SR)
    join = keep
    if join > fade:
        ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
        mix[join - fade : join] = mix[join - fade : join] * (1.0 - ramp) + bed[join - fade : join] * ramp
    mix[join:] = bed[join:]

    product = decode(AUDIO_SRC / "ep2-product.mp3", work / "prod.f32")
    market = decode(AUDIO_SRC / "ep3-marketplace.mp3", work / "market.f32")
    studio = decode(AUDIO_SRC / "studio.mp3", work / "studio.f32")
    product_start = 36.36
    market_start = 41.527
    studio_start = 47.207
    speech = np.zeros_like(mix)
    speech = overlay(speech, product, product_start, 1.32)
    speech = overlay(speech, market, market_start, 1.32)
    speech = overlay(speech, studio, studio_start, 1.32)
    ducked = mix.copy()
    ducked[join:] = duck(mix[join:], speech[join:], 0.70)
    mix = limiter(ducked + speech)

    dialogue = decode(EP2_DIALOGUE, work / "dlg.f32")
    voices = np.zeros((target, 2), dtype=np.float32)
    voices[: min(len(dialogue), keep)] = dialogue[: min(len(dialogue), keep)]
    denzel_at = [("count", 9.083), ("twenty", 14.625), ("same", 22.333), ("bow", 29.417)]
    for name, start in denzel_at:
        clip = speech_gain(decode(EP2_DENZEL[name], work / f"{name}.f32"), -17.0)
        voices = overlay(voices, clip, start, 1.0)
    voices[keep:] = 0
    voices = overlay(voices, product, product_start, 1.32)
    voices = overlay(voices, market, market_start, 1.32)
    voices = overlay(voices, studio, studio_start, 1.32)

    write_wav(work / "dialogue.wav", voices)
    # Isolated music listen file: keep original playhead, fill source holes from the same instrumental.
    filled = bed.copy()
    body = music_src[int(18.0 * SR) : int(31.5 * SR)]
    hop = int(0.05 * SR)
    index = 0
    while index < len(filled):
        if db(filled[index : min(len(filled), index + hop)]) > -60:
            index += hop
            continue
        start = index
        while index < len(filled) and db(filled[index : min(len(filled), index + hop)]) <= -60:
            index += hop
        end = min(len(filled), index)
        need = end - start
        take = body[:need] if len(body) >= need else np.tile(body, (int(np.ceil(need / max(1, len(body)))), 1))[:need]
        surround = []
        if start > hop:
            surround.append(db(bed[start - hop : start]))
        if end + hop < len(bed):
            surround.append(db(bed[end : end + hop]))
        target_db = float(np.mean(surround)) if surround else -22.0
        current_db = db(take)
        take = take * (10 ** ((target_db - current_db) / 20.0))
        filled[start:end] = take
        fade = min(int(0.12 * SR), max(0, need // 3), start, len(filled) - end)
        if fade > 8:
            ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
            filled[start : start + fade] = bed[start : start + fade] * (1.0 - ramp) + filled[start : start + fade] * ramp
            filled[end - fade : end] = filled[end - fade : end] * (1.0 - ramp) + bed[end - fade : end] * ramp
    write_wav(work / "music.wav", filled)
    write_wav(work / "mix.wav", mix)
    write_mp3(work / "mix.wav", work / "onder-de-lampen-mix.mp3")
    write_mp3(work / "music.wav", work / "onder-de-lampen-music.mp3")
    write_mp3(work / "dialogue.wav", work / "onder-de-lampen-dialogue.mp3")

    full = work / "onder-de-lampen.mp4"
    mux(EP2_PICTURE, work / "mix.wav", full, duration)
    variants = export_variants(full, "onder-de-lampen", work)
    report = {
        "episode": 2,
        "duration": round(probe(full), 3),
        "picture": str(EP2_PICTURE),
        "storyEnd": EP2_STORY_END,
        "productStart": product_start,
        "marketStart": market_start,
        "studioStart": studio_start,
        "beat": round(beat, 3),
        "musicSource": str(EP2_MUSIC),
        "contaminatedStoryBedRemoved": True,
        "commercials": [EP2_PRODUCT, MARKETPLACE, STUDIO_LINE],
        "mixMp3": str(work / "onder-de-lampen-mix.mp3"),
        "musicMp3": str(work / "onder-de-lampen-music.mp3"),
        "dialogueMp3": str(work / "onder-de-lampen-dialogue.mp3"),
        **variants,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def main() -> None:
    needed = [
        EP1_PICTURE, EP2_PICTURE, EP2_LIVE, EP2_MUSIC, EP2_DIALOGUE, REGGAE, GARDEN,
        CHEFF_SURPRISE, CHEFF_PRODUCE, CHEFF_PUNCH, SERGIO,
        AUDIO_SRC / "ep3-marketplace.mp3", AUDIO_SRC / "studio.mp3", AUDIO_SRC / "ep2-product.mp3",
        *EP1_RASTA.values(), *EP2_DENZEL.values(), *EP3_LOCK,
    ]
    missing = [str(path) for path in needed if not path.exists()]
    if missing:
        raise SystemExit("MISSING " + ", ".join(missing))
    before = {str(path): sha256(path) for path in EP3_LOCK}
    OUT.mkdir(parents=True, exist_ok=True)
    reports = {
        "ep1": remount_ep1(),
        "ep2": remount_ep2(),
        "ep3": {"locked": True, "changed": False, "hashes": before},
    }
    after = {str(path): sha256(path) for path in EP3_LOCK}
    if after != before:
        raise SystemExit("EPISODE_3_CHANGED")
    reports["ep3"]["hashesAfter"] = after
    (OUT / "remount-report.json").write_text(json.dumps(reports, indent=2))
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
