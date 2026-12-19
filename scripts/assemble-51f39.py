#!/usr/bin/env python3
"""Assemble Onder de lampen v7.2. Replaces only Sergio's commercial presentation. Keeps v7.1."""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
P37 = PROD / "prod-51f37"
P39 = PROD / "prod-51f39"
OUT = P39 / "deliver"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
CLEAN_V71 = CLIP / "onder-de-lampen-clean-v71.mp4"
AUDIO_V71 = SPEECH / "complete-v71.wav"
AUDIO_SECONDS = 46.186
CLOSE_START = 38.458
CLOSE_END = 44.833
CLOSE_SECONDS = 6.375
LIPSYNC_IN = 2.302
HEAD_FRAMES = 923
CLOSE_FRAMES = 153
TAIL_START_FRAME = 1076


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def write_progress(step: str, extra: dict | None = None) -> None:
    P39.mkdir(parents=True, exist_ok=True)
    payload = {"phase": "5.1F.39", "step": step, **(extra or {})}
    (P39 / "progress-51f39.json").write_text(json.dumps(payload, indent=2) + "\n")


def lipsync_clip() -> Path:
    locked = P39 / "lipsync-close/clip.mp4"
    if not locked.exists():
        raise SystemExit("LIPSYNC_MISSING")
    return locked


def rebuild_picture() -> Path:
    parts = OUT / "parts"
    parts.mkdir(parents=True, exist_ok=True)
    head = parts / "head.mp4"
    close = parts / "close.mp4"
    tail = parts / "tail.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(CLEAN_V71), "-vf", f"select='lt(n\\,{HEAD_FRAMES})',setpts=N/24/TB", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", str(head)])
    src = lipsync_clip()
    src_dur = probe_duration(src)
    available = max(0.04, src_dur - LIPSYNC_IN)
    hold = max(0.0, CLOSE_SECONDS - available)
    vf = "fps=24,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p"
    if hold > 0.01:
        vf += f",tpad=stop_mode=clone:stop_duration={hold:.3f}"
    run([
        "ffmpeg", "-y", "-v", "error", "-ss", f"{LIPSYNC_IN:.3f}", "-i", str(src), "-t", f"{CLOSE_SECONDS:.3f}", "-an",
        "-vf", vf,
        "-frames:v", str(CLOSE_FRAMES),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", str(close),
    ])
    run(["ffmpeg", "-y", "-v", "error", "-i", str(CLEAN_V71), "-vf", f"select='gte(n\\,{TAIL_START_FRAME})',setpts=N/24/TB", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", "-pix_fmt", "yuv420p", str(tail)])
    concat = parts / "concat.txt"
    concat.write_text(f"file '{head}'\nfile '{close}'\nfile '{tail}'\n")
    picture = parts / "picture.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat), "-c", "copy", str(picture)])
    return picture


def mux(picture: Path, dest: Path) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(AUDIO_V71), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-frames:v", "1109", "-t", f"{AUDIO_SECONDS:.3f}", "-movflags", "+faststart", str(dest)])


def burn_overlays(clean: Path, overlays: dict[str, Path], dest: Path, subtitle_rows: list[tuple[Path, float, float]] | None) -> None:
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(clean)]
    for key in ("maker", "market", "studio", "endcard"):
        cmd += ["-loop", "1", "-framerate", "24", "-t", "46.20", "-i", str(overlays[key])]
    filters = [
        "[1:v]format=rgba,fps=24[maker]",
        "[2:v]format=rgba,fps=24[market]",
        "[3:v]format=rgba,fps=24[studio]",
        "[4:v]format=rgba,fps=24[end]",
        "[0:v][maker]overlay=0:0:eof_action=pass:enable='between(t,34.176,38.356)'[v1]",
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


def burn_subs_only(clean: Path, subtitle_rows: list[tuple[Path, float, float]], dest: Path) -> None:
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


def load_layers() -> tuple[dict[str, Path], list[tuple[Path, float, float]]]:
    layer_dir = P37 / "deliver/layers"
    overlays = {name: layer_dir / f"{name}.png" for name in ("maker", "market", "studio", "endcard")}
    for path in overlays.values():
        if not path.exists():
            raise SystemExit(f"LAYER_MISSING {path}")
    lines = [
        ("hello", 5.600, 8.804),
        ("count", 9.084, 10.756),
        ("lamps", 11.036, 14.333),
        ("twenty", 14.613, 17.167),
        ("self", 18.051, 21.999),
        ("same", 22.279, 25.065),
        ("cheff", 25.345, 27.481),
        ("come", 27.761, 29.433),
        ("bow", 29.713, 31.896),
        ("no", 32.176, 34.176),
        ("close", 36.156, 44.716),
    ]
    rows = []
    for name, start, end in lines:
        path = layer_dir / f"sub-{name}.png"
        if not path.exists():
            raise SystemExit(f"SUB_MISSING {path}")
        rows.append((path, start, end))
    return overlays, rows


def excerpt(src: Path, dest: Path, start: float, length: float) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{start:.3f}", "-i", str(src), "-t", f"{length:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(dest)])


def side_by_side(left: Path, right: Path, dest: Path) -> None:
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(left), "-i", str(right),
        "-filter_complex", "[0:v]scale=540:960[l];[1:v]scale=540:960[r];[l][r]hstack=inputs=2[v]",
        "-map", "[v]", "-map", "1:a:0", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(dest),
    ])


