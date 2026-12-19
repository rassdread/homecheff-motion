"""4F.17 ending. Same film as 4F.16, with the mark beside the name in the sky."""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9")
OUT = ROOT / "film/4f17"
SOURCE = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/public/homecheff-globe-man.png")
SMALL = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/public/brand/homecheff-mark.png")
GROUP = ROOT / "film/4f14/recolor/group-dance.mp4"
PREFIX_SRC = ROOT / "film/4f14/definitief.mp4"
PREVIOUS = ROOT / "film/4f16/definitief.mp4"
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


def edge_transparent(path: Path) -> Image.Image:
    """Drop only the backdrop that touches the canvas edge. The white coat stays."""
    image = Image.open(path).convert("RGBA")
    width, height = image.size
    pixels = image.load()
    seen = bytearray(width * height)
    stack = [(x, 0) for x in range(width)] + [(x, height - 1) for x in range(width)]
    stack += [(0, y) for y in range(height)] + [(width - 1, y) for y in range(height)]
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= width or y >= height:
            continue
        index = y * width + x
        if seen[index]:
            continue
        seen[index] = 1
        red, green, blue, _alpha = pixels[x, y]
        if red <= 232 or green <= 232 or blue <= 232:
            continue
        pixels[x, y] = (red, green, blue, 0)
        stack.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    image = image.crop(image.getbbox())
    width, height = image.size
    pixels = image.load()
    for y in range(int(height * 0.9), height):
        for x in range(width):
            red, green, blue, alpha = pixels[x, y]
            if alpha and min(red, green, blue) > 150 and max(red, green, blue) - min(red, green, blue) < 55:
                pixels[x, y] = (red, green, blue, 0)
    return image.crop(image.getbbox())


def official_mark(height: int) -> Image.Image:
    image = edge_transparent(SOURCE)
    width = max(1, round(image.width * height / image.height))
    return image.resize((width, height), Image.Resampling.LANCZOS)


def exported_mark() -> Image.Image:
    """The 4F.16 mark: 192px file, every near-white pixel removed, drawn at 168px."""
    image = Image.open(SMALL).convert("RGBA")
    image.putdata([
        (red, green, blue, 0) if red > 244 and green > 244 and blue > 244 else (red, green, blue, alpha)
        for red, green, blue, alpha in image.getdata()
    ])
    image = image.crop(image.getbbox())
    width = max(1, round(image.width * 168 / image.height))
    return image.resize((width, 168), Image.Resampling.LANCZOS)


def text_size(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont) -> tuple[int, int]:
    box = draw.textbbox((0, 0), text, font=font)
    return box[2] - box[0], box[3] - box[1]


def paint(draw: ImageDraw.ImageDraw, text: str, xy: tuple[int, int], font: ImageFont.FreeTypeFont, fill: tuple[int, int, int, int]) -> None:
    x, y = xy
    for dx in (-3, 0, 3):
        for dy in (-3, 0, 3):
            if dx or dy:
                draw.text((x + dx, y + dy), text, font=font, fill=(0, 20, 12, 210))
    draw.text((x, y), text, font=font, fill=fill)


def icon(kind: str, color: str, size: int = 78) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)
    rgb = tuple(int(color[index:index + 2], 16) for index in (1, 3, 5))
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


