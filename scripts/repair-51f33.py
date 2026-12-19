#!/usr/bin/env python3
"""Targeted local repairs: product cutouts, table composite, hair bar, hat logo."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
OUT = PROD / "finish-51f32"
CUT = ROOT / ".local-media/orders/products/onder-de-lampen/cutouts"
ORIG = ROOT / ".local-media/orders/products/onder-de-lampen/originals"
ATELIER = ROOT / ".local-media/orders/scene-plates/atelier/plate.png"
GROUP = ROOT / ".local-media/orders/scene-plates/group-products/plate.png"
PURPLE = CUT / "ef4832aa17b670a7.png"
REDGREEN = CUT / "8e54ba04e524133a.png"
STARS = [
    CUT / "10bb6d978b833a34.png",
    CUT / "8b6eba487c0f9ce8.png",
    CUT / "ba0d17927979abc3.png",
]


def grabcut_tree(src: Path, dest: Path) -> dict:
    bgr = cv2.imread(str(src))
    h, w = bgr.shape[:2]
    mask = np.zeros((h, w), np.uint8)
    rect = (int(w * 0.12), int(h * 0.04), int(w * 0.76), int(h * 0.90))
    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(bgr, mask, rect, bgd, fgd, 6, cv2.GC_INIT_WITH_RECT)
    keep = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype("uint8")
    # Keep thin wires: dilate slightly then close holes in the pot.
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, kernel, iterations=2)
    keep = cv2.GaussianBlur(keep, (3, 3), 0)
    rgba = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = keep
    cv2.imwrite(str(dest), rgba)
    return {"src": src.name, "opaque": int((keep > 20).sum()), "file": str(dest)}


def contact_shadow(base: Image.Image, box: tuple[int, int, int, int], opacity: int = 92) -> None:
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(overlay).ellipse(box, fill=(46, 26, 10, opacity))
    base.alpha_composite(overlay.filter(ImageFilter.GaussianBlur(8)))


def paste_on_table(canvas: Image.Image, src: Path, pot_cx: int, pot_bottom: int, height: int) -> dict:
    item = Image.open(src).convert("RGBA")
    bbox = item.getbbox()
    if not bbox:
        raise RuntimeError(f"empty {src}")
    item = item.crop(bbox)
    ratio = height / item.height
    item = item.resize((max(1, int(item.width * ratio)), height), Image.Resampling.LANCZOS)
    x = int(pot_cx - item.width / 2)
    y = int(pot_bottom - item.height)
    shadow = (
        pot_cx - int(item.width * 0.28),
        pot_bottom - 10,
        pot_cx + int(item.width * 0.30),
        pot_bottom + 16,
    )
    contact_shadow(canvas, shadow)
    canvas.alpha_composite(item, (x, y))
    return {"file": src.name, "box": [x, y, x + item.width, y + item.height], "potBottom": pot_bottom}


def build_table(black: Path, gold: Path) -> Path:
    plate = Image.open(ATELIER).convert("RGBA").resize((1080, 1920), Image.Resampling.LANCZOS)
    placements = [
        paste_on_table(plate, REDGREEN, 150, 1268, 340),
        paste_on_table(plate, PURPLE, 355, 1248, 430),
        paste_on_table(plate, black, 545, 1288, 330),
        paste_on_table(plate, gold, 700, 1272, 310),
        paste_on_table(plate, STARS[0], 95, 1395, 118),
        paste_on_table(plate, STARS[1], 455, 1405, 112),
        paste_on_table(plate, STARS[2], 640, 1398, 118),
    ]
    dest = OUT / "table-collection-1080.png"
    plate.convert("RGB").save(dest)
    (OUT / "table-collection.json").write_text(json.dumps(placements, indent=2) + "\n")
    return dest


def build_purple_close() -> None:
    canvas = Image.open(ATELIER).convert("RGBA").resize((1080, 1920), Image.Resampling.LANCZOS)
    paste_on_table(canvas, PURPLE, 430, 1388, 860)
    canvas.convert("RGB").save(OUT / "shot-c-purple.png")


def repair_hat(src: Path, dest: Path) -> int:
    im = Image.open(src).convert("RGB")
    pix = im.load()
    w, h = im.size
    changed = 0
    for y in range(710, 770):
        for x in range(660, 720):
            r, g, b = pix[x, y]
            if g > r + 8 and g > b + 4 and 55 < g < 210 and r < 190:
                samples = []
                for dx, dy in ((-8, 0), (8, 0), (0, -8), (0, 8), (-5, -5), (5, 5)):
                    xx, yy = min(w - 1, max(0, x + dx)), min(h - 1, max(0, y + dy))
                    rr, gg, bb = pix[xx, yy]
                    if rr > 205 and gg > 205 and bb > 205:
                        samples.append((rr, gg, bb))
                pix[x, y] = samples[0] if samples else (238, 238, 234)
                changed += 1
    im.save(dest)
    return changed


def repair_group(hat_clean: Path, dest: Path) -> None:
    canvas = Image.open(hat_clean).convert("RGBA").resize((1080, 1920), Image.Resampling.LANCZOS)
    paste_on_table(canvas, PURPLE, 118, 1455, 210)
    paste_on_table(canvas, REDGREEN, 230, 1470, 180)
    canvas.convert("RGB").save(dest)


def repair_twenty() -> dict:
    src = PROD / "lipsync/twenty/clip.mp4"
    dest = OUT / "twenty-clean.mp4"
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height,r_frame_rate", "-of", "json", str(src),
    ], text=True))
    stream = probe["streams"][0]
    w, h = int(stream["width"]), int(stream["height"])
    fps = stream["r_frame_rate"]
    decode = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", str(src), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE,
    )
    encode = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", fps,
         "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "veryfast", "-an", str(dest)],
        stdin=subprocess.PIPE,
    )
    assert decode.stdout and encode.stdin
    frame_size = w * h * 3
    frames = 0
    touched = 0
    last_box = None
    while True:
        buf = decode.stdout.read(frame_size)
        if not buf or len(buf) < frame_size:
            break
        arr = np.frombuffer(buf, dtype=np.uint8).reshape((h, w, 3)).copy()
        gray = arr.mean(axis=2)
        # Search above the hair mass, in the sky.
        roi = gray[140:340, 560:820]
        dark = roi < 78
        num, labels, stats, _ = cv2.connectedComponentsWithStats(dark.astype(np.uint8), connectivity=8)
        best = None
        for i in range(1, num):
            x, y, ww, hh, area = stats[i]
            if area < 40 or area > 900:
                continue
            if hh < ww * 1.15:
                continue
            if y + hh > roi.shape[0] - 8:
                continue
            best = (560 + x, 140 + y, ww, hh, area)
            break
        if best is None and last_box is not None:
            best = last_box
        if best is not None:
            x, y, ww, hh, _area = best
            pad = 3
            x0, y0 = max(0, x - pad), max(0, y - pad)
            x1, y1 = min(w, x + ww + pad), min(h, y + hh + pad)
            sky = arr[max(0, y0 - 12):y0, x0:x1]
            if sky.size:
                fill = np.median(sky.reshape(-1, 3), axis=0)
            else:
                fill = np.array([176, 206, 224], dtype=np.float64)
            arr[y0:y1, x0:x1] = fill.astype(np.uint8)
            last_box = best
            touched += 1
        encode.stdin.write(arr.tobytes())
        frames += 1
    encode.stdin.close()
    decode.wait()
    encode.wait()
    return {"frames": frames, "framesTouched": touched, "file": str(dest)}


def still_clip(src: Path, dest: Path, seconds: float, zoom: bool = True) -> None:
    vf = "scale=1080:1920,fps=24,format=yuv420p"
    if zoom:
        vf = "scale=1180:2098,zoompan=z='min(zoom+0.0006,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=24,format=yuv420p"
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error", "-threads", "2", "-loop", "1", "-i", str(src), "-t", f"{seconds:.3f}",
        "-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", str(dest),
    ])


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    black = OUT / "cut-black-clean.png"
    gold = OUT / "cut-gold-clean.png"
    black_info = grabcut_tree(ORIG / "2f0c9409d38efa49.jpg", black)
    gold_info = grabcut_tree(ORIG / "7e0d8d43454a1753.jpg", gold)
    table = build_table(black, gold)
    build_purple_close()
    hat_changed = repair_hat(GROUP, OUT / "group-hat-clean.png")
    repair_group(OUT / "group-hat-clean.png", OUT / "group-collection.png")
    twenty = repair_twenty()
    Image.open(table).crop((0, 280, 1080, 1920)).resize((1080, 1920), Image.Resampling.LANCZOS).save(OUT / "shot-a-overview.png")
    Image.open(table).crop((0, 820, 980, 1680)).resize((1080, 1920), Image.Resampling.LANCZOS).save(OUT / "shot-b-pan.png")
    still_clip(OUT / "shot-a-overview.png", OUT / "reveal-overview.mp4", 1.25)
    still_clip(OUT / "shot-b-pan.png", OUT / "reveal-pan.mp4", 1.15)
    still_clip(OUT / "shot-c-purple.png", OUT / "reveal-purple.mp4", 1.05)
    still_clip(PROD / "product-layers/bow-detail-1080.png", OUT / "reveal-bow.mp4", 0.95, zoom=False)
    still_clip(OUT / "group-collection.png", OUT / "group-end.mp4", 1.50, zoom=False)
    progress = {
        "status": "LOCAL_REPAIRS_V2",
        "blackCut": black_info,
        "goldCut": gold_info,
        "hatPixelsChanged": hat_changed,
        "twentyRepair": twenty,
        "table": str(table),
    }
    path = PROD / "progress-51f32.json"
    current = json.loads(path.read_text()) if path.exists() else {}
    current.update(progress)
    path.write_text(json.dumps(current, indent=2) + "\n")
    print(json.dumps(progress))


if __name__ == "__main__":
    main()
