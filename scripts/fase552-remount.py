#!/usr/bin/env python3
"""Fase 5.52: replace the follow line on the existing end cards.

Picture comes from the clean 5.50 / 5.51 sources without the old CTA.
Audio is copied from the approved 5.51 exports. Duration and frame count stay.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
OUT = ROOT / ".local-media/fase552"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
CTA_1620 = ROOT / "public/studio/official-series-outro/follow-cta-1080x1620.png"
CTA_1920 = ROOT / "public/studio/official-series-outro/follow-cta-1080x1920.png"
EP1_CLEAN = ROOT / ".local-media/fase550/ep1/alles-uit-eigen-tuin.mp4"
EP2_CLEAN = ROOT / ".local-media/fase550/ep2/onder-de-lampen.mp4"
EP3_CLEAN = ROOT / ".local-media/fase551/ep3/picture.mp4"
EP1_AUDIO = ROOT / ".local-media/fase551/ep1/alles-uit-eigen-tuin.mp4"
EP2_AUDIO = ROOT / ".local-media/fase551/ep2/onder-de-lampen.mp4"
EP3_AUDIO = ROOT / ".local-media/fase551/ep3/o-dennenboom.mp4"
LOCKED = {
    "ep1": "38641a7fdd23e1c25f0f23053536cb87",
    "ep2": "7969edbb36fc0390fa3a44664a442c18",
    "ep3": "a55b55d84fbf0d13a8278e8a96c2b992",
}
FADE = 0.45
CTA_SECONDS = 4.0


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path, entries: str, stream: str | None = None) -> str:
    cmd = [FFPROBE, "-v", "error"]
    if stream:
        cmd += ["-select_streams", stream]
    cmd += ["-show_entries", entries, "-of", "csv=p=0", str(path)]
    return subprocess.check_output(cmd, text=True).strip()


def format_duration(path: Path) -> float:
    return float(probe(path, "format=duration"))


def video_meta(path: Path) -> dict:
    raw = subprocess.check_output(
        [
            FFPROBE, "-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=width,height,r_frame_rate,nb_frames,duration",
            "-of", "json", str(path),
        ],
        text=True,
    )
    stream = json.loads(raw)["streams"][0]
    return {
        "width": int(stream["width"]),
        "height": int(stream["height"]),
        "fps": stream["r_frame_rate"],
        "frames": int(stream.get("nb_frames") or 0),
        "duration": float(stream.get("duration") or 0),
    }


def audio_md5(path: Path) -> str:
    return subprocess.check_output(
        [FFMPEG, "-hide_banner", "-loglevel", "error", "-i", str(path), "-map", "0:a", "-c", "copy", "-f", "md5", "-"],
        text=True,
    ).strip().removeprefix("MD5=")


def audio_packets(path: Path) -> dict:
    raw = subprocess.check_output(
        [
            FFPROBE, "-v", "error", "-select_streams", "a:0", "-show_packets",
            "-show_entries", "packet=pts_time,dts_time", "-of", "json", str(path),
        ],
        text=True,
    )
    packets = json.loads(raw)["packets"]
    return {
        "count": len(packets),
        "firstPts": packets[0].get("pts_time"),
        "lastPts": packets[-1].get("pts_time"),
        "firstDts": packets[0].get("dts_time"),
        "lastDts": packets[-1].get("dts_time"),
    }


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def overlay_cta(picture: Path, overlay: Path, dest: Path, duration: float, frames: int) -> None:
    start = max(0.0, duration - CTA_SECONDS)
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-loop", "1", "-i", str(overlay),
        "-filter_complex",
        (
            f"[1:v]format=rgba,fade=t=in:st={start:.3f}:d={FADE:.3f}:alpha=1[cta];"
            f"[0:v][cta]overlay=0:0:enable='gte(t,{start:.3f})',format=yuv420p[v]"
        ),
        "-map", "[v]", "-an",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-r", "24",
        "-frames:v", str(frames),
        str(dest),
    ])


def mux(picture: Path, audio_source: Path, dest: Path, frames: int | None) -> None:
    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-i", str(audio_source),
        "-map", "0:v", "-map", "1:a",
        "-c:v", "copy", "-c:a", "copy",
        "-movflags", "+faststart",
    ]
    if frames:
        cmd += ["-frames:v", str(frames)]
    cmd.append(str(dest))
    run(cmd)


def finish_exports(work: Path, stem: str, full: Path, duration: float) -> dict:
    master = work / f"{stem}-master.mp4"
    mobile = work / f"{stem}-mobile.mp4"
    last10 = work / f"{stem}-last10.mp4"
    end = work / "end.jpg"
    run(["cp", str(full), str(master)])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(full), "-vf", "scale=720:-2",
        "-map", "0:v", "-map", "0:a",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "copy", "-movflags", "+faststart", str(mobile),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{max(0.0, duration - 10):.3f}", "-i", str(full),
        "-map", "0:v", "-map", "0:a",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-c:a", "copy", "-movflags", "+faststart", str(last10),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{max(0.0, format_duration(full) - 0.35):.3f}", "-i", str(full),
        "-frames:v", "1", str(end),
    ])
    qc = work / "qc"
    qc.mkdir(parents=True, exist_ok=True)
    stamps = [
        ("before", max(0.0, duration - CTA_SECONDS - 0.20)),
        ("fade", max(0.0, duration - CTA_SECONDS + 0.20)),
        ("hold", max(0.0, duration - 2.00)),
        ("end", max(0.0, duration - 0.35)),
    ]
    for name, stamp in stamps:
        run([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{stamp:.3f}", "-i", str(full), "-frames:v", "1", str(qc / f"{name}.jpg"),
        ])
        run([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{stamp:.3f}", "-i", str(mobile), "-frames:v", "1", str(qc / f"{name}-mobile.jpg"),
        ])
    return {
        "full": str(full),
        "master": str(master),
        "mobile": str(mobile),
        "last10": str(last10),
        "end": str(end),
        "qc": str(qc),
    }


def remount_episode(key: str, stem: str, clean: Path, audio: Path, overlay: Path, frames: int, duration: float) -> dict:
    work = OUT / key
    work.mkdir(parents=True, exist_ok=True)
    pictured = work / "picture-cta.mp4"
    full = work / f"{stem}.mp4"
    before_audio = audio_md5(audio)
    before_packets = audio_packets(audio)
    before_meta = video_meta(audio)
    if before_audio != LOCKED[key]:
        raise SystemExit(f"LOCKED_AUDIO_MISMATCH_{key} {before_audio}")
    overlay_frames = 1007 if key == "ep3" else frames
    overlay_cta(clean, overlay, pictured, duration, overlay_frames)
    mux(pictured, audio, full, 1006 if key == "ep3" else None)
    after_audio = audio_md5(full)
    after_packets = audio_packets(full)
    after_meta = video_meta(full)
    after_duration = format_duration(full)
    exports = finish_exports(work, stem, full, after_duration)
    mobile_audio = audio_md5(Path(exports["mobile"]))
    expected_duration = 41.930 if key == "ep3" else format_duration(audio)
    locks = {
        "audioIdentical": after_audio == before_audio == LOCKED[key] and mobile_audio == LOCKED[key],
        "audioTimestampsIdentical": after_packets == before_packets,
        "durationIdentical": abs(after_duration - expected_duration) <= 0.001,
        "framesIdentical": after_meta["frames"] == frames,
        "fpsIdentical": after_meta["fps"] == "24/1",
    }
    if not all(locks.values()):
        raise SystemExit(f"LOCK_FAILED_{key} {json.dumps({'locks': locks, 'after': after_meta, 'audio': after_audio, 'packets': after_packets})}")
    report = {
        "stem": stem,
        "clean": str(clean),
        "audioSource": str(audio),
        "overlay": str(overlay),
        "durationBefore": round(format_duration(audio), 6),
        "durationAfter": round(after_duration, 6),
        "framesBefore": before_meta["frames"] if key != "ep3" else 1006,
        "framesAfter": after_meta["frames"],
        "fps": after_meta["fps"],
        "audioMd5Before": before_audio,
        "audioMd5After": after_audio,
        "audioPacketsBefore": before_packets,
        "audioPacketsAfter": after_packets,
        "locks": locks,
        **exports,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def main() -> None:
    needed = [EP1_CLEAN, EP2_CLEAN, EP3_CLEAN, EP1_AUDIO, EP2_AUDIO, EP3_AUDIO, CTA_1620, CTA_1920]
    missing = [str(path) for path in needed if not path.exists()]
    if missing:
        raise SystemExit("MISSING " + ", ".join(missing))
    locked_sources = {str(path): file_sha256(path) for path in [EP1_CLEAN, EP2_CLEAN, EP3_CLEAN, EP1_AUDIO, EP2_AUDIO, EP3_AUDIO]}
    OUT.mkdir(parents=True, exist_ok=True)
    reports = {
        "ep1": remount_episode("ep1", "alles-uit-eigen-tuin", EP1_CLEAN, EP1_AUDIO, CTA_1620, 941, 39.208333),
        "ep2": remount_episode("ep2", "onder-de-lampen", EP2_CLEAN, EP2_AUDIO, CTA_1920, 1241, 51.708333),
        "ep3": remount_episode("ep3", "o-dennenboom", EP3_CLEAN, EP3_AUDIO, CTA_1920, 1006, 41.930),
    }
    pose_src = ROOT / ".local-media/fase551/ep3/eindpose.jpg"
    if pose_src.exists():
        run(["cp", str(pose_src), str(OUT / "ep3" / "eindpose.jpg")])
    after = {path: file_sha256(Path(path)) for path in locked_sources}
    if after != locked_sources:
        raise SystemExit("SOURCE_EXPORTS_CHANGED")
    reports["sourcesUnchanged"] = True
    (OUT / "remount-report.json").write_text(json.dumps(reports, indent=2))
    print(json.dumps({
        key: {
            "duration": reports[key]["durationAfter"],
            "frames": reports[key]["framesAfter"],
            "audio": reports[key]["audioMd5After"],
            "locks": reports[key]["locks"],
        }
        for key in ("ep1", "ep2", "ep3")
    }, indent=2))


if __name__ == "__main__":
    main()
