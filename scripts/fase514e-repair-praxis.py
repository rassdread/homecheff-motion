#!/usr/bin/env python3
"""Repair arrival Praxis letters to the approved facade scale and spelling."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def yellow_mask(bgr: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    return cv2.inRange(hsv, (15, 90, 130), (36, 255, 255))


def red_mask(bgr: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    return cv2.bitwise_or(
        cv2.inRange(hsv, (0, 90, 80), (10, 255, 255)),
        cv2.inRange(hsv, (170, 90, 80), (180, 255, 255)),
    )


def skin_mask(bgr: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    return cv2.inRange(hsv, (0, 35, 50), (16, 210, 255))


def letter_mask(bgr: np.ndarray) -> np.ndarray:
    return cv2.bitwise_and(cv2.bitwise_or(yellow_mask(bgr), red_mask(bgr)), cv2.bitwise_not(skin_mask(bgr)))


def tight_logo(frame: np.ndarray, y0f: float, y1f: float, x0f: float, merge_letters: bool = True) -> np.ndarray:
    h, w = frame.shape[:2]
    y0, y1 = int(h * y0f), int(h * y1f)
    x0 = int(w * x0f)
    crop = frame[y0:y1, x0:w]
    alpha = letter_mask(crop)
    if merge_letters:
        alpha = cv2.morphologyEx(alpha, cv2.MORPH_CLOSE, np.ones((3, 5), np.uint8))
        alpha = cv2.dilate(alpha, np.ones((2, 2), np.uint8), iterations=1)
    # Drop isolated window-light blobs: keep the wide letter band only.
    num, labels, stats, _ = cv2.connectedComponentsWithStats(alpha, connectivity=8)
    keep = np.zeros_like(alpha)
    for index in range(1, num):
        x, y, bw, bh, area = stats[index]
        if area < 18 or bh < 10:
            continue
        if bw > crop.shape[1] * 0.92 and bh > crop.shape[0] * 0.7:
            continue
        keep[labels == index] = 255
    ys, xs = np.where(keep > 0)
    if len(xs) < 40:
        raise SystemExit("LOGO_EMPTY")
    xa, xb = max(0, int(xs.min()) - 2), min(crop.shape[1], int(xs.max()) + 3)
    ya, yb = max(0, int(ys.min()) - 2), min(crop.shape[0], int(ys.max()) + 3)
    rgba = cv2.cvtColor(crop[ya:yb, xa:xb], cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = keep[ya:yb, xa:xb]
    return rgba


def last_letter(full_word: np.ndarray) -> np.ndarray:
    alpha = full_word[:, :, 3]
    num, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 20).astype(np.uint8), connectivity=8)
    best = None
    best_x = -1
    for index in range(1, num):
        x, y, bw, bh, area = stats[index]
        if area < 12 or bh < full_word.shape[0] * 0.35:
            continue
        if x >= best_x:
            best_x = x
            best = (x, y, bw, bh)
    if best is None:
        raise SystemExit("S_LETTER_MISSING")
    x, y, bw, bh = best
    xa, xb = max(0, x - 1), min(full_word.shape[1], x + bw + 2)
    return full_word[:, xa:xb]


def append_s(reference: np.ndarray, full_word: np.ndarray) -> np.ndarray:
    ref_h, ref_w = reference.shape[:2]
    if ref_w / max(1, ref_h) >= 3.35:
        return reference
    letter = last_letter(full_word)
    scale = ref_h / max(1, letter.shape[0])
    tail = cv2.resize(
        letter,
        (max(8, int(round(letter.shape[1] * scale))), ref_h),
        interpolation=cv2.INTER_CUBIC,
    )
    # Match the heavier leave-shot stroke after upscaling the smaller complete word.
    tail[:, :, 3] = cv2.dilate(tail[:, :, 3], np.ones((5, 5), np.uint8), iterations=1)
    yellow = tail[:, :, 3] > 20
    tail[:, :, 0][yellow] = np.clip(tail[:, :, 0][yellow] * 0.92, 0, 255)
    tail[:, :, 1][yellow] = np.clip(tail[:, :, 1][yellow] * 1.02, 0, 255)
    tail[:, :, 2][yellow] = np.clip(tail[:, :, 2][yellow] * 1.04, 0, 255)
    gap = max(3, int(round(ref_h * 0.05)))
    canvas = np.zeros((ref_h, ref_w + gap + tail.shape[1], 4), np.uint8)
    canvas[:, :ref_w] = reference
    canvas[:, ref_w + gap : ref_w + gap + tail.shape[1]] = tail
    return canvas


def detect_letters(frame: np.ndarray) -> tuple[int, int, int, int] | None:
    h, w = frame.shape[:2]
    mask = letter_mask(frame)
    region = np.zeros_like(mask)
    region[int(h * 0.18) : int(h * 0.325), int(w * 0.64) :] = 255
    mask = cv2.bitwise_and(mask, region)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 13), np.uint8))
    ys, xs = np.where(mask > 0)
    if len(xs) < 60:
        return None
    box = (int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1))
    if box[3] < 28 or box[2] < 50 or box[3] > 120:
        return None
    return box


def inpaint_box(frame: np.ndarray, box: tuple[int, int, int, int]) -> np.ndarray:
    h, w = frame.shape[:2]
    x, y, bw, bh = box
    wipe = np.zeros((h, w), np.uint8)
    wipe[max(0, y - 12) : min(h, y + bh + 16), max(0, x - 12) : min(w, x + bw + 20)] = 255
    letters = cv2.bitwise_and(letter_mask(frame), wipe)
    letters = cv2.dilate(letters, np.ones((9, 9), np.uint8), iterations=2)
    if not np.count_nonzero(letters):
        return frame
    cleaned = cv2.inpaint(frame, letters, 5, cv2.INPAINT_TELEA)
    leftover = cv2.bitwise_and(letter_mask(cleaned), wipe)
    leftover = cv2.dilate(leftover, np.ones((5, 5), np.uint8), iterations=1)
    if np.count_nonzero(leftover):
        cleaned = cv2.inpaint(cleaned, leftover, 4, cv2.INPAINT_TELEA)
    return cleaned


def overlay(frame: np.ndarray, logo: np.ndarray, box: tuple[int, int, int, int]) -> np.ndarray:
    h, w = frame.shape[:2]
    cleaned = inpaint_box(frame, box)
    x, y, bw, bh = box
    target_h = min(112, max(bh, 78))
    scale = target_h / max(1, logo.shape[0])
    target_w = int(round(logo.shape[1] * scale))
    dest_x = x
    dest_y = y
    if dest_x + target_w > w - 4:
        dest_x = max(int(w * 0.62), w - 4 - target_w)
    resized = cv2.resize(logo, (max(8, target_w), max(8, target_h)), interpolation=cv2.INTER_CUBIC)
    out = cleaned.copy()
    rh, rw = resized.shape[:2]
    x_end = min(w, dest_x + rw)
    y_end = min(h, dest_y + rh)
    if dest_x >= w or dest_y >= h or x_end <= dest_x or y_end <= dest_y:
        return out
    patch = resized[: y_end - dest_y, : x_end - dest_x]
    alpha = patch[:, :, 3].astype(np.float32) / 255.0
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0)[:, :, None]
    base = out[dest_y:y_end, dest_x:x_end].astype(np.float32)
    color = patch[:, :, :3].astype(np.float32)
    out[dest_y:y_end, dest_x:x_end] = (color * alpha + base * (1.0 - alpha)).astype(np.uint8)
    return out


def repair_video(src: Path, dest: Path, logo: np.ndarray, preview_dir: Path | None) -> dict:
    cap = cv2.VideoCapture(str(src))
    if not cap.isOpened():
        raise SystemExit(f"OPEN_FAILED_{src}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 24
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp.mp4")
    writer = cv2.VideoWriter(str(tmp), cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
    last = None
    frames = 0
    repaired = 0
    samples = []
    heights = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        box = detect_letters(frame) or last
        if box:
            # Smooth tracking so letters stay locked to the facade.
            if last:
                box = tuple(int(round(last[i] * 0.65 + box[i] * 0.35)) for i in range(4))  # type: ignore[assignment]
            frame = overlay(frame, logo, box)
            last = box
            repaired += 1
            heights.append(box[3])
        writer.write(frame)
        if preview_dir and frames in {0, 12, 24, 36, 48, 60, 72}:
            preview_dir.mkdir(parents=True, exist_ok=True)
            sample = preview_dir / f"{dest.stem}-{frames:03d}.jpg"
            cv2.imwrite(str(sample), frame)
            samples.append(str(sample))
        frames += 1
    cap.release()
    writer.release()
    import subprocess

    subprocess.check_call(
        ["ffmpeg", "-y", "-i", str(tmp), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-an", str(dest)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    tmp.unlink(missing_ok=True)
    return {
        "src": str(src),
        "dest": str(dest),
        "frames": frames,
        "repaired": repaired,
        "letterHeightMedian": float(np.median(heights)) if heights else None,
        "samples": samples,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--logo-frame", required=True)
    parser.add_argument("--fallback-logo-frame", required=True)
    parser.add_argument("--src", required=True)
    parser.add_argument("--dest", required=True)
    parser.add_argument("--preview", default="")
    parser.add_argument("--logo-out", default="")
    args = parser.parse_args()
    leave = cv2.imread(args.logo_frame)
    fallback = cv2.imread(args.fallback_logo_frame)
    if leave is None or fallback is None:
        raise SystemExit("LOGO_FRAME_MISSING")
    reference = tight_logo(leave, 0.17, 0.32, 0.70)
    full_word = tight_logo(fallback, 0.20, 0.30, 0.70, merge_letters=False)
    logo = append_s(reference, full_word)
    if args.logo_out:
        cv2.imwrite(args.logo_out, logo)
    result = repair_video(Path(args.src), Path(args.dest), logo, Path(args.preview) if args.preview else None)
    result["logoSize"] = [int(logo.shape[1]), int(logo.shape[0])]
    print(json.dumps(result))


if __name__ == "__main__":
    main()
