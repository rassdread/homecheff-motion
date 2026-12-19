"""4F.16 ending. Longer group dance, then the brand lockup. Leaves 4F.14 and 4F.15 untouched."""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9")
OUT = ROOT / "film/4f16"
LOGO = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/public/brand/homecheff-mark.png")
GROUP = ROOT / "film/4f14/recolor/group-dance.mp4"
PREFIX_SRC = ROOT / "film/4f14/definitief.mp4"
PREVIOUS = ROOT / "film/4f15/definitief.mp4"
MUSIC = ROOT / "film/4f13/reggae-instrumental.mp3"
GARDEN = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/sfx-garden.mp3")
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
ITALIC = "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf"
W, H = 1080, 1620
CUT = 25.875
MUSIC_FROM = 0.85 + CUT


def run(args: list[str]) -> None:
    try:
        subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except subprocess.CalledProcessError as error:
        tail = error.stderr.decode("utf-8", "replace").splitlines()[-20:]
        raise SystemExit("\n".join(tail)) from error


def trim_logo(height: int) -> Image.Image:
    image = Image.open(LOGO).convert("RGBA")
    image.putdata([
        (r, g, b, 0) if r > 244 and g > 244 and b > 244 else (r, g, b, a)
        for r, g, b, a in image.getdata()
    ])
    image = image.crop(image.getbbox())
    width = max(1, round(image.width * height / image.height))
    return image.resize((width, height), Image.Resampling.LANCZOS)


def text_size(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont) -> tuple[int, int]:
    box = draw.textbbox((0, 0), text, font=font)
    return box[2] - box[0], box[3] - box[1]


def paint(draw: ImageDraw.ImageDraw, text: str, xy: tuple[int, int], font: ImageFont.FreeTypeFont, fill: tuple[int, int, int, int]) -> None:
    x, y = xy
    for dx in (-3, 0, 3):
        for dy in (-3, 0, 3):
            if dx or dy:
                draw.text((x + dx, y + dy), text, font=font, fill=(0, 20, 12, 200))
    draw.text((x, y), text, font=font, fill=fill)


