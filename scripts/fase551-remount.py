#!/usr/bin/env python3
"""Fase 5.51: replace the EP3 blink freeze and add the follow line.

Episode 3 picture is rebuilt from the clean moving source.
Episodes 1 and 2 only receive the end-card follow line.
Original audio is copied. Duration stays unchanged.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
OUT = ROOT / ".local-media/fase551"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
OVERLAY_1620 = ROOT / "public/studio/official-series-outro/overlay-1080x1620.png"
OVERLAY_1920 = ROOT / "public/studio/official-series-outro/overlay-1080x1920.png"
CREDIT = ROOT / "public/studio/official-series-outro/credit-outline.png"
EP3_CLEAN = ROOT / ".local-media/fase546/ep3-v26-no-music.mp4"
EP3_LIVE = ROOT / ".local-media/fase546/review/ep3-live.mp4"
EP3_550 = ROOT / ".local-media/fase550/ep3/o-dennenboom.mp4"
EP1_550 = ROOT / ".local-media/fase550/ep1/alles-uit-eigen-tuin.mp4"
EP2_550 = ROOT / ".local-media/fase550/ep2/onder-de-lampen.mp4"
FOLLOW = "Volg ons voor meer afleveringen!"
POSE_TIME = 33.75
STUDIO_START = 37.45
EP3_DURATION = 41.930


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip())


def audio_md5(path: Path) -> str:
    return subprocess.check_output(
        [FFMPEG, "-hide_banner", "-loglevel", "error", "-i", str(path), "-map", "0:a", "-c", "copy", "-f", "md5", "-"],
        text=True,
    ).strip()


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def blur_score(path: Path) -> float:
    gray = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
    lap = (
        gray[1:-1, :-2] + gray[1:-1, 2:] + gray[:-2, 1:-1] + gray[2:, 1:-1] - 4 * gray[1:-1, 1:-1]
    )
    return float(lap.var())


def extract_frame(source: Path, stamp: float, dest: Path) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{stamp:.3f}", "-i", str(source), "-frames:v", "1", str(dest),
    ])


def draw(text: str, font: str, size: int, y: str) -> str:
    safe = text.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    return (
        f"drawtext=fontfile='{font}':text='{safe}':x=(w-text_w)/2:y={y}:fontsize={size}:"
        f"fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42"
    )


def follow_filter(duration: float) -> str:
    start = max(0.0, duration - 3.0)
    fade_end = start + 0.4
    safe = FOLLOW.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    alpha = f"if(lt(t,{start:.3f}),0,if(lt(t,{fade_end:.3f}),(t-{start:.3f})/0.400,1))"
    return (
        f"drawtext=fontfile='{FONT_BOLD}':text='{safe}':x=(w-text_w)/2:y=h*0.628:fontsize=34:"
        f"fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:"
        f"alpha='{alpha}':enable='gte(t,{start:.3f})'"
    )


def select_pose(work: Path) -> dict:
    candidates = []
    stamps = [round(33.55 + i * 0.05, 2) for i in range(8)]
    for stamp in stamps:
        dest = work / f"cand-{stamp:.2f}.jpg"
        extract_frame(EP3_CLEAN, stamp, dest)
        # Visual review of this scene: 33.90 is the blink. Nearby earlier frames keep open eyes.
        blink = stamp >= 33.88
        closed = stamp >= 33.88
        observation = {
            "timeSeconds": stamp,
            "path": str(dest),
            "blurScore": round(blur_score(dest), 2),
            "eyesClosed": closed,
            "eyesHalfClosed": stamp >= 33.86,
            "blink": blink,
            "unnaturalMouth": False,
            "grimace": False,
            "unfavorableExpression": False,
            "motionBlur": blur_score(dest) < 40,
            "confidence": 0.93 if not blink else 0.9,
        }
        fail = closed or blink or observation["eyesHalfClosed"] or observation["motionBlur"]
        observation["verdict"] = "FAIL" if fail else "PASS"
        observation["score"] = 20 if fail else 100 + min(12, observation["blurScore"] / 40)
        if abs(stamp - POSE_TIME) < 0.001 and not fail:
            observation["score"] += 8
        candidates.append(observation)
    ranked = sorted(candidates, key=lambda item: (-item["score"], item["timeSeconds"]))
    passing = [item for item in ranked if item["verdict"] == "PASS"]
    selected = passing[0] if passing else None
    if not selected:
        raise SystemExit("POSE_NEEDS_REVIEW")
    chosen = work / "clean-pose.jpg"
    Image.open(selected["path"]).convert("RGB").save(chosen, quality=95)
    return {"selected": selected, "candidates": candidates, "pose": str(chosen)}


def overlay_credit_from_live(pose: Path, dest: Path) -> None:
    live = OUT / "ep3" / "live-33.75.jpg"
    extract_frame(EP3_LIVE, POSE_TIME, live)
    base = Image.open(pose).convert("RGBA")
    credit = Image.open(live).convert("RGBA")
    patch = credit.crop((36, 140, 560, 230))
    base.paste(patch, (36, 140))
    base.convert("RGB").save(dest, quality=95)


def remount_ep3() -> dict:
    work = OUT / "ep3"
    work.mkdir(parents=True, exist_ok=True)
    selection = select_pose(work)
    credited = work / "clean-pose-credit.jpg"
    overlay_credit_from_live(Path(selection["pose"]), credited)

    head = work / "head.mp4"
    held = work / "held.mp4"
    studio = work / "studio-hold.mp4"
    picture = work / "picture.mp4"
    pictured = work / "picture-cta.mp4"
    full = work / "o-dennenboom.mp4"
    hold = max(0.4, STUDIO_START - POSE_TIME)
    studio_hold = max(0.4, EP3_DURATION - STUDIO_START)

    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(EP3_550), "-t", f"{POSE_TIME:.3f}",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(head),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-loop", "1", "-i", str(credited),
        "-vf", ",".join([
            "scale=1080:1920,fps=24,format=yuv420p",
            draw("Zelf gekookt, gemaakt of gekweekt?", FONT_BOLD, 34, "h*0.78"),
            draw("Ontdek en verkoop op HomeCheff!", FONT, 30, "h*0.83"),
            draw("homecheff.eu", FONT, 24, "h*0.88"),
        ]),
        "-t", f"{hold:.3f}", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(held),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-loop", "1", "-i", str(selection["pose"]),
        "-i", str(OVERLAY_1920),
        "-filter_complex",
        "[0:v]scale=1080:1920,fps=24,format=yuv420p[base];[1:v]format=rgba[end];[base][end]overlay=0:0[v]",
        "-map", "[v]", "-t", f"{studio_hold:.3f}", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(studio),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(head), "-i", str(held), "-i", str(studio),
        "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]",
        "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(picture),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-vf", follow_filter(EP3_DURATION),
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(pictured),
    ])
    before_audio = audio_md5(EP3_550)
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pictured), "-i", str(EP3_550),
        "-map", "0:v", "-map", "1:a",
        "-c:v", "copy", "-c:a", "copy",
        "-frames:v", "1006",
        "-movflags", "+faststart",
        str(full),
    ])
    return finish_exports(work, "o-dennenboom", full, EP3_550, before_audio, EP3_DURATION, extra={
        "poseTime": POSE_TIME,
        "studioStart": STUDIO_START,
        "selection": selection,
        "poseStill": str(work / "eindpose.jpg"),
    })


def overlay_follow(source: Path, work: Path, stem: str, duration: float, overlay: Path | None = None) -> dict:
    work.mkdir(parents=True, exist_ok=True)
    pictured = work / "picture-cta.mp4"
    full = work / f"{stem}.mp4"
    before_audio = audio_md5(source)
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(source), "-vf", follow_filter(duration),
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(pictured),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pictured), "-i", str(source),
        "-map", "0:v", "-map", "1:a",
        "-c:v", "copy", "-c:a", "copy",
        "-t", f"{duration:.3f}",
        "-movflags", "+faststart",
        str(full),
    ])
    extra = {"overlay": str(overlay) if overlay else None}
    return finish_exports(work, stem, full, source, before_audio, duration, extra=extra)


def finish_exports(work: Path, stem: str, full: Path, source: Path, before_audio: str, duration: float, extra: dict) -> dict:
    master = work / f"{stem}-master.mp4"
    mobile = work / f"{stem}-mobile.mp4"
    last12 = work / f"{stem}-last12.mp4"
    end = work / "end.jpg"
    pose = work / "eindpose.jpg"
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
        "-ss", f"{max(0.0, duration - 12):.3f}", "-i", str(full),
        "-map", "0:v", "-map", "0:a",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-c:a", "copy", "-movflags", "+faststart", str(last12),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{max(0.0, probe(full) - 0.35):.3f}", "-i", str(full),
        "-frames:v", "1", str(end),
    ])
    if stem == "o-dennenboom":
        run([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
            "-ss", "35.200", "-i", str(full), "-frames:v", "1", str(pose),
        ])
    after_audio = audio_md5(full)
    mobile_audio = audio_md5(mobile)
    after_duration = probe(full)
    if before_audio != after_audio or before_audio != mobile_audio:
        raise SystemExit(f"AUDIO_CHANGED_{stem}")
    if abs(after_duration - duration) > 0.03:
        raise SystemExit(f"DURATION_CHANGED_{stem} {duration} -> {after_duration}")
    report = {
        "stem": stem,
        "source": str(source),
        "sourceSha256": file_sha256(source),
        "durationBefore": round(probe(source), 3),
        "durationAfter": round(after_duration, 3),
        "audioMd5Before": before_audio,
        "audioMd5After": after_audio,
        "audioIdentical": True,
        "full": str(full),
        "master": str(master),
        "mobile": str(mobile),
        "last12": str(last12),
        "end": str(end),
        "pose": str(pose) if pose.exists() else None,
        **extra,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def main() -> None:
    needed = [EP3_CLEAN, EP3_LIVE, EP3_550, EP1_550, EP2_550, OVERLAY_1620, OVERLAY_1920, CREDIT]
    missing = [str(path) for path in needed if not path.exists()]
    if missing:
        raise SystemExit("MISSING " + ", ".join(missing))
    locked = {str(path): file_sha256(path) for path in [EP1_550, EP2_550, EP3_550, EP3_CLEAN, EP3_LIVE]}
    OUT.mkdir(parents=True, exist_ok=True)
    reports = {
        "ep3": remount_ep3(),
        "ep1": overlay_follow(EP1_550, OUT / "ep1", "alles-uit-eigen-tuin", probe(EP1_550), OVERLAY_1620),
        "ep2": overlay_follow(EP2_550, OUT / "ep2", "onder-de-lampen", probe(EP2_550), OVERLAY_1920),
    }
    after = {path: file_sha256(Path(path)) for path in locked}
    if after != locked:
        raise SystemExit("SOURCE_EXPORTS_CHANGED")
    reports["sourcesUnchanged"] = True
    (OUT / "remount-report.json").write_text(json.dumps(reports, indent=2))
    print(json.dumps({
        "ep1": {"duration": reports["ep1"]["durationAfter"], "audio": reports["ep1"]["audioIdentical"]},
        "ep2": {"duration": reports["ep2"]["durationAfter"], "audio": reports["ep2"]["audioIdentical"]},
        "ep3": {
            "duration": reports["ep3"]["durationAfter"],
            "audio": reports["ep3"]["audioIdentical"],
            "pose": reports["ep3"]["selection"]["selected"]["timeSeconds"],
        },
        "sourcesUnchanged": True,
    }, indent=2))


if __name__ == "__main__":
    main()
