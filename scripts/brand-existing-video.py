#!/usr/bin/env python3
"""Burn or omit the shared Studio credit on an existing film. Audio is copied."""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

from studio_credit_badge import CREDIT_TEXT, credit_origin, credit_plate

ROOT = Path(__file__).resolve().parents[1]


def probe(path: Path) -> dict:
    raw = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,nb_frames,sample_rate", "-show_entries", "format=duration", "-of", "json", str(path)],
        text=True,
    )
    return json.loads(raw)


def video_stream(info: dict) -> dict:
    return next(stream for stream in info["streams"] if stream.get("codec_type") == "video")


def brand(source: Path, dest: Path, credit: bool, x: int | None, y: int | None) -> dict:
    info = probe(source)
    video = video_stream(info)
    width = int(video["width"])
    height = int(video["height"])
    frames = video.get("nb_frames")
    duration = info["format"]["duration"]
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not credit:
        subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-i", str(source), "-c", "copy", "-movflags", "+faststart", str(dest)])
        return {"credit": False, "copied": True, "duration": duration, "frames": frames}
    plate = dest.with_suffix(".credit.png")
    origin_x, origin_y = credit_origin(width, height)
    credit_plate(width, height, x if x is not None else origin_x, y if y is not None else origin_y).save(plate)
    picture = dest.with_suffix(".picture.mp4")
    cmd = [
        "ffmpeg", "-y", "-v", "error", "-i", str(source),
        "-loop", "1", "-framerate", "24", "-i", str(plate),
        "-filter_complex", "[1:v]format=rgba[c];[0:v][c]overlay=0:0:eof_action=endall,format=yuv420p[v]",
        "-map", "[v]", "-an",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
    ]
    if frames and str(frames).isdigit():
        cmd += ["-frames:v", str(frames)]
    cmd.append(str(picture))
    subprocess.check_call(cmd)
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(source),
        "-map", "0:v:0", "-map", "1:a:0?", "-c:v", "copy", "-c:a", "copy",
        "-movflags", "+faststart", str(dest),
    ])
    picture.unlink(missing_ok=True)
    return {
        "credit": True,
        "text": CREDIT_TEXT,
        "x": x if x is not None else origin_x,
        "y": y if y is not None else origin_y,
        "duration": duration,
        "frames": frames,
        "width": width,
        "height": height,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True)
    parser.add_argument("--dest", required=True)
    parser.add_argument("--credit", choices=("on", "off"), default="on")
    parser.add_argument("--x", type=int)
    parser.add_argument("--y", type=int)
    args = parser.parse_args()
    report = brand(Path(args.source), Path(args.dest), args.credit == "on", args.x, args.y)
    print(json.dumps(report))


if __name__ == "__main__":
    main()
