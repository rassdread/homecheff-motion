"""4F.19. Studio credit on the clean 4F.17 film, top left. Leaves 4F.17 and 4F.18 untouched."""
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9")
SRC = ROOT / "film/4f17/definitief.mp4"
OUT = ROOT / "film/4f19"
MARK_SRC = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/public/homecheff-globe-man.png")
REGULAR = "/System/Library/Fonts/Supplemental/Arial.ttf"
BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
LEAD = "Gemaakt met"
EMPHASIS = "HomeCheff Studio"
W, H = 1080, 1620
X, Y = round(W * 0.05), round(H * 0.05)
FADE_IN = 0.55
FADE_OUT_START = 28.625
FADE_OUT = 0.50
LOGO_AT = 29.125


def run(args: list[str]) -> None:
    try:
        subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except subprocess.CalledProcessError as error:
        tail = error.stderr.decode("utf-8", "replace").splitlines()[-20:]
        raise SystemExit("\n".join(tail)) from error


def mark(height: int) -> Image.Image:
    image = Image.open(MARK_SRC).convert("RGBA")
    width, tall = image.size
    pixels = image.load()
    seen = bytearray(width * tall)
    stack = [(x, 0) for x in range(width)] + [(x, tall - 1) for x in range(width)]
    stack += [(0, y) for y in range(tall)] + [(width - 1, y) for y in range(tall)]
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= width or y >= tall:
            continue
        index = y * width + x
        if seen[index]:
            continue
        seen[index] = 1
        red, green, blue, _alpha = pixels[x, y]
        if min(red, green, blue) <= 232:
            continue
        pixels[x, y] = (red, green, blue, 0)
        stack.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    image = image.crop(image.getbbox())
    image.thumbnail((height, height), Image.Resampling.LANCZOS)
    return image


def pill() -> Image.Image:
    glyph = mark(64)
    lead = ImageFont.truetype(REGULAR, 28)
    emphasis = ImageFont.truetype(BOLD, 36)
    probe = ImageDraw.Draw(Image.new("RGBA", (4, 4)))
    lead_w, lead_h = probe.textbbox((0, 0), LEAD, font=lead)[2:]
    emphasis_w, emphasis_h = probe.textbbox((0, 0), EMPHASIS, font=emphasis)[2:]
    pad, gap = 16, 12
    text_w = lead_w + 10 + emphasis_w
    width = pad + glyph.width + gap + text_w + pad
    height = max(glyph.height, emphasis_h) + 18
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)
    pen.rounded_rectangle((0, 0, width - 1, height - 1), radius=height // 2, fill=(4, 20, 40, 176), outline=(255, 255, 255, 50), width=1)
    image.alpha_composite(glyph, (pad, (height - glyph.height) // 2))
    text_x = pad + glyph.width + gap
    pen.text((text_x, (height - lead_h) // 2 - 1), LEAD, font=lead, fill=(255, 255, 255, 230))
    pen.text((text_x + lead_w + 10, (height - emphasis_h) // 2 - 2), EMPHASIS, font=emphasis, fill=(255, 255, 255, 255))
    return image


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    review = OUT / "beoordeling"
    review.mkdir(exist_ok=True)
    badge = pill()
    badge.save(OUT / "pill.png")
    plate = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    plate.alpha_composite(badge, (X, Y))
    plate.save(OUT / "credit.png")
    print({"pill": badge.size, "at": [X, Y]})
    if "--preview" in __import__("sys").argv:
        for second in (2.0, 8.0, 23.5, 27.2):
            run(["ffmpeg", "-y", "-ss", str(second), "-i", str(SRC), "-frames:v", "1", str(review / f"src-{second}.jpg")])
            frame = Image.open(review / f"src-{second}.jpg").convert("RGBA").resize((W, H))
            frame.alpha_composite(plate)
            frame.convert("RGB").save(review / f"preview-{second}.jpg", quality=90)
        print(review / "preview-8.0.jpg")
        return
    duration = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(SRC),
    ], text=True).strip()
    run([
        "ffmpeg", "-y", "-i", str(SRC), "-loop", "1", "-t", f"{LOGO_AT}", "-i", str(OUT / "credit.png"),
        "-filter_complex",
        f"[1:v]format=rgba,fade=t=in:st=0:d={FADE_IN}:alpha=1,fade=t=out:st={FADE_OUT_START}:d={FADE_OUT}:alpha=1[p];"
        f"[0:v][p]overlay=0:0:enable='lt(t\\,{LOGO_AT})',format=yuv420p[v]",
        "-map", "[v]", "-map", "0:a", "-t", duration,
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "copy", "-movflags", "+faststart", str(OUT / "definitief.mp4"),
    ])
    for second, name in (
        (2.0, "rasta"),
        (8.0, "cheff"),
        (23.5, "sergio"),
        (27.2, "dans"),
        (29.0, "overgang"),
        (33.8, "eind"),
    ):
        run(["ffmpeg", "-y", "-ss", str(second), "-i", str(OUT / "definitief.mp4"), "-frames:v", "1", str(review / f"{name}.jpg")])
    run(["ffmpeg", "-y", "-ss", "8", "-i", str(ROOT / "film/4f18/definitief.mp4"), "-frames:v", "1", str(review / "oud-cheff.jpg")])
    total = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(OUT / "definitief.mp4"),
    ], text=True).strip()
    print(total)


if __name__ == "__main__":
    main()
