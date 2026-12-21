#!/usr/bin/env python3
"""Remount Alles uit eigen tuin and Onder de lampen with Denzel variant E.

Keeps approved non-Rasta picture, music and commercial messages.
Replaces only Rasta speech, needed lipsync, timing and the official series outro.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = Path("/tmp/fase515c")
PRIV = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f17/parts")
EP1_PREFIX = PRIV / "prefix.mp4"
EP1_HELD = PRIV / "held.mp4"
EP1_ORIGINAL = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f40/episode1/alles-uit-eigen-tuin-original.mp4"
EP2_CLEAN = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f40/deliver/onder-de-lampen-clean-v73.mp4"
LIP = ROOT / ".local-media/fase515/lipsync-e"
AUD = ROOT / ".local-media/fase515/listen-e"
OVERLAY_1620 = ROOT / "public/studio/official-series-outro/overlay-1080x1620.png"
OVERLAY_1920 = ROOT / "public/studio/official-series-outro/overlay-1080x1920.png"
MARKET = ROOT / "public/studio/official-series-outro/market-card.png"
STUDIO = ROOT / "public/studio/official-series-outro/studio-card.png"
CREDIT = ROOT / "public/studio/official-series-outro/credit-outline.png"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FFMPEG = "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe(path: Path) -> float:
    return float(subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip())


def extract_video(src: Path, start: float, end: float, dest: Path, width: int, height: int, fps: int = 24) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", str(src),
        "-vf", f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},fps={fps},format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(dest),
    ])


def extract_audio(src: Path, start: float, end: float, dest: Path) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", str(src),
        "-vn", "-ac", "2", "-ar", "48000", "-c:a", "aac", str(dest),
    ])


def lipsync_clip(src: Path, dest: Path, width: int, height: int, seconds: float) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src),
        "-vf", f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},fps=24,tpad=stop_mode=clone:stop_duration=0.4,trim=duration={seconds:.3f},setpts=PTS-STARTPTS,format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(dest),
    ])


def speech_clip(src: Path, dest: Path, seconds: float) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src),
        "-af", f"aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=pad_dur=0.2,atrim=duration={seconds:.3f}",
        "-c:a", "aac", str(dest),
    ])


def concat(files: list[Path], dest: Path, video: bool) -> None:
    listing = dest.with_suffix(".txt")
    listing.write_text("".join(f"file '{path}'\n" for path in files))
    if video:
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-an", str(dest)])
    else:
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-c:a", "aac", "-ar", "48000", "-ac", "2", str(dest)])


def mux(video: Path, audio: Path, dest: Path) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(video), "-i", str(audio),
        "-c:v", "copy", "-c:a", "aac", "-shortest", str(dest),
    ])


def burn_ass(src: Path, ass: Path, dest: Path) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src), "-vf", f"ass={ass}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(dest),
    ])


def write_ass(path: Path, width: int, height: int, cues: list[tuple[float, float, str]]) -> None:
    lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        f"PlayResX: {width}",
        f"PlayResY: {height}",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        "Style: Dialogue,Arial,42,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,3,1,2,60,60,150,1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for start, end, text in cues:
        payload = text.replace("\n", "\\N")
        lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},Dialogue,,0,0,0,,{payload}")
    path.write_text("\n".join(lines) + "\n")


def ass_time(seconds: float) -> str:
    total = max(0.0, seconds)
    hours = int(total // 3600)
    minutes = int((total % 3600) // 60)
    secs = total % 60
    return f"{hours}:{minutes:02d}:{secs:05.2f}"


def overlay_branded(src: Path, dest: Path, overlay: Path, pose_start: float, extra: list[str] | None = None) -> None:
    filters = [
        "[1:v]scale=420:-1[credit]",
        f"[0:v][credit]overlay=64:120:enable='lt(t,{pose_start:.3f})'[base]",
        "[2:v]format=rgba[end]",
        f"[base][end]overlay=0:0:enable='gte(t,{pose_start:.3f})'[v]",
    ]
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-i", str(CREDIT), "-i", str(overlay)]
    if extra:
        # extra inputs already encoded in extra filter via additional files handled by caller
        pass
    cmd += ["-filter_complex", ";".join(filters), "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(dest)]
    run(cmd)


def mobile(src: Path, dest: Path) -> None:
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src), "-vf", "scale=720:-2",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-b:a", "128k", str(dest),
    ])


def last10(src: Path, dest: Path) -> None:
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-sseof", "-10", "-i", str(src), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", str(dest)])


def assemble_ep1() -> dict:
    work = OUT / "ep1"
    work.mkdir(parents=True, exist_ok=True)
    width, height = 1080, 1620
    # Approved prefix cuts. Tomatoes keeps the basket insert after the spoken line.
    segments = [
        ("opening", 0.000, 5.749, True, "ep1-opening", "Kijk brother, alles zelf gekweekt!\nHelemaal biologisch. Kan dit ook op HomeCheff?"),
        ("entrance", 5.749, 6.916, False, None, None),
        ("surprise", 6.916, 9.208, False, None, None),
        ("grown", 9.208, 11.458, True, "ep1-grown", "Maar brother, het heet toch GROWN?"),
        ("beat", 11.458, 12.624, False, None, None),
        ("middle", 12.624, 18.166, False, None, None),
        ("tomatoes", 18.166, 18.999, True, "ep1-tomatoes", "Oké brother… tomaatjes dan!"),
        ("basket", 18.999, 20.416, False, None, None),
        ("broer", 20.416, 22.083, True, "ep1-broer", "Broer… kan jij niks doen?"),
        ("tail", 22.083, 25.875, False, None, None),
    ]
    videos: list[Path] = []
    audios: list[Path] = []
    rasta_cues: list[tuple[float, float, str]] = []
    cursor = 0.0
    tomatoes_audio_end = 0.0
    for name, start, end, rasta, key, caption in segments:
        video = work / f"{name}.mp4"
        audio = work / f"{name}.m4a"
        if rasta and key:
            seconds = max(probe(LIP / f"{key}.mp4"), probe(AUD / f"{key}.mp3"))
            lipsync_clip(LIP / f"{key}.mp4", video, width, height, seconds)
            speech_clip(AUD / f"{key}.mp3", audio, seconds)
            rasta_cues.append((cursor + 0.04, cursor + seconds - 0.04, caption or ""))
            if key == "ep1-tomatoes":
                tomatoes_audio_end = cursor + seconds
        else:
            extract_video(EP1_PREFIX, start, end, video, width, height)
            extract_audio(EP1_PREFIX, start, end, audio)
            seconds = probe(video)
        videos.append(video)
        audios.append(audio)
        cursor += seconds

    hold = work / "held.mp4"
    hold_audio = work / "held.m4a"
    extract_video(EP1_HELD, 0.0, probe(EP1_HELD), hold, width, height)
    extract_audio(EP1_ORIGINAL, 25.875, probe(EP1_ORIGINAL), hold_audio)
    videos.append(hold)
    audios.append(hold_audio)
    pose_start = cursor
    cursor += probe(hold)

    picture = work / "picture.mp4"
    soundtrack = work / "soundtrack.m4a"
    concat(videos, picture, True)
    concat(audios, soundtrack, False)
    clean = work / "clean.mp4"
    mux(picture, soundtrack, clean)

    # Reburn only replaced Rasta lines. Other prefix shots keep their approved burned captions.
    # Basket insert keeps the tomatoes caption while that line is still audible.
    if tomatoes_audio_end > 0:
        tomato_cue = next(cue for cue in rasta_cues if "tomaatjes" in cue[2])
        basket_start = tomato_cue[1]
        if tomatoes_audio_end > basket_start + 0.05:
            rasta_cues.append((basket_start, tomatoes_audio_end, "Oké brother… tomaatjes dan!"))
    ass = work / "rasta.ass"
    write_ass(ass, width, height, rasta_cues)
    pictured = work / "pictured.mp4"
    burn_ass(clean, ass, pictured)

    branded = work / "branded.mp4"
    overlay_branded(pictured, branded, OVERLAY_1620, pose_start)
    # Garden commercial remains on the first part of the hold, then the official outro.
    garden = work / "garden.mp4"
    garden_start = pose_start + 2.4
    garden_end = pose_start + 5.6
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(branded),
        "-vf",
        (
            f"drawtext=fontfile='{FONT_BOLD}':text='(bijna) alles uit eigen tuin':x=(w-text_w)/2:y=h*0.62:fontsize=40:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{garden_start:.2f},{garden_end:.2f})',"
            f"drawtext=fontfile='{FONT}':text='Zelf gekookt. Zelf gemaakt. Zelf gekweekt.':x=(w-text_w)/2:y=h*0.67:fontsize=28:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{garden_start:.2f},{garden_end:.2f})',"
            f"drawtext=fontfile='{FONT}':text='Vind of verkoop het bij jou in de buurt.':x=(w-text_w)/2:y=h*0.71:fontsize=26:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{garden_start + 1.4:.2f},{garden_end:.2f})'"
        ),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(garden),
    ])
    # Official outro starts after the garden card so the two messages do not overlap.
    official = work / "full.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(garden), "-i", str(OVERLAY_1620),
        "-filter_complex", f"[1:v]format=rgba[end];[0:v][end]overlay=0:0:enable='gte(t,{garden_end:.2f})'[v]",
        "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(official),
    ])
    # overlay_branded already applied the outro from pose_start. Rebuild branded without early outro.
    branded_clean = work / "branded-base.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pictured), "-i", str(CREDIT),
        "-filter_complex", f"[1:v]scale=420:-1[credit];[0:v][credit]overlay=64:130:enable='lt(t,{pose_start:.3f})'[v]",
        "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(branded_clean),
    ])
    garden2 = work / "garden2.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(branded_clean),
        "-vf",
        (
            f"drawtext=fontfile='{FONT_BOLD}':text='(bijna) alles uit eigen tuin':x=(w-text_w)/2:y=h*0.62:fontsize=40:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{garden_start:.2f},{garden_end:.2f})',"
            f"drawtext=fontfile='{FONT}':text='Zelf gekookt. Zelf gemaakt. Zelf gekweekt.':x=(w-text_w)/2:y=h*0.67:fontsize=28:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{garden_start:.2f},{garden_end:.2f})',"
            f"drawtext=fontfile='{FONT}':text='Vind of verkoop het bij jou in de buurt.':x=(w-text_w)/2:y=h*0.71:fontsize=26:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{garden_start + 1.4:.2f},{garden_end:.2f})'"
        ),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(garden2),
    ])
    full = work / "alles-uit-eigen-tuin-e.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(garden2), "-i", str(OVERLAY_1620),
        "-filter_complex", f"[1:v]format=rgba[end];[0:v][end]overlay=0:0:enable='gte(t,{garden_end:.2f})'[v]",
        "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(full),
    ])
    master = work / "alles-uit-eigen-tuin-e-master.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(full), "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-c:a", "aac", "-b:a", "192k", str(master)])
    mob = work / "alles-uit-eigen-tuin-e-mobile.mp4"
    mobile(full, mob)
    preview = work / "alles-uit-eigen-tuin-e-last10.mp4"
    last10(full, preview)
    end_jpg = work / "end.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-sseof", "-0.4", "-i", str(full), "-frames:v", "1", "-vf", "format=yuv420p", str(end_jpg)])
    report = {
        "episode": 1,
        "duration": probe(full),
        "poseStart": pose_start,
        "garden": [garden_start, garden_end],
        "outroStart": garden_end,
        "full": str(full),
        "master": str(master),
        "mobile": str(mob),
        "last10": str(preview),
        "end": str(end_jpg),
    }
    (work / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def assemble_ep2() -> dict:
    work = OUT / "ep2"
    work.mkdir(parents=True, exist_ok=True)
    width, height = 1080, 1920
    # Clean v73 cuts. Bow stays off-screen: picture kept, audio replaced.
    segments = [
        ("open", 0.000, 9.083, None, None),
        ("count", 9.083, 11.042, "ep2-count", "Serieus?! Hoeveel heb je er?"),
        ("after-count", 11.042, 14.625, None, None),
        ("twenty", 14.625, 18.042, "ep2-twenty", "Twintig…? Brother… ik mag er maar vijf."),
        ("after-twenty", 18.042, 22.333, None, None),
        ("same", 22.333, 25.417, "ep2-same", "Ja, maar ik kan óók zelf draaien, hoor!"),
        ("after-same", 25.417, 29.417, None, None),
        ("bow", 29.417, 32.208, "bow-audio", "Dus als ik er ook zo'n strikje om doe…"),
        ("after-bow", 32.208, 44.750, None, None),
    ]
    videos: list[Path] = []
    audios: list[Path] = []
    cues: list[tuple[float, float, str]] = []
    cursor = 0.0
    original_cues = [
        (5.600, 8.804, "Hé Rasta… ik verkoop ook boompjes\nop HomeCheff."),
        (11.036, 14.333, "Een stuk of twintig… allemaal\nbinnen, onder de lampen."),
        (18.051, 21.999, "En ik draai ze allemaal zelf… heb\ner nét nog eentje gedraaid."),
        (25.345, 27.481, "Mon dieu… laat maar zien die\nboompjes dan!"),
        (27.761, 29.433, "Kom… loop maar mee."),
        (32.176, 34.176, "Nee broer… gaan we niet doen."),
    ]
    spans: list[tuple[float, float, float, float]] = []

    def map_time(original: float) -> float:
        for orig_start, orig_end, new_start, new_end in spans:
            if orig_start <= original <= orig_end + 0.001:
                if orig_end <= orig_start:
                    return new_start
                ratio = (original - orig_start) / (orig_end - orig_start)
                return new_start + ratio * (new_end - new_start)
        if spans and original > spans[-1][1]:
            return spans[-1][3] + (original - spans[-1][1])
        return original

    for name, start, end, key, caption in segments:
        video = work / f"{name}.mp4"
        audio = work / f"{name}.m4a"
        old_len = end - start
        if key and key != "bow-audio":
            seconds = max(probe(LIP / f"{key}.mp4"), probe(AUD / f"{key}.mp3"))
            lipsync_clip(LIP / f"{key}.mp4", video, width, height, seconds)
            speech_clip(AUD / f"{key}.mp3", audio, seconds)
            cues.append((cursor + 0.04, cursor + seconds - 0.04, caption or ""))
        elif key == "bow-audio":
            seconds = max(old_len, probe(AUD / "ep2-bow.mp3") + 0.12)
            extract_video(EP2_CLEAN, start, end, video, width, height)
            if seconds > old_len + 0.05:
                held = work / "bow-hold.mp4"
                run([
                    FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
                    "-i", str(video),
                    "-vf", f"tpad=stop_mode=clone:stop_duration={seconds - old_len:.3f}",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an", str(held),
                ])
                video = held
            # Keep original ambience bed, replace spoken bow line.
            bed = work / "bow-bed.m4a"
            extract_audio(EP2_CLEAN, start, end, bed)
            speech = work / "bow-speech.m4a"
            speech_clip(AUD / "ep2-bow.mp3", speech, seconds)
            run([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(bed), "-i", str(speech),
                "-filter_complex", f"[0:a]volume=0.18,apad=pad_dur={max(0, seconds - old_len):.3f},atrim=duration={seconds:.3f}[bed];[1:a]volume=1.0[sp];[bed][sp]amix=inputs=2:duration=longest:normalize=0,atrim=duration={seconds:.3f}[a]",
                "-map", "[a]", "-c:a", "aac", str(audio),
            ])
            cues.append((cursor + 0.08, cursor + min(seconds, probe(AUD / "ep2-bow.mp3")) - 0.04, caption or ""))
        else:
            extract_video(EP2_CLEAN, start, end, video, width, height)
            extract_audio(EP2_CLEAN, start, end, audio)
            seconds = probe(video)
        spans.append((start, end, cursor, cursor + seconds))
        videos.append(video)
        audios.append(audio)
        cursor += seconds

    for start, end, text in original_cues:
        mapped_start = map_time(start)
        mapped_end = map_time(end)
        for cue_start, cue_end, _caption in cues:
            if mapped_start < cue_end and mapped_end > cue_start:
                mapped_start = max(mapped_start, cue_end + 0.04)
        if mapped_end - mapped_start >= 0.35:
            cues.append((mapped_start, mapped_end, text))

    # Extend the clean group pose so the official outro can be read.
    pose = work / "pose.mp4"
    pose_audio = work / "pose.m4a"
    extract_video(EP2_CLEAN, 44.750, probe(EP2_CLEAN), pose, width, height)
    pose_seconds = 6.0
    pose_ext = work / "pose-ext.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pose),
        "-vf", f"tpad=stop_mode=clone:stop_duration={max(0.1, pose_seconds - probe(pose)):.3f},trim=duration={pose_seconds:.3f}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an", str(pose_ext),
    ])
    extract_audio(EP2_CLEAN, 44.750, probe(EP2_CLEAN), pose_audio)
    pose_audio_ext = work / "pose-audio-ext.m4a"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pose_audio),
        "-af", f"apad=pad_dur={pose_seconds:.3f},atrim=duration={pose_seconds:.3f}",
        "-c:a", "aac", str(pose_audio_ext),
    ])
    videos.append(pose_ext)
    audios.append(pose_audio_ext)
    pose_start = cursor
    cursor += pose_seconds

    picture = work / "picture.mp4"
    soundtrack = work / "soundtrack.m4a"
    concat(videos, picture, True)
    concat(audios, soundtrack, False)
    clean = work / "clean.mp4"
    mux(picture, soundtrack, clean)

    cues.sort(key=lambda item: item[0])
    ass = work / "dialogue.ass"
    write_ass(ass, width, height, cues)
    pictured = work / "pictured.mp4"
    burn_ass(clean, ass, pictured)

    market_start = map_time(36.156)
    market_end = map_time(41.500)
    studio_start = map_time(41.500)
    studio_end = min(pose_start - 0.05, map_time(44.716))
    branded = work / "branded.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(pictured), "-i", str(CREDIT), "-i", str(MARKET), "-i", str(STUDIO), "-i", str(OVERLAY_1920),
        "-filter_complex",
        (
            "[1:v]scale=420:-1[credit];"
            f"[0:v][credit]overlay=64:154:enable='lt(t,{pose_start:.3f})'[base];"
            "[2:v]scale=1080:1920,format=rgba[market];"
            "[3:v]scale=1080:1920,format=rgba[studio];"
            "[4:v]format=rgba[end];"
            f"[base][market]overlay=0:0:enable='between(t,{market_start:.3f},{market_end:.3f})'[withmarket];"
            f"[withmarket][studio]overlay=0:0:enable='between(t,{studio_start:.3f},{studio_end:.3f})'[withstudio];"
            f"[withstudio][end]overlay=0:0:enable='gte(t,{pose_start:.3f})'[v]"
        ),
        "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(branded),
    ])
    # Maker card stays, restyled without a black plate.
    maker_start = map_time(35.208)
    maker_end = map_time(36.208)
    full = work / "onder-de-lampen-e.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(branded),
        "-vf",
        (
            f"drawtext=fontfile='{FONT_BOLD}':text='Handgemaakt door Wioleta':x=(w-text_w)/2:y=h*0.78:fontsize=34:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{maker_start:.2f},{maker_end:.2f})',"
            f"drawtext=fontfile='{FONT}':text='@wioletasiwo · HomeCheff':x=(w-text_w)/2:y=h*0.815:fontsize=26:fontcolor=white:borderw=3:bordercolor=black@0.78:shadowx=2:shadowy=3:shadowcolor=black@0.42:enable='between(t,{maker_start:.2f},{maker_end:.2f})'"
        ),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "copy", str(full),
    ])
    master = work / "onder-de-lampen-e-master.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(full), "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-c:a", "aac", "-b:a", "192k", str(master)])
    mob = work / "onder-de-lampen-e-mobile.mp4"
    mobile(full, mob)
    preview = work / "onder-de-lampen-e-last10.mp4"
    last10(full, preview)
    end_jpg = work / "end.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-sseof", "-0.4", "-i", str(full), "-frames:v", "1", str(end_jpg)])
    report = {
        "episode": 2,
        "duration": probe(full),
        "poseStart": pose_start,
        "market": [market_start, market_end],
        "studio": [studio_start, studio_end],
        "full": str(full),
        "master": str(master),
        "mobile": str(mob),
        "last10": str(preview),
        "end": str(end_jpg),
        "cues": cues,
    }
    (work / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def main() -> None:
    for path in [EP1_PREFIX, EP1_HELD, EP1_ORIGINAL, EP2_CLEAN, OVERLAY_1620, OVERLAY_1920, MARKET, STUDIO, CREDIT]:
        if not path.exists():
            raise SystemExit(f"MISSING {path}")
    only = None
    if len(__import__("sys").argv) > 1:
        only = __import__("sys").argv[1]
    report = {}
    if only in (None, "ep1"):
        report["ep1"] = assemble_ep1()
    if only in (None, "ep2"):
        report["ep2"] = assemble_ep2()
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
