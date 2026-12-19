"""4F.15 brand close on the group shot. Leaves 4F.14 untouched."""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9")
OUT = ROOT / "film/4f15"
LOGO = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/public/brand/homecheff-mark.png")
GROUP = ROOT / "film/4f14/recolor/group-dance.mp4"
PREFIX_SRC = ROOT / "film/4f14/definitief.mp4"
MUSIC = ROOT / "film/4f13/reggae-instrumental.mp3"
GARDEN = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/sfx-garden.mp3")
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
ITALIC = "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf"
W, H = 1080, 1620
HOLD_AT = 0.8
CLOSE_FOR = 4.8
CUT = 25.875
MUSIC_FROM = 0.85 + CUT


def run(args: list[str]) -> None:
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def load_plan() -> dict:
    return json.loads(Path(sys.argv[1]).read_text())


def trim_logo(height: int) -> Image.Image:
    image = Image.open(LOGO).convert("RGBA")
    pixels = [
        (r, g, b, 0) if r > 244 and g > 244 and b > 244 else (r, g, b, a)
        for r, g, b, a in image.getdata()
    ]
    image.putdata(pixels)
    image = image.crop(image.getbbox())
    width = max(1, round(image.width * height / image.height))
    return image.resize((width, height), Image.Resampling.LANCZOS)


def text_size(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont) -> tuple[int, int]:
    box = draw.textbbox((0, 0), text, font=font)
    return box[2] - box[0], box[3] - box[1]


def paint(draw: ImageDraw.ImageDraw, text: str, xy: tuple[int, int], font: ImageFont.FreeTypeFont, fill: tuple[int, int, int, int]) -> None:
    x, y = xy
    for dx in (-2, 0, 2):
        for dy in (-2, 0, 2):
            if dx or dy:
                draw.text((x + dx, y + dy), text, font=font, fill=(0, 0, 0, 180))
    draw.text((x, y), text, font=font, fill=fill)


def icon(kind: str, color: str) -> Image.Image:
    size = 54
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)
    rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))
    fill = (*rgb, 255)
    width = 4
    if kind == "cheff":
        pen.line((16, 6, 16, 48), fill=fill, width=width)
        pen.line((10, 6, 10, 18), fill=fill, width=3)
        pen.line((16, 6, 16, 18), fill=fill, width=3)
        pen.line((22, 6, 22, 18), fill=fill, width=3)
        pen.line((34, 8, 34, 48), fill=fill, width=width)
        pen.polygon([(28, 8), (40, 8), (36, 22), (32, 22)], fill=fill)
    elif kind == "designer":
        pen.ellipse((6, 10, 48, 46), outline=fill, width=width)
        pen.ellipse((34, 16, 48, 30), fill=fill)
        for center in ((16, 20), (18, 32), (28, 18)):
            pen.ellipse((center[0], center[1], center[0] + 7, center[1] + 7), fill=fill)
    else:
        pen.line((27, 46, 27, 22), fill=fill, width=width)
        pen.pieslice((8, 14, 30, 34), 200, 20, fill=fill)
        pen.pieslice((24, 8, 46, 30), 200, 30, fill=fill)
    return image