def contact_sheet(src: Path, dest: Path, start: float) -> None:
    times = [0.04, 0.64, 1.31, 2.14, 3.64, 4.64, 5.31, 6.04]
    frames = []
    tmp = OUT / "sheet-frames"
    tmp.mkdir(parents=True, exist_ok=True)
    for i, offset in enumerate(times):
        frame = tmp / f"{i:02d}.jpg"
        run(["ffmpeg", "-y", "-v", "error", "-ss", f"{start + offset:.3f}", "-i", str(src), "-frames:v", "1", "-vf", "scale=270:480", str(frame)])
        frames.append(frame)
    run(["ffmpeg", "-y", "-v", "error", *sum([["-i", str(frame)] for frame in frames], []), "-filter_complex", "hstack=inputs=8", str(dest)])


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    write_progress("picture")
    picture = rebuild_picture()
    clean = OUT / "onder-de-lampen-clean-v72.mp4"
    mux(picture, clean)
    overlays, subtitle_rows = load_layers()
    branded = OUT / "onder-de-lampen-branded-v72.mp4"
    subtitled = OUT / "onder-de-lampen-subtitled-v72.mp4"
    subonly = OUT / "onder-de-lampen-subonly-v72.mp4"
    preview = OUT / "onder-de-lampen-preview-v72.mp4"
    write_progress("overlays")
    burn_overlays(clean, overlays, branded, None)
    burn_overlays(clean, overlays, subtitled, subtitle_rows)
    burn_subs_only(clean, subtitle_rows, subonly)
    shutil.copy2(subtitled, preview)
    old_frag = OUT / "onder-de-lampen-sergio-close-v71.mp4"
    new_frag = OUT / "onder-de-lampen-sergio-close-v72.mp4"
    compare = OUT / "onder-de-lampen-compare-v71-v72-close.mp4"
    sheet = OUT / "onder-de-lampen-sergio-face-v72.jpg"
    excerpt(CLIP / "onder-de-lampen-preview-v71.mp4", old_frag, CLOSE_START, CLOSE_SECONDS)
    excerpt(preview, new_frag, CLOSE_START, CLOSE_SECONDS)
    side_by_side(old_frag, new_frag, compare)
    contact_sheet(CLEAN_V71, OUT / "onder-de-lampen-sergio-face-v71.jpg", CLOSE_START)
    contact_sheet(clean, sheet, CLOSE_START)
    names = [
        "onder-de-lampen-clean-v72.mp4",
        "onder-de-lampen-branded-v72.mp4",
        "onder-de-lampen-subtitled-v72.mp4",
        "onder-de-lampen-subonly-v72.mp4",
        "onder-de-lampen-preview-v72.mp4",
        "onder-de-lampen-sergio-close-v71.mp4",
        "onder-de-lampen-sergio-close-v72.mp4",
        "onder-de-lampen-compare-v71-v72-close.mp4",
        "onder-de-lampen-sergio-face-v71.jpg",
        "onder-de-lampen-sergio-face-v72.jpg",
    ]
    for name in names:
        shutil.copy2(OUT / name, CLIP / name)
    shutil.copy2(AUDIO_V71, CLIP / "onder-de-lampen-audio-v72.wav")
    shutil.copy2(CLIP / "onder-de-lampen-nl-v71.srt", CLIP / "onder-de-lampen-nl-v72.srt")
    shutil.copy2(CLIP / "onder-de-lampen-cover-v71.jpg", CLIP / "onder-de-lampen-cover-v72.jpg")
    timeline = {
        "duration": AUDIO_SECONDS,
        "base": "v7.1",
        "audio": str(AUDIO_V71),
        "picture": "v7.1 picture except Sergio commercial presentation 38.458-44.833",
        "closeSource": str(lipsync_clip()),
        "closeIn": LIPSYNC_IN,
        "preserved": ["v7.1", "v7", "audio-master-v7.1"],
    }
    (OUT / "timeline-v72.json").write_text(json.dumps(timeline, indent=2) + "\n")
    shutil.copy2(OUT / "timeline-v72.json", CLIP / "onder-de-lampen-timeline-v72.json")
    report = {
        "preview": str(CLIP / "onder-de-lampen-preview-v72.mp4"),
        "durations": {name: probe_duration(CLIP / name) for name in names if name.endswith(".mp4")},
        "v71Preserved": (CLIP / "onder-de-lampen-preview-v71.mp4").exists(),
    }
    (OUT / "assemble-report.json").write_text(json.dumps(report, indent=2) + "\n")
    write_progress("assembled", report)
    print(json.dumps(report))


if __name__ == "__main__":
    main()
