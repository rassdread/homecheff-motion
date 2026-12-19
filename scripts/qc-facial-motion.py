#!/usr/bin/env python3
"""Pixel measurements for natural presentation. Metadata alone is not a pass."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

WIDTH = 270
HEIGHT = 480


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def extract_frames(path: Path, start: float, length: float, fps: float = 8.0) -> list[np.ndarray]:
    cmd = [
        "ffmpeg", "-v", "error", "-ss", f"{start:.3f}", "-t", f"{length:.3f}", "-i", str(path),
        "-vf", f"fps={fps},scale={WIDTH}:{HEIGHT}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]
    raw = subprocess.check_output(cmd)
    frame_size = WIDTH * HEIGHT * 3
    frames = []
    for offset in range(0, len(raw) - frame_size + 1, frame_size):
        frames.append(np.frombuffer(raw[offset:offset + frame_size], dtype=np.uint8).reshape((HEIGHT, WIDTH, 3)))
    return frames


def skin_mask(frame: np.ndarray) -> np.ndarray:
    r = frame[:, :, 0].astype(np.int16)
    g = frame[:, :, 1].astype(np.int16)
    b = frame[:, :, 2].astype(np.int16)
    return (r > 60) & (g > 30) & (b > 15) & (r > g) & (r > b) & ((r - g) > 8)


def detect_face(frame: np.ndarray) -> tuple[int, int, int, int] | None:
    mask = skin_mask(frame)
    # Prefer the upper-middle band where a presenter face usually sits.
    band = mask[int(HEIGHT * 0.12): int(HEIGHT * 0.62), int(WIDTH * 0.18): int(WIDTH * 0.82)]
    ys, xs = np.where(band)
    if len(xs) < 80:
        ys, xs = np.where(mask)
        if len(xs) < 80:
            return None
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())
    else:
        x0 = int(xs.min()) + int(WIDTH * 0.18)
        x1 = int(xs.max()) + int(WIDTH * 0.18)
        y0 = int(ys.min()) + int(HEIGHT * 0.12)
        y1 = int(ys.max()) + int(HEIGHT * 0.12)
    w = max(24, x1 - x0)
    h = max(24, y1 - y0)
    # Keep a face-like box around the upper skin mass.
    h = min(h, int(w * 1.45))
    return x0, y0, w, h


def eye_open_score(frame: np.ndarray, face: tuple[int, int, int, int]) -> float:
    x, y, w, h = face
    y0 = max(0, y + int(h * 0.26))
    y1 = min(HEIGHT, y + int(h * 0.42))
    x0 = max(0, x + int(w * 0.16))
    x1 = min(WIDTH, x + int(w * 0.84))
    roi = frame[y0:y1, x0:x1]
    if roi.size == 0:
        return 0.0
    gray = roi.mean(axis=2)
    # Open eyes have darker pupils and higher local contrast than closed lids.
    return float(gray.std()) + float((gray < gray.mean() - 12).mean() * 40.0)


def mse(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.mean((a.astype(np.float32) - b.astype(np.float32)) ** 2))


def face_crop(frame: np.ndarray, face: tuple[int, int, int, int]) -> np.ndarray:
    x, y, w, h = face
    crop = frame[max(0, y): min(HEIGHT, y + h), max(0, x): min(WIDTH, x + w)]
    if crop.size == 0:
        return np.zeros((32, 32, 3), dtype=np.uint8)
    image = Image.fromarray(crop).resize((32, 32))
    return np.asarray(image)


def analyze(path: Path, start: float, length: float, planned: float | None, fps: float = 8.0) -> dict:
    frames = extract_frames(path, start, length, fps)
    duration = probe_duration(path)
    empty = {
        "measuredFromPixels": False,
        "durationSeconds": duration,
        "plannedSeconds": planned,
        "blinkCount": None,
        "blinkTimes": [],
        "repeatedBlinkPattern": None,
        "prolongedClosedEyes": None,
        "stareDetected": None,
        "loopLagSeconds": None,
        "loopScore": None,
        "duplicateFrames": None,
        "reversePlayback": None,
        "frozenFace": None,
        "identityDrift": None,
        "faceDetected": None,
    }
    if len(frames) < 6:
        return empty

    faces = [detect_face(frame) for frame in frames]
    detected = sum(1 for face in faces if face is not None)
    last_face = next((face for face in faces if face is not None), (70, 90, 120, 140))
    scores = []
    crops = []
    for frame, face in zip(frames, faces):
        use = face or last_face
        if face:
            last_face = face
        scores.append(eye_open_score(frame, use))
        crops.append(face_crop(frame, use))

    median = float(np.median(scores))
    closed = [score < median * 0.78 for score in scores]
    blink_times: list[float] = []
    prolonged = False
    run = 0
    for i, flag in enumerate(closed):
        if flag:
            run += 1
            if run >= int(fps * 0.45):
                prolonged = True
        else:
            if 1 <= run <= int(round(fps * 0.40)):
                blink_times.append(round(start + (i - run) / fps, 2))
            run = 0
    if 1 <= run <= int(round(fps * 0.40)):
        blink_times.append(round(start + (len(closed) - run) / fps, 2))

    repeated = False
    lag4 = int(round(4.0 * fps))
    if lag4 < len(scores) - 2:
        a = np.asarray(scores[:-lag4], dtype=np.float32)
        b = np.asarray(scores[lag4:], dtype=np.float32)
        if float(a.std()) > 0.2 and float(b.std()) > 0.2:
            corr = float(np.corrcoef(a, b)[0, 1])
            repeated = corr > 0.92
    if len(blink_times) >= 3:
        gaps = [round(blink_times[i + 1] - blink_times[i], 2) for i in range(len(blink_times) - 1)]
        close_gaps = [gap for gap in gaps if abs(gap - 4.0) < 0.35 or abs(gap - 0.67) < 0.15]
        repeated = repeated or len(close_gaps) >= 2

    stare = bool(float(np.std(scores)) < 1.15 and median > 6)

    adjacent = [mse(frames[i], frames[i + 1]) for i in range(len(frames) - 1)]
    adj_mean = float(np.mean(adjacent)) if adjacent else 0.0
    frozen = adj_mean < 4.0
    duplicate = sum(1 for value in adjacent if value < 1.2) >= max(3, len(adjacent) // 5)

    loop_lag = None
    loop_score = None
    best = 99.0
    for lag_s in (1.0, 2.0, 3.0, 4.0):
        lag = int(round(lag_s * fps))
        if lag >= len(frames) - 2:
            continue
        vals = [mse(frames[i], frames[i + lag]) for i in range(len(frames) - lag)]
        ratio = float(np.mean(vals)) / max(adj_mean, 1.0)
        if ratio < best:
            best = ratio
            loop_lag = lag_s
            loop_score = round(ratio, 4)
    if loop_score is None or loop_score >= 0.85:
        loop_lag = None

    reverse = False
    if len(frames) >= 16:
        mid = len(frames) // 2
        forward = mse(frames[2], frames[mid])
        backward = mse(frames[2], frames[-3])
        reverse = backward < forward * 0.25 and adj_mean > 8

    identity_drift = False
    if detected >= 2:
        first = crops[0].astype(np.float32)
        last = crops[-1].astype(np.float32)
        identity_drift = float(np.mean(np.abs(first - last))) > 62.0

    return {
        "measuredFromPixels": True,
        "durationSeconds": round(duration, 3),
        "plannedSeconds": planned,
        "blinkCount": len(blink_times),
        "blinkTimes": blink_times,
        "repeatedBlinkPattern": repeated,
        "prolongedClosedEyes": prolonged,
        "stareDetected": stare,
        "loopLagSeconds": loop_lag,
        "loopScore": loop_score,
        "duplicateFrames": duplicate,
        "reversePlayback": reverse,
        "frozenFace": frozen,
        "identityDrift": identity_drift,
        "faceDetected": detected >= max(2, len(frames) // 4),
        "adjacentMse": round(adj_mean, 2),
        "frames": len(frames),
        "faceHits": detected,
        "eyeScoreStd": round(float(np.std(scores)), 3),
    }


def main() -> None:
    path = Path(sys.argv[1])
    start = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
    length = float(sys.argv[3]) if len(sys.argv) > 3 else min(8.0, probe_duration(path))
    planned = float(sys.argv[4]) if len(sys.argv) > 4 else None
    print(json.dumps(analyze(path, start, length, planned)))


if __name__ == "__main__":
    main()
