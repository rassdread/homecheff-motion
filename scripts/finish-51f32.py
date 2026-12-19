#!/usr/bin/env python3
"""Local repairs and product presentation for Onder de lampen 5.1F.
No provider calls. Originals stay untouched.
"""
from __future__ import annotations

import json
import subprocess
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
OUT = PROD / "finish-51f32"
CUT = ROOT / ".local-media/orders/products/onder-de-lampen/cutouts"
ORIG = ROOT / ".local-media/orders/products/onder-de-lampen/originals"
ATELIER = ROOT / ".local-media/orders/scene-plates/atelier/plate.png"
GROUP = ROOT / ".local-media/orders/scene-plates/group-products/plate.png"
PURPLE_SRC = CUT / "ef4832aa17b670a7.png"
BOW_SRC = PROD / "product-layers/bow-detail-1080.png"


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def save_progress(payload: dict) -> None:
    path = PROD / "progress-51f32.json"
    current = json.loads(path.read_text()) if path.exists() else {}
    current.update(payload)
    path.write_text(json.dumps(current, indent=2) + "\n")


def color_dist(a: tuple[int, int, int], b: tuple[int, int, int]) -> int:
    return abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])


def flood_cutout(src: Path, dest: Path, tolerance: int) -> dict:
    im = Image.open(src).convert("RGB")
    w, h = im.size
    pix = im.load()
    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (0, h // 2), (w - 1, h // 2)]
    for sx, sy in seeds:
        q.append((sx, sy))
        bg[sy][sx] = True
    while q:
        x, y = q.popleft()
        base = pix[x, y]
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if nx < 0 or ny < 0 or nx >= w or ny >= h or bg[ny][nx]:
                continue
            if color_dist(pix[nx, ny], base) <= tolerance or color_dist(pix[nx, ny], pix[sx, sy]) <= tolerance + 18:
                bg[ny][nx] = True
                q.append((nx, ny))
    rgba = Image.new("RGBA", (w, h))
    out = rgba.load()
    kept = 0
    for y in range(h):
        for x in range(w):
            r, g, b = pix[x, y]
            if bg[y][x]:
                out[x, y] = (r, g, b, 0)
            else:
                out[x, y] = (r, g, b, 255)
                kept += 1
    # Soften the edge so wires stay, without a hard halo.
    alpha = rgba.getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    rgba.putalpha(alpha)
    dest.parent.mkdir(parents=True, exist_ok=True)
    rgba.save(dest)
    return {"src": src.name, "kept": kept, "tolerance": tolerance, "file": str(dest)}


def contact_shadow(base: Image.Image, box: tuple[int, int, int, int], opacity: int = 88) -> None:
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.ellipse(box, fill=(48, 28, 12, opacity))
    overlay = overlay.filter(ImageFilter.GaussianBlur(9))
    base.alpha_composite(overlay)


def paste_product(canvas: Image.Image, src: Path, xy: tuple[int, int], height: int) -> dict:
    item = Image.open(src).convert("RGBA")
    extrema = item.getextrema()
    if extrema[3][0] == 255:
        raise RuntimeError(f"cutout not transparent: {src.name}")
    # Crop to opaque bounds so placement uses the real pot, not empty canvas.
    bbox = item.getbbox()
    if not bbox:
        raise RuntimeError(f"empty cutout: {src.name}")
    item = item.crop(bbox)
    ratio = height / item.height
    item = item.resize((max(1, int(item.width * ratio)), height), Image.Resampling.LANCZOS)
    x, y = xy
    pot_top = y + int(item.height * 0.72)
    shadow_box = (
        x + int(item.width * 0.18),
        y + item.height - 14,
        x + int(item.width * 0.86),
        y + item.height + 18,
    )
    contact_shadow(canvas, shadow_box)
    canvas.alpha_composite(item, (x, y))
    return {"file": src.name, "box": [x, y, x + item.width, y + item.height], "potTop": pot_top}


def build_table(cut_black: Path, cut_gold: Path) -> Path:
    OUT.mkdir(parents=True, exist_ok=True)
    plate = Image.open(ATELIER).convert("RGBA").resize((1080, 1920), Image.Resampling.LANCZOS)
    # Table plane: keep pots on the wood, left of the stool, above the front edge.
    placements = [
        (CUT / "8e54ba04e524133a.png", (36, 980), 390),
        (PURPLE_SRC, (250, 860), 520),
        (cut_black, (560, 1000), 360),
        (cut_gold, (760, 1040), 330),
        (CUT / "10bb6d978b833a34.png", (70, 1288), 150),
        (CUT / "8b6eba487c0f9ce8.png", (430, 1300), 145),
        (CUT / "ba0d17927979abc3.png", (690, 1290), 150),
    ]
    boxes = []
    for src, xy, height in placements:
        if not src.exists():
            continue
        boxes.append(paste_product(plate, src, xy, height))
    dest = OUT / "table-collection-1080.png"
    plate.convert("RGB").save(dest)
    (OUT / "table-collection.json").write_text(json.dumps({"source": str(ATELIER), "placements": boxes}, indent=2) + "\n")
    return dest


def crop_cover(src: Path, dest: Path, box: tuple[int, int, int, int]) -> None:
    im = Image.open(src).convert("RGB")
    im.crop(box).resize((1080, 1920), Image.Resampling.LANCZOS).save(dest)


def build_product_stills(table: Path) -> None:
    crop_cover(table, OUT / "shot-a-overview.png", (0, 280, 1080, 1920))
    crop_cover(table, OUT / "shot-b-pan-left.png", (0, 760, 920, 1920))
    crop_cover(table, OUT / "shot-b-pan-right.png", (160, 760, 1080, 1920))
    canvas = Image.open(ATELIER).convert("RGBA").resize((1080, 1920), Image.Resampling.LANCZOS)
    paste_product(canvas, PURPLE_SRC, (268, 620), 980)
    canvas.convert("RGB").save(OUT / "shot-c-purple.png")
    Image.open(BOW_SRC).convert("RGB").resize((1080, 1920), Image.Resampling.LANCZOS).save(OUT / "shot-e-bow.png")


def repair_hat_logo(src: Path, dest: Path) -> int:
    im = Image.open(src).convert("RGB")
    pix = im.load()
    w, h = im.size
    changed = 0
    for y in range(int(h * 0.18), int(h * 0.42)):
        for x in range(int(w * 0.42), int(w * 0.78)):
            r, g, b = pix[x, y]
            if g > 90 and g > r + 25 and g > b + 15 and r < 170:
                samples = []
                for dy in (-6, -3, 3, 6):
                    yy = min(h - 1, max(0, y + dy))
                    rr, gg, bb = pix[x, yy]
                    if rr > 200 and gg > 200 and bb > 200:
                        samples.append((rr, gg, bb))
                pix[x, y] = samples[0] if samples else (236, 236, 232)
                changed += 1
    im.save(dest)
    return changed


def repair_group_collection(group_clean: Path, dest: Path, cut_black: Path) -> None:
    canvas = Image.open(group_clean).convert("RGBA").resize((1080, 1920), Image.Resampling.LANCZOS)
    # Left table remains visible beside DESIGNER. Keep products small and on the wood.
    paste_product(canvas, PURPLE_SRC, (18, 1188), 250)
    paste_product(canvas, CUT / "8e54ba04e524133a.png", (150, 1240), 210)
    if cut_black.exists():
        paste_product(canvas, cut_black, (8, 1360), 180)
    canvas.convert("RGB").save(dest)


def repair_twenty() -> Path:
    src = PROD / "lipsync/twenty/clip.mp4"
    dest = OUT / "twenty-clean.mp4"
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height,r_frame_rate,nb_frames",
        "-of", "json", str(src),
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
    touched = 0
    frames = 0
    while True:
        buf = decode.stdout.read(frame_size)
        if not buf or len(buf) < frame_size:
            break
        im = Image.frombytes("RGB", (w, h), buf)
        pix = im.load()
        hits: list[tuple[int, int]] = []
        for y in range(int(h * 0.06), int(h * 0.30)):
            for x in range(int(w * 0.38), int(w * 0.78)):
                r, g, b = pix[x, y]
                if r < 38 and g < 38 and b < 38:
                    # Hair is a large connected mass lower down; a floating bar sits in sky.
                    sky = 0
                    for dy in (-10, -6, 6, 10):
                        yy = min(h - 1, max(0, y + dy))
                        rr, gg, bb = pix[x, yy]
                        if rr + gg + bb > 280:
                            sky += 1
                    if sky >= 2:
                        hits.append((x, y))
        if hits:
            touched += 1
            for x, y in hits:
                fill = None
                for dy in range(1, 22):
                    yy = max(0, y - dy)
                    rr, gg, bb = pix[x, yy]
                    if rr + gg + bb > 280:
                        fill = (rr, gg, bb)
                        break
                pix[x, y] = fill or (168, 196, 214)
        encode.stdin.write(im.tobytes())
        frames += 1
    encode.stdin.close()
    decode.wait()
    encode.wait()
    save_progress({"twentyRepair": {"frames": frames, "framesTouched": touched, "file": str(dest)}})
    return dest


def still_clip(src: Path, dest: Path, seconds: float, zoom: bool = True) -> None:
    vf = "scale=1080:1920,fps=24,format=yuv420p"
    if zoom:
        vf = "scale=1200:2133,zoompan=z='min(zoom+0.0007,1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)+on*0.15':d=1:s=1080x1920:fps=24,format=yuv420p"
    run([
        "ffmpeg", "-y", "-threads", "2", "-loop", "1", "-i", str(src), "-t", f"{seconds:.3f}",
        "-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", "24", str(dest),
    ])


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    black = OUT / "cut-black-clean.png"
    gold = OUT / "cut-gold-clean.png"
    black_info = flood_cutout(ORIG / "2f0c9409d38efa49.jpg", black, 42)
    gold_info = flood_cutout(ORIG / "7e0d8d43454a1753.jpg", gold, 36)
    table = build_table(black, gold)
    build_product_stills(table)
    hat_changed = repair_hat_logo(GROUP, OUT / "group-hat-clean.png")
    repair_group_collection(OUT / "group-hat-clean.png", OUT / "group-collection.png", black)
    twenty = repair_twenty()
    still_clip(OUT / "shot-a-overview.png", OUT / "reveal-overview.mp4", 1.25)
    still_clip(OUT / "shot-b-pan-left.png", OUT / "reveal-pan.mp4", 1.15)
    still_clip(OUT / "shot-c-purple.png", OUT / "reveal-purple.mp4", 1.05)
    still_clip(OUT / "shot-e-bow.png", OUT / "reveal-bow.mp4", 0.95, zoom=False)
    still_clip(OUT / "group-collection.png", OUT / "group-end.mp4", 1.50, zoom=False)
    save_progress({
        "status": "LOCAL_REPAIRS_DONE",
        "table": str(table),
        "hatPixelsChanged": hat_changed,
        "twentyClean": str(twenty),
        "blackCut": black_info,
        "goldCut": gold_info,
        "makerReferenceUsedAs": "visual-reference-only",
        "productPhotosInVideo": [
            "8e54ba04e524133a",
            "ef4832aa17b670a7",
            "10bb6d978b833a34",
            "8b6eba487c0f9ce8",
            "ba0d17927979abc3",
            "2f0c9409d38efa49",
            "7e0d8d43454a1753",
        ],
    })
    print(json.dumps({"ok": True, "table": str(table), "hatPixelsChanged": hat_changed, "twenty": str(twenty), "black": black_info, "gold": gold_info}))


if __name__ == "__main__":
    main()
