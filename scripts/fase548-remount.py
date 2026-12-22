#!/usr/bin/env python3
"""Fase 5.48: continuous music beds and uniform HomeCheff commercials.

Rebuilds audio from original stems. Does not generate picture, lipsync or voices.
"""

from __future__ import annotations

import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
OUT = ROOT / ".local-media/fase548"
AUDIO_SRC = ROOT / ".local-media/fase547/audio"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
OVERLAY_1620 = ROOT / "public/studio/official-series-outro/overlay-1080x1620.png"
OVERLAY_1920 = ROOT / "public/studio/official-series-outro/overlay-1080x1920.png"
CREDIT = ROOT / "public/studio/official-series-outro/credit-outline.png"
REGGAE = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f13/reggae-instrumental.mp3")
MUSIC_B = ROOT / ".local-media/fase512/music-b.mp3"
EP2_MUSIC = ROOT / ".local-media/fase546/sources/onder-de-lampen-music-v73.wav"
PREFIX = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f17/parts/prefix.mp4")
EP1_ORIGINAL = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f40/episode1/alles-uit-eigen-tuin-original.mp4"
EP1_PICTURE = Path("/tmp/fase515c/ep1/pictured.mp4")
EP1_PARTS = Path("/tmp/fase515c/ep1")
EP2_STORY = ROOT / ".local-media/fase546/ep2/story.mp4"
EP2_LIVE = ROOT / ".local-media/fase546/ep2/onder-de-lampen-commercial.mp4"
EP2_PRODUCT_RAW = ROOT / ".local-media/fase546/ep2/product-raw.mp4"
EP2_POSE = Path("/tmp/fase515c/ep2/pose-ext.mp4")
EP2_CLEAN = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f40/deliver/onder-de-lampen-clean-v73.mp4"
EP3_LIVE = ROOT / ".local-media/fase546/review/ep3-live.mp4"
EP3_547_PICTURE = ROOT / ".local-media/fase547/ep3/picture.mp4"
SR = 48000
MARKETPLACE = "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff!"
STUDIO_LINE = "En deze video? Die maak je zelf met HomeCheff Studio."
EP2_PRODUCT = "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!"

EP1_SEGMENTS = [
    ("opening", True, None, None),
    ("entrance", False, PREFIX, (5.749, 6.916)),
    ("surprise", False, PREFIX, (6.916, 9.208)),
    ("grown", True, None, None),
    ("beat", False, PREFIX, (11.458, 12.624)),
    ("middle", False, PREFIX, (12.624, 18.166)),
    ("tomatoes", True, None, None),
    ("basket", False, PREFIX, (18.999, 20.416)),
    ("broer", True, None, None),
    ("tail", False, PREFIX, (22.083, 25.875)),
    ("held", False, EP1_ORIGINAL, (25.875, 35.733)),
]
EP1_RASTA = {
    "opening": ROOT / ".local-media/fase515/listen-e/ep1-opening.mp3",
    "grown": ROOT / ".local-media/fase515/listen-e/ep1-grown.mp3",
    "tomatoes": ROOT / ".local-media/fase515/listen-e/ep1-tomatoes.mp3",
    "broer": ROOT / ".local-media/fase515/listen-e/ep1-broer.mp3",
}


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip())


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


def estimate_gain(mix: np.ndarray, music: np.ndarray) -> np.ndarray:
    n = min(len(mix), len(music))
    gains = np.ones(2, dtype=np.float32)
    if n < 32:
        return gains
    for channel in range(2):
        denom = float(np.dot(music[:n, channel], music[:n, channel])) + 1e-12
        gains[channel] = float(np.dot(mix[:n, channel], music[:n, channel]) / denom)
    return np.clip(gains, 0.05, 1.8)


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


