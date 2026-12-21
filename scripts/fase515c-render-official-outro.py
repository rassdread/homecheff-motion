#!/usr/bin/env python3
"""Render the HomeCheff Official Series Outro overlay as a transparent PNG."""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
LOGO = ROOT / "public/studio/official-series-outro/logo-lockup.png"
CATEGORIES = ROOT / "public/studio/official-series-outro/categories.png"
FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def outlined_text(draw: ImageDraw.ImageDraw, xy, text, font, fill=(255, 255, 255, 255)):
    x, y = xy
    shadow = (0, 0, 0, 110)
    outline = (0, 0, 0, 200)
    draw.text((x + 2, y + 3), text, font=font, fill=shadow)
    for dx in range(-3, 4):
        for dy in range(-3, 4):
            if dx == 0 and dy == 0:
                continue
            if dx * dx + dy * dy > 10:
                continue
            draw.text((x + dx, y + dy), text, font=font, fill=outline)
    draw.text((x, y), text, font=font, fill=fill)


def center_text(draw, canvas_w, y, text, font):
    bbox = draw.textbbox((0, 0), text, font=font)
    w = bbox[2] - bbox[0]
    outlined_text(draw, ((canvas_w - w) / 2, y), text, font)
    return bbox[3] - bbox[1]


def render(width: int, height: int, dest: Path) -> None:
    canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    logo = Image.open(LOGO).convert("RGBA")
    categories = Image.open(CATEGORIES).convert("RGBA")

    logo_w = int(width * 0.34)
    logo_h = int(logo.height * (logo_w / logo.width))
    logo = logo.resize((logo_w, logo_h), Image.Resampling.LANCZOS)
    logo_x = (width - logo_w) // 2
    logo_y = int(height * 0.068)
    canvas.alpha_composite(logo, (logo_x, logo_y))

    lead_font = ImageFont.truetype(FONT_REG, max(28, int(height * 0.022)))
    head_size = max(32, int(width * 0.039))
    head_font = ImageFont.truetype(FONT_BOLD, head_size)
    site_font = ImageFont.truetype(FONT_BOLD, max(28, int(height * 0.024)))

    cat_w = int(width * 0.50)
    cat_h = int(categories.height * (cat_w / categories.width))
    categories = categories.resize((cat_w, cat_h), Image.Resampling.LANCZOS)

    bottom_safe = int(height * 0.855)
    site_h = int(height * 0.028)
    site_y = bottom_safe - site_h
    cat_y = site_y - cat_h - int(height * 0.016)
    head_y = cat_y - int(height * 0.042)
    lead_y = head_y - int(height * 0.032)

    # Soft shadow plate is not used. Text sits on the picture with outline only.
    center_text(draw, width, lead_y, "En deze video?", lead_font)
    center_text(draw, width, head_y, "Die maak je zelf met HomeCheff Studio", head_font)
    canvas.alpha_composite(categories, ((width - cat_w) // 2, cat_y))
    center_text(draw, width, site_y, "homecheff.eu", site_font)

    dest.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(dest)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--width", type=int, default=1080)
    parser.add_argument("--height", type=int, default=1920)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    render(args.width, args.height, Path(args.out))
    print(args.out)


if __name__ == "__main__":
    main()