def layers(plan: dict) -> list[tuple[dict, Image.Image]]:
    box = plan["box"]
    logo = trim_logo(108)
    name_font = ImageFont.truetype(FONT, 54)
    aside_font = ImageFont.truetype(ITALIC, 32)
    slogan_font = ImageFont.truetype(FONT, 44)
    line_font = ImageFont.truetype(FONT, 28)
    label_font = ImageFont.truetype(FONT, 24)
    site_font = ImageFont.truetype(FONT, 30)
    measure_probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    name = plan["layers"][0]["text"]
    name_w, _ = text_size(measure_probe, name, name_font)
    content_top = box["y"] + 36
    content_bottom = content_top + logo.height + 8 + 58 + 78 + 56 + 108 + 46
    base = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pixels = base.load()
    y0 = content_top - 28
    y1 = min(box["y"] + box["height"], content_bottom + 18)
    for y in range(max(0, y0), y1):
        if y < content_top:
            along = (y - y0) / max(1, content_top - y0)
        elif y > content_bottom - 24:
            along = max(0, (y1 - y) / max(1, y1 - (content_bottom - 24)))
        else:
            along = 1
        for x in range(box["x"], box["x"] + box["width"]):
            edge = min(x - box["x"], box["x"] + box["width"] - 1 - x, 56) / 56
            pixels[x, y] = (6, 28, 18, int(148 * along * edge))
    measure = ImageDraw.Draw(base)
    mark_x = box["x"] + (box["width"] - logo.width) // 2
    base.alpha_composite(logo, (mark_x, content_top))
    paint(measure, name, (box["x"] + (box["width"] - name_w) // 2, content_top + logo.height + 2), name_font, (255, 255, 255, 255))
    row_y = content_top + logo.height + 58

    slogan = next(layer for layer in plan["layers"] if layer["id"] == "slogan")
    aside = slogan.get("aside") or ""
    aside_w, _ = text_size(measure, aside, aside_font)
    slogan_w, _ = text_size(measure, slogan["text"], slogan_font)
    gap = 14
    line_w = aside_w + gap + slogan_w
    line_x = box["x"] + (box["width"] - line_w) // 2
    line_y = row_y + 86
    slogan_image = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    slogan_pen = ImageDraw.Draw(slogan_image)
    paint(slogan_pen, aside, (line_x, line_y + 10), aside_font, (138, 240, 180, 255))
    paint(slogan_pen, slogan["text"], (line_x + aside_w + gap, line_y), slogan_font, (255, 255, 255, 255))
    support = slogan.get("support") or ""
    support_w, _ = text_size(slogan_pen, support, line_font)
    paint(slogan_pen, support, (box["x"] + (box["width"] - support_w) // 2, line_y + 62), line_font, (255, 255, 255, 255))

    categories = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    cat_pen = ImageDraw.Draw(categories)
    icons = [(item["id"], item["label"], item["color"]) for item in plan["categories"]]
    cells = []
    for kind, label, color in icons:
        mark = icon(kind, color)
        label_w, _ = text_size(cat_pen, label, label_font)
        cells.append((mark, label, max(mark.width, label_w)))
    total = sum(cell[2] for cell in cells) + 56 * (len(cells) - 1)
    cursor = box["x"] + (box["width"] - total) // 2
    cat_y = line_y + 118
    for mark, label, width in cells:
        categories.alpha_composite(mark, (cursor + (width - mark.width) // 2, cat_y))
        label_w, _ = text_size(cat_pen, label, label_font)
        paint(cat_pen, label, (cursor + (width - label_w) // 2, cat_y + 58), label_font, (255, 255, 255, 255))
        cursor += width + 56

    website = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    site_pen = ImageDraw.Draw(website)
    site = next(layer for layer in plan["layers"] if layer["id"] == "website")["text"]
    site_w, _ = text_size(site_pen, site, site_font)
    paint(site_pen, site, (box["x"] + (box["width"] - site_w) // 2, cat_y + 112), site_font, (255, 255, 255, 255))
    return [
        (plan["layers"][0], base),
        (slogan, slogan_image),
        (next(layer for layer in plan["layers"] if layer["id"] == "categories"), categories),
        (next(layer for layer in plan["layers"] if layer["id"] == "website"), website),
    ]


def main() -> None:
    plan = load_plan()
    OUT.mkdir(parents=True, exist_ok=True)
    parts = OUT / "parts"
    parts.mkdir(exist_ok=True)
    drawn = layers(plan)
    for layer, image in drawn:
        image.save(parts / f"{layer['id']}.png")
    run(["ffmpeg", "-y", "-ss", str(HOLD_AT), "-i", str(GROUP), "-frames:v", "1", str(parts / "hold.jpg")])
    hold = Image.open(parts / "hold.jpg").convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    preview = hold.convert("RGBA")
    for _, image in drawn:
        preview.alpha_composite(image)
    preview.convert("RGB").save(parts / "preview.jpg", quality=92)
    if "--preview" in sys.argv:
        print(parts / "preview.jpg")
        return
    run([
        "ffmpeg", "-y", "-i", str(GROUP), "-t", str(HOLD_AT), "-an",
        "-vf", "fps=24,scale=1080:1620:flags=lanczos,format=yuv420p",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        str(parts / "motion.mp4"),
    ])
    motion = float(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(parts / "motion.mp4"),
    ], text=True).strip())
    pad = max(0.1, CLOSE_FOR - motion)
    run([
        "ffmpeg", "-y", "-i", str(parts / "motion.mp4"),
        "-vf", f"tpad=stop_mode=clone:stop_duration={pad:.3f}",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-an",
        str(parts / "held.mp4"),
    ])
    graph = []
    current = "0:v"
    cmd = ["ffmpeg", "-y", "-i", str(parts / "held.mp4")]
    for index, (layer, _) in enumerate(drawn, start=1):
        cmd += ["-loop", "1", "-i", str(parts / f"{layer['id']}.png")]
        tag = f"l{index}"
        out = f"v{index}"
        start = layer["start"]
        fade = layer["fade"]
        graph.append(f"[{index}:v]format=rgba,fade=t=in:st={start}:d={fade}:alpha=1[{tag}]")
        rise = f"16*(1-min(1\\,max(0\\,(t-{start})/{fade})))"
        graph.append(f"[{current}][{tag}]overlay=0:{rise}:enable='gte(t\\,{start})'[{out}]")
        current = out
    cmd += [
        "-filter_complex", ";".join(graph), "-map", f"[{current}]",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-an",
        "-t", f"{CLOSE_FOR:.3f}", str(parts / "close-picture.mp4"),
    ]
    run(cmd)
    fade_at = CLOSE_FOR - plan["musicFade"]
    run([
        "ffmpeg", "-y", "-i", str(MUSIC), "-stream_loop", "-1", "-i", str(GARDEN),
        "-filter_complex",
        f"[0:a]atrim={MUSIC_FROM:.3f}:{MUSIC_FROM + CLOSE_FOR:.3f},asetpts=PTS-STARTPTS,volume=0.8,afade=t=out:st={fade_at:.3f}:d={plan['musicFade']:.3f}[mus];"
        f"[1:a]atrim=0:{CLOSE_FOR:.3f},asetpts=PTS-STARTPTS,volume=0.35,afade=t=out:st={fade_at:.3f}:d={plan['musicFade']:.3f}[amb];"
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
    run([
        "ffmpeg", "-y", "-i", str(OUT / "definitief.mp4"), "-ss", f"{max(0, total - 8):.3f}",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-c:a", "aac", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(review / "laatste-8.mp4"),
    ])
    run([
        "ffmpeg", "-y", "-i", str(OUT / "definitief.mp4"), "-ss", f"{CUT:.3f}",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-c:a", "aac", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(review / "afsluiting-nieuw.mp4"),
    ])
    run([
        "ffmpeg", "-y", "-i", str(PREFIX_SRC), "-ss", f"{CUT:.3f}",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-c:a", "aac", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(review / "afsluiting-oud.mp4"),
    ])
    print(json.dumps({"total": round(total, 3), "closeFrom": CUT}))


if __name__ == "__main__":
    main()