def centered(draw: ImageDraw.ImageDraw, text: str, y: int, font: ImageFont.FreeTypeFont, fill: tuple[int, int, int, int]) -> None:
    width, _height = text_size(draw, text, font)
    paint(draw, text, ((W - width) // 2, y), font, fill)


def save_logo_compare(mark: Image.Image, review: Path) -> None:
    review.mkdir(parents=True, exist_ok=True)
    source = edge_transparent(SOURCE)
    source.save(review / "logo-bron.png")
    old = exported_mark()
    dark = Image.new("RGBA", old.size, (18, 32, 28, 255))
    dark.alpha_composite(old)
    dark.convert("RGB").save(review / "logo-nu.png")
    sky = Image.new("RGBA", mark.size, (150, 198, 242, 255))
    sky.alpha_composite(mark)
    sky.convert("RGB").save(review / "logo-nieuw.png")


def layers(plan: dict) -> list[dict]:
    slogan = next(layer for layer in plan["layers"] if layer["id"] == "slogan")
    logo_layer = plan["layers"][0]
    categories = next(layer for layer in plan["layers"] if layer["id"] == "categories")
    website = next(layer for layer in plan["layers"] if layer["id"] == "website")
    lock = plan["logoLockup"]
    aside_font = ImageFont.truetype(ITALIC, 42)
    slogan_font = ImageFont.truetype(FONT, 58)
    line_font = ImageFont.truetype(FONT, 40)
    label_font = ImageFont.truetype(FONT, 34)
    site_font = ImageFont.truetype(FONT, 52)
    mark = official_mark(int(lock["maxMarkHeight"]))
    name_size = 56
    name_font = ImageFont.truetype(FONT, name_size)
    probe = ImageDraw.Draw(blank())
    while name_size > 40:
        name_font = ImageFont.truetype(FONT, name_size)
        name_w, _name_h = text_size(probe, logo_layer["text"], name_font)
        if mark.width + 18 + name_w <= lock["width"]:
            break
        name_size -= 2
    name_w, name_h = text_size(probe, logo_layer["text"], name_font)
    pair_w = mark.width + 18 + name_w
    pair_x = lock["x"] + (lock["width"] - pair_w) // 2
    name_y = lock["y"] + (mark.height - name_h) // 2 - 4

    logo_image = blank()
    logo_image.alpha_composite(mark, (pair_x, lock["y"]))
    paint(ImageDraw.Draw(logo_image), logo_layer["text"], (pair_x + mark.width + 18, name_y), name_font, (255, 255, 255, 255))

    site_y = 1356
    cat_y = 1204
    offer_y = 1136
    line_y = 1064
    slogan_y = 984

    slogan_image = blank()
    pixels = slogan_image.load()
    ramp_top = slogan_y - 150
    ramp_full = slogan_y - 20
    for y in range(max(0, ramp_top), H):
        alpha = 128 if y >= ramp_full else int(128 * smooth((y - ramp_top) / max(1, ramp_full - ramp_top)))
        for x in range(W):
            pixels[x, y] = (4, 36, 24, alpha)
    slogan_pen = ImageDraw.Draw(slogan_image)
    aside = slogan.get("aside") or ""
    aside_w, _aside_h = text_size(slogan_pen, aside, aside_font)
    word_w, _word_h = text_size(slogan_pen, slogan["text"], slogan_font)
    line_x = (W - (aside_w + 16 + word_w)) // 2
    paint(slogan_pen, aside, (line_x, slogan_y + 14), aside_font, (138, 240, 180, 255))
    paint(slogan_pen, slogan["text"], (line_x + aside_w + 16, slogan_y), slogan_font, (255, 255, 255, 255))

    support_image = blank()
    centered(ImageDraw.Draw(support_image), slogan.get("support") or "", line_y, line_font, (255, 255, 255, 255))
    offer_image = blank()
    centered(ImageDraw.Draw(offer_image), slogan.get("offer") or "", offer_y, line_font, (255, 255, 255, 255))

    categories_image = blank()
    cat_pen = ImageDraw.Draw(categories_image)
    cells = []
    for item in plan["categories"]:
        glyph = icon(item["id"], item["color"])
        label_w, _label_h = text_size(cat_pen, item["label"], label_font)
        cells.append((glyph, item["label"], max(glyph.width, label_w)))
    total = sum(cell[2] for cell in cells) + 48 * (len(cells) - 1)
    cursor = (W - total) // 2
    for glyph, label, width in cells:
        categories_image.alpha_composite(glyph, (cursor + (width - glyph.width) // 2, cat_y))
        label_w, _label_h = text_size(cat_pen, label, label_font)
        paint(cat_pen, label, (cursor + (width - label_w) // 2, cat_y + 84), label_font, (255, 255, 255, 255))
        cursor += width + 48

    website_image = blank()
    centered(ImageDraw.Draw(website_image), website["text"], site_y, site_font, (255, 255, 255, 255))
    fade = slogan["fade"]
    return [
        {"id": "logo", "start": logo_layer["start"], "fade": logo_layer["fade"], "image": logo_image},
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
    review = OUT / "beoordeling"
    drawn = layers(plan)
    mark_height = int(plan["logoLockup"]["maxMarkHeight"])
    save_logo_compare(official_mark(mark_height), review)
    for layer in drawn:
        layer["image"].save(parts / f"{layer['id']}.png")
    movement = float(plan["movementSeconds"])
    run(["ffmpeg", "-y", "-ss", f"{max(0, movement - 0.04):.3f}", "-i", str(GROUP), "-frames:v", "1", str(parts / "hold.jpg")])
    hold = Image.open(parts / "hold.jpg").convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    preview = hold.convert("RGBA")
    for layer in drawn:
        preview.alpha_composite(layer["image"])
    preview.convert("RGB").save(parts / "preview.jpg", quality=92)
    preview.convert("RGB").save(review / "eindframe.jpg", quality=92)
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
    print(json.dumps({"total": round(total, 3), "closeFrom": CUT, "movement": movement, "mark": mark_height}))


if __name__ == "__main__":
    main()