def extend_on_beat(audio: np.ndarray, target_samples: int, body_start: float, body_end: float, beat: float) -> np.ndarray:
    beat_samples = max(1, int(round(beat * SR)))
    body_a = int(body_start * SR)
    body_b = min(len(audio), max(body_a + 1, int(body_end * SR)))
    # Drop the silent tail. Keeping it would mute the bed until the source ends.
    healthy = audio[:body_b] if body_b > 0 else audio
    body = audio[max(0, body_a) : max(body_a + 1, body_b)]
    if len(body) < beat_samples * 4:
        fallback = healthy[int(min(8.0, max(0.0, len(healthy) / SR - 8.0)) * SR) :]
        if len(fallback) >= beat_samples * 2:
            body = fallback
        else:
            body = healthy if len(healthy) else audio
    usable = max(beat_samples, (len(body) // beat_samples) * beat_samples)
    body = body[: min(len(body), usable)]
    if len(body) < 32:
        body = healthy if len(healthy) >= 32 else np.zeros((beat_samples, 2), dtype=np.float32)
    if len(healthy) >= target_samples:
        return healthy[:target_samples]
    fade = min(int(0.08 * SR), beat_samples)
    out = healthy.copy()
    if len(out) == 0:
        out = body.copy()
    guard = 0
    while len(out) < target_samples and guard < 64:
        guard += 1
        start = len(out)
        take = min(len(body), max(fade + 1, target_samples - start + fade))
        chunk = body[:take].copy()
        if fade > 8 and start > fade and len(chunk) > fade:
            ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
            out[-fade:] = out[-fade:] * (1 - ramp) + chunk[:fade] * ramp
            out = np.concatenate([out, chunk[fade:]], axis=0)
        else:
            out = np.concatenate([out, chunk], axis=0)
    if len(out) < target_samples:
        pad = np.zeros((target_samples - len(out), 2), dtype=np.float32)
        out = np.concatenate([out, pad], axis=0)
    return out[:target_samples]


def healthy_end(audio: np.ndarray, floor_db: float = -42.0) -> float:
    hop = int(0.05 * SR)
    last = 0.0
    for index in range(0, len(audio) - hop, hop):
        if db(audio[index : index + hop]) > floor_db:
            last = (index + hop) / SR
    return last


def duck(music: np.ndarray, speech: np.ndarray, amount: float = 0.42) -> np.ndarray:
    env = np.abs(speech).mean(axis=1)
    win = int(0.04 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    smooth = np.convolve(env, kernel, mode="same")
    thresh = 0.02
    gain = np.ones_like(smooth)
    gain[smooth > thresh] = amount
    # soften edges
    gain = np.convolve(gain, kernel, mode="same")
    return music * gain[:, None]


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


def draw(text: str, font: str, size: int, y: str, start: float, end: float) -> str:
    safe = text.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    return (
        f"drawtext=fontfile='{font}':text='{safe}':x=(w-text_w)/2:y={y}:fontsize={size}:"
        f"fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:"
        f"enable='between(t,{start:.3f},{end:.3f})'"
    )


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


def mux(picture: Path, wav: Path, dest: Path, duration: float) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-i", str(wav),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-t", f"{duration:.3f}", str(dest),
    ])


def remount_ep1() -> dict:
    work = OUT / "ep1"
    work.mkdir(parents=True, exist_ok=True)
    reggae = decode(REGGAE, work / "reggae.f32")
    prefix = decode(PREFIX, work / "prefix.f32")
    original = decode(EP1_ORIGINAL, work / "original.f32")
    offset = 0.824
    # Gain from a non-speech prefix window.
    mix_win = prefix[int(6.0 * SR) : int(6.8 * SR)]
    mus_win = reggae[int((6.0 + offset) * SR) : int((6.8 + offset) * SR)]
    gains = estimate_gain(mix_win, mus_win)

    cursor = 0.0
    dialogue_parts: list[np.ndarray] = []
    picture_cursor = 0.0
    rasta_windows = []
    for name, rasta, source, span in EP1_SEGMENTS:
        video = EP1_PARTS / f"{name}.mp4"
        seconds = probe(video)
        samples = int(round(seconds * SR))
        if rasta:
            speech = decode(EP1_RASTA[name], work / f"{name}.f32")
            dialogue_parts.append(fit(speech, samples))
            rasta_windows.append({"name": name, "start": round(picture_cursor, 3), "end": round(picture_cursor + seconds, 3)})
        else:
            assert source is not None and span is not None
            src = prefix if source == PREFIX else original
            a = int(span[0] * SR)
            b = int(span[1] * SR)
            chunk = src[a:b]
            music = reggae[int((span[0] + offset) * SR) : int((span[1] + offset) * SR)]
            n = min(len(chunk), len(music))
            residual = chunk[:n] - music[:n] * gains
            dialogue_parts.append(fit(residual, samples))
        picture_cursor += seconds
        cursor += seconds

    dialogue = np.concatenate(dialogue_parts, axis=0)
    market = decode(AUDIO_SRC / "ep3-marketplace.mp3", work / "market.f32")
    studio = decode(AUDIO_SRC / "studio.mp3", work / "studio.f32")
    pose_start = picture_cursor - probe(EP1_PARTS / "held.mp4")
    market_start = pose_start + 0.42
    market_end = market_start + len(market) / SR
    studio_start = market_end + 0.24
    studio_end = studio_start + len(studio) / SR
    duration = max(cursor, studio_end + 0.28)
    target = int(round(duration * SR))
    dialogue = fit(dialogue, target)

    healthy = min(29.6, healthy_end(reggae) - 0.4)
    beat = beat_period(reggae, 6.0, 26.0)
    bed_src = extend_on_beat(reggae, target + int(offset * SR) + SR, 8.0, healthy, beat)
    start = int(offset * SR)
    bed = fit(bed_src[start : start + target], target) * gains
    speech = dialogue + overlay(np.zeros_like(dialogue), market, market_start, 1.28) + overlay(np.zeros_like(dialogue), studio, studio_start, 1.28)
    mix = limiter(duck(bed, speech, 0.48) + speech)
    write_wav(work / "dialogue.wav", dialogue)
    write_wav(work / "music.wav", bed)
    write_wav(work / "mix.wav", mix)

    pictured = work / "picture.mp4"
    hold_extra = max(0.0, duration - probe(EP1_PICTURE))
    vf = [
        draw("Zelf gekookt, gemaakt of gekweekt?", FONT_BOLD, 36, "h*0.62", market_start, market_end),
        draw("Ontdek en verkoop op HomeCheff!", FONT, 30, "h*0.68", market_start, market_end),
    ]
    if hold_extra > 0.02:
        run([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP1_PICTURE),
            "-vf", f"tpad=stop_mode=clone:stop_duration={hold_extra:.3f}," + ",".join(vf),
            "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(pictured),
        ])
    else:
        run([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP1_PICTURE),
            "-vf", ",".join(vf),
            "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(pictured),
        ])
    branded = work / "branded.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pictured), "-i", str(CREDIT), "-i", str(OVERLAY_1620),
        "-filter_complex",
        f"[1:v]scale=420:-1[credit];[0:v][credit]overlay=64:120:enable='lt(t,{pose_start:.3f})'[base];"
        f"[2:v]format=rgba[end];[base][end]overlay=0:0:enable='gte(t,{studio_start:.2f})'[v]",
        "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(branded),
    ])
    full = work / "alles-uit-eigen-tuin.mp4"
    mux(branded, work / "mix.wav", full, duration)
    variants = export_variants(full, "alles-uit-eigen-tuin", work)
    report = {
        "episode": 1,
        "previousDuration": 38.434,
        "duration": round(probe(full), 3),
        "poseStart": round(pose_start, 3),
        "marketStart": round(market_start, 3),
        "studioStart": round(studio_start, 3),
        "rastaWindows": rasta_windows,
        "musicOffset": offset,
        "beat": round(beat, 3),
        "commercials": [MARKETPLACE, STUDIO_LINE],
        **variants,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def music_only_slice(audio: np.ndarray, start: float, end: float) -> np.ndarray | None:
    hop = int(0.2 * SR)
    best = None
    best_score = -1.0
    t = start
    while t + 1.6 < end:
        chunk = audio[int(t * SR) : int((t + 1.6) * SR)]
        high = chunk - np.convolve(chunk.mean(axis=1), np.ones(32) / 32, mode="same")[:, None]
        speech = rms(high)
        bass = rms(np.convolve(chunk.mean(axis=1), np.ones(64) / 64, mode="same")[:, None])
        score = bass / (speech + 1e-4)
        if score > best_score and db(chunk) > -32:
            best_score = score
            best = chunk
        t += 0.2
    return best


def remount_ep2() -> dict:
    work = OUT / "ep2"
    work.mkdir(parents=True, exist_ok=True)
    story_end = 36.20
    product_seconds = probe(EP2_PRODUCT_RAW)
    story = decode(EP2_LIVE, work / "story.f32", t=story_end)
    # Keep approved story mix, but do not keep the silent tail.
    last_audible = 0.0
    hop = int(0.02 * SR)
    for index in range(0, len(story) - hop, hop):
        if db(story[index : index + hop]) > -50:
            last_audible = (index + hop) / SR
    story_keep = min(story_end, max(35.6, last_audible))
    story = story[: int(story_keep * SR)]

    product = decode(AUDIO_SRC / "ep2-product.mp3", work / "prod.f32")
    market = decode(AUDIO_SRC / "ep3-marketplace.mp3", work / "market.f32")
    studio = decode(AUDIO_SRC / "studio.mp3", work / "studio.f32")
    product_start = story_end + 0.16
    market_start = product_start + max(product_seconds, len(product) / SR + 0.28)
    studio_start = market_start + len(market) / SR + 0.24
    duration = studio_start + len(studio) / SR + 0.32
    target = int(round(duration * SR))

    story_full = decode(EP2_LIVE, work / "storyfull.f32", t=story_end)
    bed_src = story_full[int(28.0 * SR) : int(33.2 * SR)]
    if rms(bed_src) < 0.01:
        bed_src = decode(EP2_MUSIC, work / "ep2music.f32")[int(8 * SR) : int(24 * SR)]
    beat = beat_period(story_full, 4.0, 28.0)
    music = np.zeros((target, 2), dtype=np.float32)
    # Continue the story bed under the silent tail and commercials.
    fill = extend_on_beat(bed_src, target, 0.0, len(bed_src) / SR, beat)
    music[:, :] = fit(fill, target)
    # Match story music level around 30s.
    story_level = rms(decode(EP2_LIVE, work / "lvl.f32", ss=30.0, t=1.2))
    music_level = rms(music[int(30.0 * SR) : int(31.2 * SR)]) or 1e-6
    music *= float(np.clip(story_level / music_level * 0.55, 0.12, 0.9))

    mix = np.zeros((target, 2), dtype=np.float32)
    mix[: len(story)] = story
    # Crossfade story into continued bed, then keep one bed through commercials.
    join = len(story)
    fade = int(0.12 * SR)
    if join > fade:
        ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
        mix[join - fade : join] = mix[join - fade : join] * (1 - ramp) + music[join - fade : join] * ramp
    mix[join:] = music[join:]
    speech = np.zeros_like(mix)
    speech = overlay(speech, product, product_start, 1.32)
    speech = overlay(speech, market, market_start, 1.32)
    speech = overlay(speech, studio, studio_start, 1.32)
    ducked = mix.copy()
    ducked[join:] = duck(mix[join:], speech[join:], 0.46)
    mix = limiter(ducked + speech)
    write_wav(work / "mix.wav", mix)
    write_wav(work / "music.wav", music)

    product_pic = work / "product.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP2_PRODUCT_RAW),
        "-vf", ",".join([
            draw("Handgemaakt door Wioleta", FONT, 24, "h*0.035", 0, product_seconds),
            draw("@wioletasiwo · HomeCheff", FONT, 20, "h*0.062", 0, product_seconds),
            draw("Ook zo’n handgemaakt boompje?", FONT_BOLD, 28, "h*0.905", 0.12, product_seconds),
            draw("Bestel ’m gewoon op HomeCheff!", FONT_BOLD, 28, "h*0.938", 0.12, product_seconds),
            draw("homecheff.eu", FONT, 22, "h*0.968", 0.12, product_seconds),
        ]),
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(product_pic),
    ])
    pose_seconds = duration - story_end - product_seconds
    pose = work / "pose.mp4"
    extra = max(0.1, pose_seconds - probe(EP2_POSE))
    market_pose_start = market_start - story_end - product_seconds
    studio_pose_start = studio_start - story_end - product_seconds
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP2_POSE),
        "-vf", ",".join([
            "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=24,format=yuv420p",
            f"tpad=stop_mode=clone:stop_duration={extra:.3f}",
            f"trim=duration={pose_seconds:.3f}",
            draw("Zelf gekookt, gemaakt of gekweekt?", FONT_BOLD, 34, "h*0.78", market_pose_start, studio_pose_start),
            draw("Ontdek en verkoop op HomeCheff!", FONT, 30, "h*0.83", market_pose_start, studio_pose_start),
        ]),
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(pose),
    ])
    picture = work / "picture.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(EP2_STORY), "-i", str(product_pic), "-i", str(pose), "-i", str(OVERLAY_1920),
        "-filter_complex",
        f"[0:v][1:v][2:v]concat=n=3:v=1:a=0[base];[3:v]format=rgba[end];"
        f"[base][end]overlay=0:0:enable='gte(t,{studio_start:.2f})'[v]",
        "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(picture),
    ])
    full = work / "onder-de-lampen.mp4"
    mux(picture, work / "mix.wav", full, duration)
    variants = export_variants(full, "onder-de-lampen", work)
    report = {
        "episode": 2,
        "previousDuration": 45.708,
        "duration": round(probe(full), 3),
        "storyEnd": story_end,
        "productStart": round(product_start, 3),
        "marketStart": round(market_start, 3),
        "studioStart": round(studio_start, 3),
        "commercials": [EP2_PRODUCT, MARKETPLACE, STUDIO_LINE],
        **variants,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def remount_ep3() -> dict:
    work = OUT / "ep3"
    work.mkdir(parents=True, exist_ok=True)
    live = decode(EP3_LIVE, work / "live.f32")
    music_b = decode(MUSIC_B, work / "musicb.f32")
    market_start = 31.75
    # Keep the approved story mix through the delivery line, then continue music B.
    keep = int(market_start * SR)
    gain = estimate_gain(live[int(30.4 * SR) : int(31.5 * SR)], music_b[int(30.4 * SR) : int(31.5 * SR)])
    market = decode(AUDIO_SRC / "ep3-marketplace.mp3", work / "market.f32")
    studio = decode(AUDIO_SRC / "studio.mp3", work / "studio.f32")
    studio_start = market_start + len(market) / SR + 0.26
    duration = studio_start + len(studio) / SR + 0.32
    target = int(round(duration * SR))
    # Cut before the source fade-out, then loop a strong body on the beat.
    healthy = min(38.50, healthy_end(music_b, -28.0) - 0.15)
    beat = beat_period(music_b, 8.0, 36.0)
    bed = extend_on_beat(music_b, target, 26.8, healthy, beat) * gain
    mix = np.zeros((target, 2), dtype=np.float32)
    mix[:keep] = fit(live, keep)
    fade = int(0.10 * SR)
    ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
    mix[keep - fade : keep] = mix[keep - fade : keep] * (1 - ramp) + bed[keep - fade : keep] * ramp
    mix[keep:] = bed[keep:]
    speech = np.zeros_like(mix)
    speech = overlay(speech, market, market_start + 0.08, 1.32)
    speech = overlay(speech, studio, studio_start, 1.32)
    ducked = mix.copy()
    ducked[keep:] = duck(mix[keep:], speech[keep:], 0.50)
    mix = limiter(ducked + speech)
    write_wav(work / "mix.wav", mix)
    write_wav(work / "music.wav", bed)

    market_picture_end = 33.90
    hold = max(0.4, studio_start - market_picture_end)
    studio_hold = max(0.4, duration - studio_start)
    head = work / "head.mp4"
    held = work / "held.mp4"
    studio_pic = work / "studio-hold.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP3_LIVE), "-t", f"{market_picture_end:.3f}", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(head)])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{market_picture_end:.3f}", "-i", str(EP3_LIVE), "-frames:v", "1", str(work / "clean-pose.jpg"),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-loop", "1", "-i", str(work / "clean-pose.jpg"),
        "-vf", ",".join([
            "scale=1080:1920,fps=24,format=yuv420p",
            draw("Zelf gekookt, gemaakt of gekweekt?", FONT_BOLD, 34, "h*0.78", 0, hold),
            draw("Ontdek en verkoop op HomeCheff!", FONT, 30, "h*0.83", 0, hold),
            draw("homecheff.eu", FONT, 24, "h*0.88", 0, hold),
        ]),
        "-t", f"{hold:.3f}", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(held),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-loop", "1", "-i", str(work / "clean-pose.jpg"),
        "-i", str(OVERLAY_1920),
        "-filter_complex",
        "[0:v]scale=1080:1920,fps=24,format=yuv420p[base];[1:v]format=rgba[end];[base][end]overlay=0:0[v]",
        "-map", "[v]", "-t", f"{studio_hold:.3f}", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(studio_pic),
    ])
    picture = work / "picture.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(head), "-i", str(held), "-i", str(studio_pic),
        "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]",
        "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(picture),
    ])
    branded = picture
    full = work / "o-dennenboom.mp4"
    mux(branded, work / "mix.wav", full, duration)
    variants = export_variants(full, "o-dennenboom", work)
    report = {
        "episode": 3,
        "previousDuration": 44.583,
        "duration": round(probe(full), 3),
        "marketStart": market_start,
        "studioStart": round(studio_start, 3),
        "musicGain": [round(float(gain[0]), 3), round(float(gain[1]), 3)],
        "beat": round(beat, 3),
        "commercials": [
            "Oliebollen Vlaardingen en bezorgmogelijkheden",
            MARKETPLACE,
            STUDIO_LINE,
        ],
        **variants,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def main() -> None:
    needed = [
        EP1_PICTURE, PREFIX, EP1_ORIGINAL, REGGAE, MUSIC_B, EP2_MUSIC, EP2_LIVE, EP2_STORY,
        EP2_PRODUCT_RAW, EP2_POSE, EP3_LIVE, OVERLAY_1620, OVERLAY_1920, CREDIT,
        AUDIO_SRC / "ep3-marketplace.mp3", AUDIO_SRC / "studio.mp3", AUDIO_SRC / "ep2-product.mp3",
        *EP1_RASTA.values(),
        *[EP1_PARTS / f"{name}.mp4" for name, *_ in EP1_SEGMENTS],
    ]
    missing = [str(path) for path in needed if not path.exists()]
    if missing:
        raise SystemExit("MISSING " + ", ".join(missing))
    OUT.mkdir(parents=True, exist_ok=True)
    reports = {"ep1": remount_ep1(), "ep2": remount_ep2(), "ep3": remount_ep3()}
    (OUT / "remount-report.json").write_text(json.dumps(reports, indent=2))
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
