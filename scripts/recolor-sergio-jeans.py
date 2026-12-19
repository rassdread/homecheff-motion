"""Shift Sergio's grey jeans toward the dark blue reference. Other colors stay."""
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9")


def denim(r: int, g: int, b: int) -> bool:
    lum = (r + g + b) / 3
    if lum < 24 or lum > 160:
        return False
    if g > r + 12 or g > b + 14:
        return False
    if abs(r - g) > 32 or abs(r - b) > 36:
        return False
    if r > b + 28 and r > 110:
        return False
    return True


def recolor(src: Path, dest: Path, box: tuple[float, float, float, float]) -> None:
    probe = subprocess.check_output(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "csv=p=0", str(src)],
        text=True,
    ).strip()
    width, height, rate = probe.split(",")
    if "/" in rate:
        num, den = rate.split("/")
        rate = f"{float(num) / float(den):.4f}"
    audio = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(src)],
        text=True,
        capture_output=True,
    ).stdout.strip() == "audio"
    decode = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", str(src), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE,
    )
    encode_cmd = [
        "ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", rate, "-i", "-",
    ]
    if audio:
        encode_cmd += ["-i", str(src), "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "160k"]
    else:
        encode_cmd += ["-an"]
    encode_cmd += ["-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dest)]
    encode = subprocess.Popen(encode_cmd, stdin=subprocess.PIPE)
    frame_bytes = int(width) * int(height) * 3
    x0, y0, x1, y1 = box
    left, top = int(int(width) * x0), int(int(height) * y0)
    right, bottom = int(int(width) * x1), int(int(height) * y1)
    count = 0
    while True:
        raw = decode.stdout.read(frame_bytes)
        if len(raw) < frame_bytes:
            break
        image = Image.frombytes("RGB", (int(width), int(height)), raw)
        pixels = image.load()
        for y in range(top, bottom):
            for x in range(left, right):
                red, green, blue = pixels[x, y]
                if not denim(red, green, blue):
                    continue
                lum = (red + green + blue) / 3 * 0.86
                pixels[x, y] = (int(min(255, lum * 0.78)), int(min(255, lum * 0.89)), int(min(255, lum * 1.33)))
        encode.stdin.write(image.tobytes())
        count += 1
    decode.stdout.close()
    encode.stdin.close()
    decode.wait()
    encode.wait()
    if decode.returncode != 0 or encode.returncode != 0:
        raise SystemExit(f"recolor failed {src.name}")
    print(src.name, count, flush=True)


def main() -> None:
    out = ROOT / "film/4f14/recolor"
    out.mkdir(parents=True, exist_ok=True)
    solo = (0.30, 0.52, 0.70, 0.955)
    jobs = [
        (ROOT / "lipsync/sergio-dry-4f13.mp4", out / "sergio-dry.mp4", solo),
        (ROOT / "motion/sergio-presence-4f13.mp4", out / "sergio-presence.mp4", solo),
        (ROOT / "motion/sergio-back.mp4", out / "sergio-back.mp4", (0.28, 0.45, 0.72, 0.96)),
        (ROOT / "motion/group-dance-4f13.mp4", out / "group-dance.mp4", (0.345, 0.55, 0.66, 0.96)),
    ]
    chosen = sys.argv[1:]
    for src, dest, box in jobs:
        if chosen and src.stem not in chosen and dest.stem not in chosen:
            continue
        recolor(src, dest, box)


if __name__ == "__main__":
    main()