def icon(kind: str, color: str, size: int = 78) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)
    rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))
    fill = (*rgb, 255)
    stroke = max(4, size // 12)
    if kind == "cheff":
        pen.line((size * 0.28, size * 0.08, size * 0.28, size * 0.9), fill=fill, width=stroke)
        for tine in (0.16, 0.28, 0.40):
            pen.line((size * tine, size * 0.08, size * tine, size * 0.32), fill=fill, width=stroke - 1)
        pen.line((size * 0.66, size * 0.12, size * 0.66, size * 0.9), fill=fill, width=stroke)
        pen.polygon([
            (size * 0.52, size * 0.1), (size * 0.8, size * 0.1),
            (size * 0.72, size * 0.36), (size * 0.58, size * 0.36),
        ], fill=fill)
    elif kind == "designer":
        pen.ellipse((size * 0.08, size * 0.16, size * 0.9, size * 0.86), outline=fill, width=stroke)
        pen.ellipse((size * 0.62, size * 0.22, size * 0.9, size * 0.5), fill=fill)
        for cx, cy in ((0.28, 0.32), (0.30, 0.55), (0.48, 0.30)):
            pen.ellipse((size * cx, size * cy, size * cx + size * 0.14, size * cy + size * 0.14), fill=fill)
    else:
        pen.line((size * 0.5, size * 0.88, size * 0.5, size * 0.42), fill=fill, width=stroke)
        pen.pieslice((size * 0.12, size * 0.22, size * 0.55, size * 0.62), 200, 20, fill=fill)
        pen.pieslice((size * 0.42, size * 0.08, size * 0.88, size * 0.52), 200, 30, fill=fill)
    return image


def smooth(value: float) -> float:
    value = max(0.0, min(1.0, value))
    return value * value * (3 - 2 * value)


def blank() -> Image.Image:
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def centered(draw: ImageDraw.ImageDraw, text: str, y: int, font: ImageFont.FreeTypeFont, fill: tuple[int, int, int, int], box: dict) -> None:
    width, _ = text_size(draw, text, font)
    paint(draw, text, (box["x"] + (box["width"] - width) // 2, y), font, fill)


def layers(plan: dict) -> list[dict]:
    box = plan["box"]
    slogan = next(layer for layer in plan["layers"] if layer["id"] == "slogan")
    logo_layer = plan["layers"][0]
    categories = next(layer for layer in plan["layers"] if layer["id"] == "categories")
    website = next(layer for layer in plan["layers"] if layer["id"] == "website")
    name_font = ImageFont.truetype(FONT, 68)
    aside_font = ImageFont.truetype(ITALIC, 42)
    slogan_font = ImageFont.truetype(FONT, 58)
    line_font = ImageFont.truetype(FONT, 40)
    label_font = ImageFont.truetype(FONT, 34)
    site_font = ImageFont.truetype(FONT, 52)
    logo = trim_logo(168)
    bottom = box["y"] + box["height"] - 8
    site_y = bottom - 64
    cat_y = site_y - 150
    offer_y = cat_y - 58
    line_y = offer_y - 52
    slogan_y = line_y - 72
    name_y = slogan_y - 84
    logo_y = name_y - logo.height - 8

    base = blank()
    pixels = base.load()
    ramp_top = logo_y - 190
    ramp_full = logo_y + 30
    for y in range(max(0, ramp_top), H):
        alpha = 132 if y >= ramp_full else int(132 * smooth((y - ramp_top) / max(1, ramp_full - ramp_top)))
        for x in range(W):
            pixels[x, y] = (4, 36, 24, alpha)
    pen = ImageDraw.Draw(base)
    base.alpha_composite(logo, ((W - logo.width) // 2, logo_y))
    centered(pen, logo_layer["text"], name_y, name_font, (255, 255, 255, 255), {"x": 0, "width": W, "y": 0, "height": H})

    slogan_image = blank()
    slogan_pen = ImageDraw.Draw(slogan_image)
    aside = slogan.get("aside") or ""
    aside_w, _ = text_size(slogan_pen, aside, aside_font)
    word_w, _ = text_size(slogan_pen, slogan["text"], slogan_font)
    gap = 16
    line_x = (W - (aside_w + gap + word_w)) // 2
    paint(slogan_pen, aside, (line_x, slogan_y + 14), aside_font, (138, 240, 180, 255))
    paint(slogan_pen, slogan["text"], (line_x + aside_w + gap, slogan_y), slogan_font, (255, 255, 255, 255))

    support_image = blank()
    centered(ImageDraw.Draw(support_image), slogan.get("support") or "", line_y, line_font, (255, 255, 255, 255), {"x": 48, "width": W - 96, "y": 0, "height": H})
    offer_image = blank()
    centered(ImageDraw.Draw(offer_image), slogan.get("offer") or "", offer_y, line_font, (255, 255, 255, 255), {"x": 48, "width": W - 96, "y": 0, "height": H})

    categories_image = blank()
    cat_pen = ImageDraw.Draw(categories_image)
    cells = []
    for item in plan["categories"]:
        mark = icon(item["id"], item["color"])
        label_w, _ = text_size(cat_pen, item["label"], label_font)
        cells.append((mark, item["label"], max(mark.width, label_w)))
    total = sum(cell[2] for cell in cells) + 48 * (len(cells) - 1)
    cursor = (W - total) // 2
    for mark, label, width in cells:
        categories_image.alpha_composite(mark, (cursor + (width - mark.width) // 2, cat_y))
        label_w, _ = text_size(cat_pen, label, label_font)
        paint(cat_pen, label, (cursor + (width - label_w) // 2, cat_y + 84), label_font, (255, 255, 255, 255))
        cursor += width + 48

    website_image = blank()
    centered(ImageDraw.Draw(website_image), website["text"], site_y, site_font, (255, 255, 255, 255), {"x": 48, "width": W - 96, "y": 0, "height": H})
    fade = slogan["fade"]
    return [
        {"id": "logo", "start": logo_layer["start"], "fade": logo_layer["fade"], "image": base},
        {"id": "slogan", "start": slogan["start"], "fade": fade, "image": slogan_image},
        {"id": "line", "start": slogan["start"] + slogan.get("supportDelay", 0.45), "fade": fade, "image": support_image},
        {"id": "offer", "start": slogan["start"] + slogan.get("offerDelay", 0.95), "fade": fade, "image": offer_image},
        {"id": "categories", "start": categories["start"], "fade": categories["fade"], "image": categories_image},
        {"id": "website", "start": website["start"], "fade": website["fade"], "image": website_image},
    ]


def main() -> None:
    plan = json.loads(Path(sys.argv[1]).read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    parts = OUT / "parts"
    parts.mkdir(exist_ok=True)
    drawn = layers(plan)
    for layer in drawn:
        layer["image"].save(parts / f"{layer['id']}.png")
    movement = float(plan["movementSeconds"])
    run(["ffmpeg", "-y", "-ss", f"{max(0, movement - 0.04):.3f}", "-i", str(GROUP), "-frames:v", "1", str(parts / "hold.jpg")])
    hold = Image.open(parts / "hold.jpg").convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    preview = hold.convert("RGBA")
    for layer in drawn:
        preview.alpha_composite(layer["image"])
    preview.convert("RGB").save(parts / "preview.jpg", quality=92)
    if "--preview" in sys.argv:
        print(parts / "preview.jpg")
        return
    run([
        "ffmpeg", "-y", "-i", str(GROUP), "-t", f"{movement:.3f}", "-an",
        "-vf", "fps=24,scale=1080:1620:flags=lanczos,format=yuv420p",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        str(parts / "motion.mp4"),
    ])
    motion = float(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(parts / "motion.mp4"),
    ], text=True).strip())
    pad = max(0.1, plan["duration"] - motion)
    run([
        "ffmpeg", "-y", "-i", str(parts / "motion.mp4"),
        "-vf", f"tpad=stop_mode=clone:stop_duration={pad:.3f}",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-an",
        str(parts / "held.mp4"),
    ])
    graph = []
    current = "0:v"
    cmd = ["ffmpeg", "-y", "-i", str(parts / "held.mp4")]
    for index, layer in enumerate(drawn, start=1):
        cmd += ["-loop", "1", "-i", str(parts / f"{layer['id']}.png")]
        tag = f"l{index}"
        out = f"v{index}"
        start = layer["start"]
        fade = layer["fade"]
        graph.append(f"[{index}:v]format=rgba,fade=t=in:st={start}:d={fade}:alpha=1[{tag}]")
        rise = f"12*(1-min(1\\,max(0\\,(t-{start})/{fade})))"
        graph.append(f"[{current}][{tag}]overlay=0:{rise}:enable='gte(t\\,{start})'[{out}]")
        current = out
    cmd += [
        "-filter_complex", ";".join(graph), "-map", f"[{current}]",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-an",
        "-t", f"{plan['duration']:.3f}", str(parts / "close-picture.mp4"),
    ]
    run(cmd)
    fade_at = plan["duration"] - plan["musicFade"]
    # The track ends before this close does. The last groove is crossed into itself, then fades out.
    run([
        "ffmpeg", "-y", "-i", str(MUSIC), "-stream_loop", "-1", "-i", str(GARDEN),
        "-filter_complex",
        f"[0:a]atrim={MUSIC_FROM:.3f}:34.2,asetpts=PTS-STARTPTS[main];"
        f"[0:a]atrim=31.2:34.6,asetpts=PTS-STARTPTS[tail];"
        f"[main][tail]acrossfade=d=0.8:c1=tri:c2=tri,atrim=0:{plan['duration']:.3f},volume=0.8,afade=t=out:st={fade_at:.3f}:d={plan['musicFade']:.3f}[mus];"
        f"[1:a]atrim=0:{plan['duration']:.3f},asetpts=PTS-STARTPTS,volume=0.35,afade=t=out:st={fade_at:.3f}:d={plan['musicFade']:.3f}[amb];"
        "[mus][amb]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95,aresample=48000[a]",
        "-map", "[a]", "-c:a", "aac", "-b:a", "192k", str(parts / "close-audio.m4a"),
    ])
    run([
        "ffmpeg", "-y", "-i", str(parts / "close-picture.mp4"), "-i", str(parts / "close-audio.m4a"),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
        "-movflags", "+faststart", str(parts / "close.mp4"),
    ])
    run([
        "ffmpeg", "-y", "-i", str(PREFIX_SRC), "-t", f"{CUT:.3f}",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(parts / "prefix.mp4"),
    ])
    run([
        "ffmpeg", "-y", "-i", str(parts / "prefix.mp4"), "-i", str(parts / "close.mp4"),
        "-filter_complex", "[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]",
        "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
        "-c:a", "aac", "-b:a", "192k", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(OUT / "definitief.mp4"),
    ])
    review = OUT / "beoordeling"
    review.mkdir(exist_ok=True)
    total = float(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(OUT / "definitief.mp4"),
    ], text=True).strip())
    for src, start, dest in (
        (OUT / "definitief.mp4", max(0, total - 12), review / "laatste-12.mp4"),
        (OUT / "definitief.mp4", CUT, review / "afsluiting-nieuw.mp4"),
        (PREVIOUS, CUT, review / "afsluiting-oud.mp4"),
    ):
        run([
            "ffmpeg", "-y", "-i", str(src), "-ss", f"{start:.3f}",
            "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-c:a", "aac", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", str(dest),
        ])
    print(json.dumps({"total": round(total, 3), "closeFrom": CUT, "movement": movement}))


if __name__ == "__main__":
    main()
