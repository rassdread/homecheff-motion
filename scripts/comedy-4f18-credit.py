"""4F.18. Burns the studio credit onto 4F.17. Leaves 4F.17 untouched."""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9")
SRC = ROOT / "film/4f17/definitief.mp4"
OUT = ROOT / "film/4f18"
MARK_SRC = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/public/homecheff-globe-man.png")
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
TEXT = "Gemaakt met HomeCheff Studio"
W, H = 1080, 1620
# Matches planStudioCredit for 1080×1620: right inset 12%, above the subtitle reserve.
X, Y = 486, 1268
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
    glyph = mark(48)
    font = ImageFont.truetype(FONT, 26)
    probe = ImageDraw.Draw(Image.new("RGBA", (4, 4)))
    text_w, text_h = probe.textbbox((0, 0), TEXT, font=font)[2:]
    pad, gap = 14, 8
    width = pad + glyph.width + gap + text_w + pad
    height = max(glyph.height, text_h) + pad
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)
    pen.rounded_rectangle((0, 0, width - 1, height - 1), radius=height // 2, fill=(4, 20, 40, 190), outline=(255, 255, 255, 64), width=2)
    image.alpha_composite(glyph, (pad, (height - glyph.height) // 2))
    pen.text((pad + glyph.width + gap, (height - text_h) // 2 - 1), TEXT, font=font, fill=(255, 255, 255, 245))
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
    if "--preview" in sys.argv:
        for second in (1.2, 8, 19.2, 23.5, 27.2):
            run(["ffmpeg", "-y", "-ss", str(second), "-i", str(SRC), "-frames:v", "1", str(review / f"src-{second}.jpg")])
            frame = Image.open(review / f"src-{second}.jpg").convert("RGBA").resize((W, H))
            frame.alpha_composite(plate)
            frame.convert("RGB").save(review / f"preview-{second}.jpg", quality=90)
        print(review / "preview-8.jpg")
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
    total = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(OUT / "definitief.mp4"),
    ], text=True).strip()
    for start, dest, length in (
        (0, review / "eerste-5.mp4", "5"),
        (max(0, float(total) - 12), review / "laatste-12.mp4", None),
    ):
        args = ["ffmpeg", "-y", "-i", str(OUT / "definitief.mp4"), "-ss", f"{start:.3f}"]
        if length:
            args += ["-t", length]
        args += ["-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-c:a", "aac", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dest)]
        run(args)
    run(["ffmpeg", "-y", "-ss", "2", "-i", str(OUT / "definitief.mp4"), "-frames:v", "1", str(review / "met-vermelding.jpg")])
    run(["ffmpeg", "-y", "-ss", "33.8", "-i", str(OUT / "definitief.mp4"), "-frames:v", "1", str(review / "eindframe.jpg")])
    print(total)


if __name__ == "__main__":
    main()
