#!/usr/bin/env python3
"""Outlined Studio credit without a black plate or a white logo square."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
LOCKUP = ROOT / "public/studio/official-series-outro/logo-lockup.png"
MARK_OUT = ROOT / "public/studio/official-series-outro/mark-transparent.png"
OUT = ROOT / "public/studio/official-series-outro/credit-outline.png"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def transparent_mark() -> Image.Image:
    lockup = Image.open(LOCKUP).convert("RGBA")
    # Official lockup keeps the chef mark on the left, separate from the wordmark.
    mark = lockup.crop((8, 8, 83, 127))
    MARK_OUT.parent.mkdir(parents=True, exist_ok=True)
    mark.save(MARK_OUT)
    return mark


def main() -> None:
    mark = transparent_mark()
    mark.thumbnail((54, 54), Image.Resampling.LANCZOS)
    font = ImageFont.truetype(FONT, 28)
    text = "Gemaakt met HomeCheff Studio"
    canvas = Image.new("RGBA", (520, 64), (0, 0, 0, 0))
    canvas.alpha_composite(mark, (0, 5))
    draw = ImageDraw.Draw(canvas)
    x, y = 62, 16
    for dx in range(-2, 3):
        for dy in range(-2, 3):
            if dx or dy:
                draw.text((x + dx, y + dy), text, font=font, fill=(0, 0, 0, 200))
    draw.text((x + 2, y + 2), text, font=font, fill=(0, 0, 0, 110))
    draw.text((x, y), text, font=font, fill=(255, 255, 255, 255))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(OUT)
    print(OUT)


if __name__ == "__main__":
    main()
