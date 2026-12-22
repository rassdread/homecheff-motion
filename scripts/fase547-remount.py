#!/usr/bin/env python3
"""Fase 5.47: restore episode music and place missing Emma commercials.

Keeps approved picture, Denzel dialogue and existing lipsync.
Does not generate images, motion or lipsync.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/homecheff video ai")
OUT = ROOT / ".local-media/fase547"
AUDIO = OUT / "audio"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
OVERLAY_1620 = ROOT / "public/studio/official-series-outro/overlay-1080x1620.png"
REGGAE = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f13/reggae-instrumental.mp3")
MUSIC_B = ROOT / ".local-media/fase512/music-b.mp3"
EP2_MUSIC = ROOT / ".local-media/fase546/sources/onder-de-lampen-music-v73.wav"

EP1_PICTURE = Path("/tmp/fase515c/ep1/pictured.mp4")
EP1_LIVE = ROOT / ".local-media/fase546/review/ep1-live.mp4"
EP2_LIVE = ROOT / ".local-media/fase546/ep2/onder-de-lampen-commercial.mp4"
EP2_STORY = ROOT / ".local-media/fase546/ep2/story.mp4"
EP2_PRODUCT_RAW = ROOT / ".local-media/fase546/ep2/product-raw.mp4"
EP2_POSE = ROOT / ".local-media/fase546/ep2/pose.mp4"
EP3_LIVE = ROOT / ".local-media/fase546/review/ep3-live.mp4"

RASTA = [
    ("opening", 0.000, 5.750, ROOT / ".local-media/fase515/listen-e/ep1-opening.mp3"),
    ("grown", 9.260, 11.968, ROOT / ".local-media/fase515/listen-e/ep1-grown.mp3"),
    ("tomatoes", 18.710, 21.168, ROOT / ".local-media/fase515/listen-e/ep1-tomatoes.mp3"),
    ("broer", 22.590, 24.840, ROOT / ".local-media/fase515/listen-e/ep1-broer.mp3"),
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip())


def draw(text: str, font: str, size: int, y: str, start: float, end: float) -> str:
    safe = text.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    return (
        f"drawtext=fontfile='{font}':text='{safe}':x=(w-text_w)/2:y={y}:fontsize={size}:"
        f"fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:"
        f"enable='between(t,{start:.3f},{end:.3f})'"
    )


def export_variants(full: Path, stem: str, out_dir: Path) -> dict[str, str]:
    master = out_dir / f"{stem}-master.mp4"
    mobile = out_dir / f"{stem}-mobile.mp4"
    last12 = out_dir / f"{stem}-last12.mp4"
    run(["cp", str(full), str(master)])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(full),
        "-vf", "scale=720:-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "aac", "-movflags", "+faststart", str(mobile),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{max(0, probe(full) - 12):.3f}", "-i", str(full),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac",
        "-movflags", "+faststart", str(last12),
    ])
    end = out_dir / "end.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{probe(full) - 0.35:.3f}", "-i", str(full), "-frames:v", "1", str(end)])
    return {"full": str(full), "master": str(master), "mobile": str(mobile), "last12": str(last12), "end": str(end)}


def remount_ep1() -> dict:
    work = OUT / "ep1"
    work.mkdir(parents=True, exist_ok=True)
    duration = probe(EP1_LIVE)
    base = work / "base.wav"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP1_LIVE), "-vn", "-ac", "2", "-ar", "48000", str(base)])

    # Rebuild only the four dry Rasta windows: Denzel speech plus ducked garden reggae.
    filters = ["[0:a]aformat=sample_fmts=fltp:channel_layouts=stereo[base]"]
    mix_inputs = ["[base]"]
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(base), "-i", str(REGGAE)]
    filters.append("[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,aloop=loop=-1:size=2e9,atrim=duration={:.3f},volume=0.85,asplit=4[bed0][bed1][bed2][bed3]".format(duration))
    for index, (name, start, end, speech) in enumerate(RASTA):
        cmd += ["-i", str(speech)]
        src = index + 2
        delay = int(round(start * 1000))
        window = end - start
        filters.append(
            f"[{src}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"atrim=duration={window:.3f},adelay={delay}|{delay}[d{index}]"
        )
        filters.append(
            f"[bed{index}]atrim=start={start:.3f}:end={end:.3f},asetpts=PTS-STARTPTS,"
            f"afade=t=in:st=0:d=0.08,afade=t=out:st={max(0.08, window - 0.10):.3f}:d=0.10,"
            f"adelay={delay}|{delay}[m{index}]"
        )
        mix_inputs.append(f"[d{index}]")
        mix_inputs.append(f"[m{index}]")
    # Silence the dry windows in the base so the restored bed is not doubled later.
    mute = "+".join(f"between(t,{start:.3f},{end:.3f})" for _, start, end, _ in RASTA)
    filters[0] = f"[0:a]aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0:enable='{mute}'[base]"
    filters.append(
        "".join(mix_inputs) + f"amix=inputs={len(mix_inputs)}:duration=first:dropout_transition=0:normalize=0[story]"
    )

    product = AUDIO / "ep1-product.mp3"
    studio = AUDIO / "studio.mp3"
    product_start = 30.90
    studio_start = 34.36
    cmd += ["-i", str(product), "-i", str(studio)]
    filters.append(
        f"[story]aformat=sample_fmts=fltp:channel_layouts=stereo[storya]"
    )
    filters.append(
        f"[{len(RASTA) + 2}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        f"adelay={int(product_start * 1000)}|{int(product_start * 1000)}[prod]"
    )
    filters.append(
        f"[{len(RASTA) + 3}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        f"adelay={int(studio_start * 1000)}|{int(studio_start * 1000)}[stud]"
    )
    filters.append(
        "[prod][stud]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,volume=1.35[vo];"
        "[storya][vo]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[mix]"
    )
    mixed = work / "mix.wav"
    run(cmd + ["-filter_complex", ";".join(filters), "-map", "[mix]", "-t", f"{duration:.3f}", str(mixed)])

    garden_start = 30.90
    garden_end = 34.28
    pictured = work / "picture.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP1_PICTURE),
        "-vf", ",".join([
            draw("Zelf iets gekweekt?", FONT_BOLD, 40, "h*0.62", garden_start, garden_end),
            draw("Verkoop het gewoon op HomeCheff!", FONT, 30, "h*0.68", garden_start, garden_end),
        ]),
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(pictured),
    ])
    branded = work / "branded.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pictured), "-i", str(OVERLAY_1620),
        "-filter_complex", f"[1:v]format=rgba[end];[0:v][end]overlay=0:0:enable='gte(t,{garden_end:.2f})'[v]",
        "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(branded),
    ])
    full = work / "alles-uit-eigen-tuin.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(branded), "-i", str(mixed),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-ar", "48000",
        "-movflags", "+faststart", "-t", f"{duration:.3f}", str(full),
    ])
    nomusic = work / "alles-uit-eigen-tuin-nomusic.mp4"
    # Dialogue-forward export: keep speech windows, drop the restored bed outside the approved story mix is not separable.
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(branded), "-i", str(EP1_LIVE),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-movflags", "+faststart", str(nomusic),
    ])
    variants = export_variants(full, "alles-uit-eigen-tuin", work)
    report = {
        "episode": 1,
        "previousDuration": 38.434,
        "duration": round(probe(full), 3),
        "rastaWindows": [{"name": name, "start": start, "end": end} for name, start, end, _ in RASTA],
        "productStart": product_start,
        "studioStart": studio_start,
        "garden": [garden_start, garden_end],
        **variants,
        "nomusic": str(nomusic),
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def remount_ep2() -> dict:
    work = OUT / "ep2"
    work.mkdir(parents=True, exist_ok=True)
    story_end = 36.20
    product_seconds = 5.20
    pose_seconds = 4.40
    product = work / "product.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP2_PRODUCT_RAW),
        "-vf", ",".join([
            draw("Handgemaakt door Wioleta", FONT, 24, "h*0.035", 0, product_seconds),
            draw("@wioletasiwo · HomeCheff", FONT, 20, "h*0.062", 0, product_seconds),
            draw("Ook zo’n handgemaakt boompje?", FONT_BOLD, 28, "h*0.905", 0.12, product_seconds),
            draw("Bestel ’m gewoon op HomeCheff!", FONT_BOLD, 28, "h*0.938", 0.12, product_seconds),
            draw("homecheff.eu", FONT, 22, "h*0.968", 0.12, product_seconds),
        ]),
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(product),
    ])
    picture = work / "picture.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(EP2_STORY), "-i", str(product), "-i", str(EP2_POSE),
        "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]",
        "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(picture),
    ])
    duration = probe(picture)
    story_a = work / "story.wav"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP2_LIVE), "-t", f"{story_end:.3f}", "-vn", "-ac", "2", "-ar", "48000", str(story_a)])
    close_seconds = duration - story_end
    product_vo = AUDIO / "ep2-product.mp3"
    studio = AUDIO / "studio.mp3"
    close = work / "close.wav"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{story_end:.3f}", "-i", str(EP2_MUSIC),
        "-i", str(product_vo), "-i", str(studio),
        "-filter_complex",
        (
            f"[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"atrim=duration={close_seconds:.3f},afade=t=out:st={max(0.2, close_seconds - 1.2):.3f}:d=1.2,volume=0.55[bed];"
            f"[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=180|180[prod];"
            f"[2:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay={int((product_seconds + 0.18) * 1000)}|{int((product_seconds + 0.18) * 1000)}[stud];"
            "[prod][stud]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,volume=1.45,asplit=2[vo][sc];"
            "[bed][sc]sidechaincompress=threshold=0.05:ratio=3:attack=40:release=280:makeup=1[ducked];"
            "[ducked][vo]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]"
        ),
        "-map", "[a]", "-t", f"{close_seconds:.3f}", str(close),
    ])
    soundtrack = work / "soundtrack.wav"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(story_a), "-i", str(close),
        "-filter_complex", "[0:a][1:a]concat=n=2:v=0:a=1[a]",
        "-map", "[a]", str(soundtrack),
    ])
    full = work / "onder-de-lampen.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-i", str(soundtrack),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-ar", "48000",
        "-movflags", "+faststart", "-t", f"{duration:.3f}", str(full),
    ])
    nomusic = work / "onder-de-lampen-nomusic.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-i", str(EP2_LIVE),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-t", f"{min(duration, probe(EP2_LIVE)):.3f}",
        "-movflags", "+faststart", str(nomusic),
    ])
    variants = export_variants(full, "onder-de-lampen", work)
    report = {
        "episode": 2,
        "previousDuration": 45.708,
        "duration": round(probe(full), 3),
        "storyEnd": story_end,
        "productStart": story_end + 0.18,
        "studioStart": story_end + product_seconds + 0.18,
        **variants,
        "nomusic": str(nomusic),
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def remount_ep3() -> dict:
    work = OUT / "ep3"
    work.mkdir(parents=True, exist_ok=True)
    market_start = 31.75
    market_picture_end = 33.90
    market_speech = 5.30
    hold = max(0.0, market_speech + 0.25 - (market_picture_end - market_start))
    resume = 34.00
    previous = probe(EP3_LIVE)

    head = work / "head.mp4"
    market = work / "market.mp4"
    held = work / "held.mp4"
    tail = work / "tail.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP3_LIVE), "-t", f"{market_picture_end:.3f}", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(head)])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{market_picture_end - 0.04:.3f}", "-i", str(EP3_LIVE), "-frames:v", "1", str(work / "market-hold.jpg"),
    ])
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-loop", "1", "-i", str(work / "market-hold.jpg"),
        "-vf", "scale=1080:1920,fps=24,format=yuv420p",
        "-t", f"{hold:.3f}", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(held),
    ])
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{resume:.3f}", "-i", str(EP3_LIVE), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(tail)])
    picture = work / "picture.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(head), "-i", str(held), "-i", str(tail),
        "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]",
        "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(picture),
    ])
    duration = probe(picture)
    studio_start = market_start + market_speech + 0.28
    head_a = work / "head.wav"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(EP3_LIVE), "-t", f"{market_start:.3f}", "-vn", "-ac", "2", "-ar", "48000", str(head_a)])
    close_seconds = duration - market_start
    close = work / "close.wav"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-stream_loop", "-1", "-ss", f"{market_start:.3f}", "-i", str(MUSIC_B),
        "-i", str(AUDIO / "ep3-marketplace.mp3"),
        "-i", str(AUDIO / "studio.mp3"),
        "-filter_complex",
        (
            f"[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"atrim=duration={close_seconds:.3f},afade=t=out:st={max(0.2, close_seconds - 1.1):.3f}:d=1.1,volume=0.42[bed];"
            "[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=80|80[prod];"
            f"[2:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"adelay={int((studio_start - market_start) * 1000)}|{int((studio_start - market_start) * 1000)}[stud];"
            "[prod][stud]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,volume=1.45,asplit=2[vo][sc];"
            "[bed][sc]sidechaincompress=threshold=0.05:ratio=3:attack=40:release=280:makeup=1[ducked];"
            "[ducked][vo]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]"
        ),
        "-map", "[a]", "-t", f"{close_seconds:.3f}", str(close),
    ])
    soundtrack = work / "soundtrack.wav"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(head_a), "-i", str(close),
        "-filter_complex", "[0:a][1:a]concat=n=2:v=0:a=1[a]",
        "-map", "[a]", str(soundtrack),
    ])
    full = work / "o-dennenboom.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(picture), "-i", str(soundtrack),
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-ar", "48000",
        "-af", "apad", "-movflags", "+faststart", "-t", f"{duration:.3f}", str(full),
    ])
    variants = export_variants(full, "o-dennenboom", work)
    report = {
        "episode": 3,
        "previousDuration": round(previous, 3),
        "duration": round(probe(full), 3),
        "extensionSeconds": round(probe(full) - previous, 3),
        "extensionReason": "De marktplaatszin duurt langer dan het huidige tekstvenster.",
        "marketStart": market_start,
        "studioStart": studio_start,
        "holdSeconds": round(hold, 3),
        **variants,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2))
    return report


def main() -> None:
    for path in [EP1_PICTURE, EP1_LIVE, EP2_LIVE, EP2_STORY, EP2_PRODUCT_RAW, EP2_POSE, EP3_LIVE, REGGAE, MUSIC_B, EP2_MUSIC, OVERLAY_1620]:
        if not path.exists():
            raise SystemExit(f"MISSING {path}")
    reports = {"ep1": remount_ep1(), "ep2": remount_ep2(), "ep3": remount_ep3()}
    (OUT / "remount-report.json").write_text(json.dumps(reports, indent=2))
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
