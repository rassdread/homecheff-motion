#!/usr/bin/env python3
"""Shared HomeCheff Studio credit badge for preview plates and burned exports."""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
MARK = ROOT / "public/homecheff-globe-man.png"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
CREDIT_TEXT = "Gemaakt met HomeCheff Studio"
BADGE_PATH = ROOT / "public/studio-credit-badge.png"


def globe(height: int) -> Image.Image:
    image = Image.open(MARK).convert("RGBA")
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


def credit_badge() -> Image.Image:
    glyph = globe(36)
    font = ImageFont.truetype(FONT, 24)
    probe = ImageDraw.Draw(Image.new("RGBA", (4, 4)))
    text_w, text_h = probe.textbbox((0, 0), CREDIT_TEXT, font=font)[2:]
    pad, gap = 12, 8
    width = pad + glyph.width + gap + text_w + pad
    height = max(glyph.height, text_h) + pad
    badge = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    pen = ImageDraw.Draw(badge)
    pen.rounded_rectangle((0, 0, width - 1, height - 1), radius=12, fill=(8, 10, 14, 168))
    badge.alpha_composite(glyph, (pad, (height - glyph.height) // 2))
    pen.text((pad + glyph.width + gap, (height - text_h) // 2 - 1), CREDIT_TEXT, font=font, fill=(255, 255, 255, 245))
    return badge


def credit_origin(frame_width: int, frame_height: int) -> tuple[int, int]:
    return max(24, round(frame_width * 0.05)), max(24, round(frame_height * 0.05))


def scaled_badge(frame_width: int) -> Image.Image:
    badge = credit_badge()
    margin = max(24, round(frame_width * 0.05))
    max_width = max(80, frame_width - margin * 2)
    if badge.width <= max_width:
        return badge
    height = max(16, round(badge.height * max_width / badge.width))
    return badge.resize((max_width, height), Image.Resampling.LANCZOS)


def credit_plate(frame_width: int, frame_height: int, x: int | None = None, y: int | None = None) -> Image.Image:
    badge = scaled_badge(frame_width)
    origin_x, origin_y = credit_origin(frame_width, frame_height)
    plate = Image.new("RGBA", (frame_width, frame_height), (0, 0, 0, 0))
    plate.alpha_composite(badge, (origin_x if x is None else x, origin_y if y is None else y))
    return plate


def write_badge(path: Path | None = None) -> Path:
    dest = path or BADGE_PATH
    dest.parent.mkdir(parents=True, exist_ok=True)
    credit_badge().save(dest)
    return dest


if __name__ == "__main__":
    written = write_badge()
    print(written)
