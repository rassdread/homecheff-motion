"""Burn subtitles and an end card on the 4F.14 music cut. Does not touch the earlier films."""
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f14")
SOURCE = ROOT / "animatie-muziek.mp4"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
W, H = 1080, 1620
body = ImageFont.truetype(FONT, 46)
title = ImageFont.truetype(FONT, 92)
small = ImageFont.truetype(FONT, 46)


def draw_lines(image: Image.Image, lines: list[str], font: ImageFont.FreeTypeFont, y: int, fill: tuple[int, int, int, int]) -> None:
    pen = ImageDraw.Draw(image)
    for line in lines:
        box = pen.textbbox((0, 0), line, font=font)
        x = (W - (box[2] - box[0])) // 2
        for dx in (-3, 0, 3):
            for dy in (-3, 0, 3):
                if dx or dy:
                    pen.text((x + dx, y + dy), line, font=font, fill=(0, 0, 0, 230))
        pen.text((x, y), line, font=font, fill=fill)
        y += 64


def wrap(text: str, font: ImageFont.FreeTypeFont, max_width: int = 960) -> list[str]:
    pen = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    lines: list[str] = []
    for paragraph in text.split("\n"):
        current = ""
        for word in paragraph.split():
            trial = word if not current else f"{current} {word}"
            if pen.textlength(trial, font=font) <= max_width:
                current = trial
            else:
                if current:
                    lines.append(current)
                current = word
        if current:
            lines.append(current)
    return lines


def caption(text: str, path: Path) -> None:
    image = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    lines = wrap(text, body)
    draw_lines(image, lines, body, H - 230 - (len(lines) - 1) * 64, (255, 255, 255, 255))
    image.save(path)


def main() -> None:
    timeline = json.loads((ROOT / "timeline.json").read_text())
    windows = []
    for row in timeline:
        if not row["caption"]:
            continue
        start = row["start"]
        end = round(row["start"] + row["length"], 3)
        if row["id"] == "tomatoes-say":
            show = next((item for item in timeline if item["id"] == "tomatoes-show"), None)
            if show:
                end = round(show["start"] + show["length"], 3)
        file = ROOT / "parts" / f"sub-{row['id']}.png"
        caption(row["caption"], file)
        windows.append((file, start, end))

    frame = ROOT / "parts" / "card-source.jpg"
    group = next(item for item in timeline if item["id"] == "group")
    subprocess.run(["ffmpeg", "-y", "-ss", str(group["start"] + 0.4), "-i", str(SOURCE), "-frames:v", "1", str(frame)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    card = Image.open(frame).convert("RGBA").resize((W, H))
    card = card.filter(ImageFilter.GaussianBlur(16))
    card = Image.alpha_composite(card, Image.new("RGBA", (W, H), (0, 30, 10, 110)))
    draw_lines(card, ["HomeCheff"], title, H // 2 - 120, (255, 255, 255, 255))
    draw_lines(card, ["Alles uit eigen tuin"], small, H // 2 + 10, (255, 255, 255, 255))
    card_png = ROOT / "parts" / "endcard.png"
    card.convert("RGB").save(card_png)
    card_mp4 = ROOT / "parts" / "endcard.mp4"
    subprocess.run([
        "ffmpeg", "-y", "-loop", "1", "-i", str(card_png), "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono",
        "-t", "2.6", "-vf", "fps=24,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ac", "1", "-b:a", "128k", "-shortest", "-movflags", "+faststart", str(card_mp4),
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    subtitled = ROOT / "parts" / "subtitled.mp4"
    cmd = ["ffmpeg", "-y", "-i", str(SOURCE)]
    graph = []
    current = "0:v"
    for index, (file, start, end) in enumerate(windows, start=1):
        cmd.extend(["-loop", "1", "-i", str(file)])
        out = f"v{index}"
        graph.append(f"[{current}][{index}:v]overlay=0:0:enable='between(t\\,{start}\\,{end})'[{out}]")
        current = out
    cmd.extend([
        "-filter_complex", ";".join(graph), "-map", f"[{current}]", "-map", "0:a",
        "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-c:a", "copy", "-pix_fmt", "yuv420p", "-shortest", str(subtitled),
    ])
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    joined = ROOT / "parts" / "final.txt"
    joined.write_text(f"file '{subtitled}'\nfile '{card_mp4}'\n")
    subprocess.run([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(joined), "-c", "copy", "-movflags", "+faststart",
        str(ROOT / "definitief.mp4"),
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("final-ready")


if __name__ == "__main__":
    main()
