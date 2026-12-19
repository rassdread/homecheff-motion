#!/usr/bin/env python3
"""Cover the unauthorized hair charm with nearby dread texture."""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
P52 = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-52"
OUT = P52 / "plates-clean"
QC = P52 / "qc/51f6"
PLATES = [
    P52 / "shot-a-arrive/plate.png",
    P52 / "shot-c-rasta/plate.png",
    P52 / "shot-g-group/plate.png",
]


def charm_box(bgr: np.ndarray) -> tuple[int, int, int, int] | None:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    green = cv2.inRange(hsv, (38, 70, 70), (90, 255, 255))
    yellow = cv2.inRange(hsv, (16, 70, 70), (38, 255, 255))
    red = cv2.bitwise_or(
        cv2.inRange(hsv, (0, 70, 60), (12, 255, 255)),
        cv2.inRange(hsv, (168, 70, 60), (180, 255, 255)),
    )
    green[int(bgr.shape[0] * 0.40) :] = 0
    contours, _ = cv2.findContours(green, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    best = None
    for contour in contours:
        area = cv2.contourArea(contour)
        if area < 80 or area > 14000:
            continue
        x, y, w, h = cv2.boundingRect(contour)
        y2 = min(bgr.shape[0], y + h + max(16, int(h * 1.8)))
        band_y = yellow[y + h : y2, x : x + w]
        band_r = red[y + h : y2, x : x + w]
        if band_y.size == 0:
            continue
        if np.mean(band_y > 0) < 0.05 and np.mean(band_r > 0) < 0.04:
            continue
        box = (max(0, x - 8), max(0, y - 8), min(bgr.shape[1], x + w + 8), min(bgr.shape[0], y2 + 8))
        if best is None or area > best[0]:
            best = (area, box)
    return None if best is None else best[1]


def dread_source(bgr: np.ndarray, box: tuple[int, int, int, int]) -> tuple[int, int, int, int] | None:
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    candidates = [
        (x0 - w - 6, y0, x0 - 6, y1),
        (x0, y0 - h - 6, x1, y0 - 6),
        (x1 + 6, y0, x1 + w + 6, y1),
        (x0 - w // 2, y0 - h - 6, x1 - w // 2, y0 - 6),
    ]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    for sx0, sy0, sx1, sy1 in candidates:
        if sx0 < 0 or sy0 < 0 or sx1 > bgr.shape[1] or sy1 > bgr.shape[0]:
            continue
        patch = gray[sy0:sy1, sx0:sx1]
        if patch.size == 0:
            continue
        if 25 < float(np.mean(patch)) < 110 and float(np.std(patch)) > 8:
            return sx0, sy0, sx1, sy1
    return None


def clone_fill(bgr: np.ndarray, box: tuple[int, int, int, int]) -> np.ndarray:
    src_box = dread_source(bgr, box)
    if src_box is None:
        mask = np.zeros(bgr.shape[:2], np.uint8)
        x0, y0, x1, y1 = box
        mask[y0:y1, x0:x1] = 255
        return cv2.inpaint(bgr, mask, 3, cv2.INPAINT_TELEA)
    x0, y0, x1, y1 = box
    sx0, sy0, sx1, sy1 = src_box
    patch = cv2.resize(bgr[sy0:sy1, sx0:sx1], (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR)
    dest = bgr[y0:y1, x0:x1].astype(np.float32)
    patch_f = patch.astype(np.float32)
    # Keep destination luminance neighborhood but replace chroma/detail from dreads.
    yy, xx = np.mgrid[0 : y1 - y0, 0 : x1 - x0]
    cy, cx = (y1 - y0) / 2, (x1 - x0) / 2
    ry, rx = max(1.0, cy - 2), max(1.0, cx - 2)
    feather = np.clip(1.0 - (((yy - cy) / ry) ** 2 + ((xx - cx) / rx) ** 2), 0, 1)
    feather = cv2.GaussianBlur(feather.astype(np.float32), (0, 0), 2.2)
    feather = feather[..., None]
    mixed = dest * (1 - feather) + patch_f * feather
    out = bgr.copy()
    out[y0:y1, x0:x1] = np.clip(mixed, 0, 255).astype(np.uint8)
    return out


def repair(path: Path) -> Path:
    bgr = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise SystemExit(f"READ_FAILED {path}")
    box = charm_box(bgr)
    repaired = clone_fill(bgr, box) if box else bgr.copy()
    dest = OUT / f"{path.parent.name}.png"
    OUT.mkdir(parents=True, exist_ok=True)
    QC.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(dest), repaired)
    overlay = bgr.copy()
    if box:
        x0, y0, x1, y1 = box
        cv2.rectangle(overlay, (x0, y0), (x1, y1), (0, 0, 255), 3)
    cv2.imwrite(str(QC / f"{path.parent.name}-mask.jpg"), overlay)
    print(path.parent.name, "box", box, "->", dest)
    return dest


def main() -> None:
    for plate in PLATES:
        repair(plate)


if __name__ == "__main__":
    main()
