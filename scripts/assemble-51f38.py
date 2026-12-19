#!/usr/bin/env python3
"""Repair Onder de lampen audio as v7.1. Keeps v7 picture and earlier masters."""
from __future__ import annotations

import hashlib
import json
import math
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
P37 = PROD / "prod-51f37"
P38 = PROD / "prod-51f38"
OUT = P38 / "deliver"
STEMS = P38 / "stems"
CLIP = ROOT / ".local-media/orders/approved-opening/clip"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
MEDIA = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private")
AUDIO_SECONDS = 46.186
PLAN = P37 / "finish-plan.json"

LINES = [
    {"id": "hello", "speaker": "DESIGNER", "speakerId": "designer", "text": "Hé Rasta… ik verkoop ook boompjes op HomeCheff.", "start": 5.600, "end": 8.804, "file": "hello-15e994b4a8ee7242e6be.mp3", "variant": "hello-15e994b4a8ee7242e6be"},
    {"id": "count", "speaker": "Rasta", "speakerId": "rasta", "text": "Serieus?! Hoeveel heb je er?", "start": 9.084, "end": 10.756, "file": "count-f15696c041bb8026a4da.mp3", "variant": "count-f15696c041bb8026a4da"},
    {"id": "lamps", "speaker": "DESIGNER", "speakerId": "designer", "text": "Een stuk of twintig… allemaal binnen, onder de lampen.", "start": 11.036, "end": 14.333, "file": "lamps-8c32a638fa40349f82bc.mp3", "variant": "lamps-8c32a638fa40349f82bc"},
    {"id": "twenty", "speaker": "Rasta", "speakerId": "rasta", "text": "Twintig…? Brother… ik mag er maar vijf.", "start": 14.613, "end": 17.167, "file": "v6-twenty-a.mp3", "variant": "v6-twenty-a"},
    {"id": "self", "speaker": "DESIGNER", "speakerId": "designer", "text": "En ik draai ze allemaal zelf… heb er nét nog eentje gedraaid.", "start": 18.051, "end": 21.999, "file": "v4-self-9cde875343d4fae54d3c.mp3", "variant": "v4-self-9cde875343d4fae54d3c"},
    {"id": "same", "speaker": "Rasta", "speakerId": "rasta", "text": "Ja, maar ik kan óók zelf draaien, hoor!", "start": 22.279, "end": 25.065, "file": "v4-same-08da9086edf47058c172.mp3", "variant": "v4-same-08da9086edf47058c172"},
    {"id": "cheff", "speaker": "CHEFF", "speakerId": "cheff", "text": "Mon dieu… laat maar zien die boompjes dan!", "start": 25.345, "end": 27.481, "file": "v3-added-cheff-91bb5db85d77965afbdf.mp3", "variant": "v3-added-cheff-91bb5db85d77965afbdf"},
    {"id": "come", "speaker": "DESIGNER", "speakerId": "designer", "text": "Kom… loop maar mee.", "start": 27.761, "end": 29.433, "file": "come-b02a5cf0657dc2fcf5ae.mp3", "variant": "come-b02a5cf0657dc2fcf5ae"},
    {"id": "bow", "speaker": "Rasta", "speakerId": "rasta", "text": "Dus als ik er ook zo'n strikje om doe…", "start": 29.713, "end": 31.896, "file": "bow-193f0a5db3a74e4b8bdf.mp3", "variant": "bow-193f0a5db3a74e4b8bdf"},
    {"id": "no", "speaker": "Sergio", "speakerId": "sergio", "text": "Nee broer… gaan we niet doen.", "spoken": "Nee broer… gaan we nie doen.", "start": 32.176, "end": 34.176, "file": "v5-no.mp3", "variant": "v5-no"},
    {"id": "close", "speaker": "Sergio", "speakerId": "sergio", "text": "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff. Ook zo'n video maken? HomeCheff Studio.", "start": 36.156, "end": 44.716, "file": "close-93e6999bf07e53211780.mp3", "variant": "close-93e6999bf07e53211780"},
]

VIDEOS = [
    "onder-de-lampen-preview-v7.mp4",
    "onder-de-lampen-clean-v7.mp4",
    "onder-de-lampen-branded-v7.mp4",
    "onder-de-lampen-subtitled-v7.mp4",
    "onder-de-lampen-subonly-v7.mp4",
]


def run(cmd: list[str]) -> None:
    subprocess.check_call(cmd)


def probe_duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def ebur128(path: Path) -> dict[str, float | None]:
    proc = subprocess.run(["ffmpeg", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    summary = proc.stderr.split("Summary:")[-1]

    def grab(label: str) -> float | None:
        import re
        match = re.search(rf"{label}:\s+(-?[0-9.]+)", summary)
        return float(match.group(1)) if match else None

    return {"I": grab("I"), "LRA": grab("LRA"), "TP": grab("Peak")}


def write_progress(step: str, extra: dict | None = None) -> None:
    payload = {"phase": "5.1F.38", "step": step, **(extra or {})}
    (P38 / "progress-51f38.json").write_text(json.dumps(payload, indent=2) + "\n")


def process_line(src: Path, dest: Path, gain: dict, extra_db: float = 0.0) -> None:
    filters = [f"highpass=f={int(gain['highpassHz'])}", "aresample=48000", "aformat=channel_layouts=stereo"]
    if gain["denoise"]:
        filters.append("afftdn=nr=8:nf=-30")
    filters.append("equalizer=f=180:t=q:w=1.1:g=-1.5")
    filters.append("equalizer=f=3200:t=q:w=1.2:g=1.8")
    if gain["deess"]:
        filters.append("equalizer=f=6500:t=q:w=1.4:g=-2.5")
    if gain["compress"]:
        filters.append("acompressor=threshold=-18dB:ratio=2.4:attack=12:release=120:makeup=1.5")
    else:
        filters.append("acompressor=threshold=-16dB:ratio=1.8:attack=15:release=140:makeup=1")
    filters.append(f"volume={float(gain['gainDb']) + extra_db}dB")
    filters.append("afade=t=in:st=0:d=0.012")
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-af", ",".join(filters), str(dest)])


def build_stems(plan: dict, cheff_adjust_db: float = 0.0) -> dict[str, Path]:
    STEMS.mkdir(parents=True, exist_ok=True)
    gains = {row["id"]: row for row in plan["dialogue"]}
    processed = []
    for line in LINES:
        dest = STEMS / f"line-{line['id']}.wav"
        extra = cheff_adjust_db if line["id"] == "cheff" else 0.0
        process_line(SPEECH / line["file"], dest, gains[line["id"]], extra)
        processed.append((line, dest))

    dialogue = STEMS / "dialogue-v71.wav"
    inputs: list[str] = []
    filters: list[str] = []
    labels: list[str] = []
    for index, (line, dest) in enumerate(processed):
        inputs += ["-i", str(dest)]
        delay = int(round(line["start"] * 1000))
        filters.append(f"[{index}:a]adelay={delay}|{delay}[s{index}]")
        labels.append(f"[s{index}]")
    filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=longest:normalize=0,atrim=0:{AUDIO_SECONDS:.3f},apad=whole_dur={AUDIO_SECONDS:.3f}[a]")
    run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filters), "-map", "[a]", "-ar", "48000", "-ac", "2", str(dialogue)])

    music = STEMS / "music-v71.wav"
    speech_expr = "+".join([f"between(t,{line['start']:.3f},{line['end']:.3f})" for line in LINES])
    silence_expr = "between(t,32.176,32.400)+between(t,34.176,36.156)"
    duck = 10 ** (-float(plan["musicDuckDb"]) / 20)
    music_filter = (
        f"aresample=48000,aformat=channel_layouts=stereo,"
        f"volume='if({silence_expr},0,if({speech_expr},{duck:.4f},1))':eval=frame,"
        f"afade=t=in:st=0:d=0.08,afade=t=out:st=45.70:d=0.48"
    )
    run(["ffmpeg", "-y", "-v", "error", "-i", str(SPEECH / "music-v4.mp3"), "-af", music_filter, "-t", f"{AUDIO_SECONDS:.3f}", str(music)])

    ambience = STEMS / "ambience-v71.wav"
    garden = MEDIA / "sfx-garden.mp3"
    ambience_filter = (
        "aresample=48000,aformat=channel_layouts=stereo,aloop=loop=-1:size=2e9,"
        "atrim=0:46.186,asetpts=N/SR/TB,"
        "volume='if(lt(t,29.40),0.34,if(lt(t,32.176),0.16,if(lt(t,36.156),0,0.12)))':eval=frame,"
        "afade=t=in:st=0:d=0.12,afade=t=out:st=29.10:d=0.50"
    )
    run(["ffmpeg", "-y", "-v", "error", "-i", str(garden), "-af", ambience_filter, "-t", f"{AUDIO_SECONDS:.3f}", str(ambience)])

    effects = STEMS / "effects-v71.wav"
    water = MEDIA / "sfx-lamp-water.mp3"
    heels = MEDIA / "sfx-lamp-heels.mp3"
    door = MEDIA / "sfx-lamp-door.mp3"
    atelier = SPEECH / "atelier-transition.mp3"
    fx_inputs = ["-i", str(water), "-i", str(heels), "-i", str(heels), "-i", str(door), "-i", str(atelier)]
    fx_filters = [
        "[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.42,afade=t=out:st=2.45:d=0.35,atrim=0:2.80,apad=whole_dur=46.186[water]",
        "[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.28,adelay=2600|2600,afade=t=in:st=2.60:d=0.35,afade=t=out:st=5.35:d=0.40,atrim=0:5.80[heelsA]",
        "[2:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.22,adelay=27780|27780,afade=t=out:st=1.40:d=0.30,atrim=0:29.40[heelsB]",
        "[3:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.30,adelay=29200|29200[door]",
        "[4:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.22,adelay=29380|29380[atelier]",
        "[water][heelsA][heelsB][door][atelier]amix=inputs=5:duration=longest:normalize=0,atrim=0:46.186,apad=whole_dur=46.186,volume='if(between(t,32.176,36.156),0,1)':eval=frame[fx]",
    ]
    run(["ffmpeg", "-y", "-v", "error", *fx_inputs, "-filter_complex", ";".join(fx_filters), "-map", "[fx]", "-ar", "48000", "-ac", "2", str(effects)])
    return {"dialogue": dialogue, "music": music, "ambience": ambience, "effects": effects}


def mix_master(stems: dict[str, Path], plan: dict) -> Path:
    premix = STEMS / "premix-v71.wav"
    run([
        "ffmpeg", "-y", "-v", "error",
        "-i", str(stems["music"]), "-i", str(stems["ambience"]), "-i", str(stems["effects"]), "-i", str(stems["dialogue"]),
        "-filter_complex",
        "[0:a]volume=1.0[m];[1:a]volume=1.0[a];[2:a]volume=1.0[f];[3:a]volume=1.0[d];"
        f"[m][a][f][d]amix=inputs=4:duration=longest:normalize=0,atrim=0:{AUDIO_SECONDS:.3f},alimiter=limit=0.89[pre]",
        "-map", "[pre]", str(premix),
    ])
    measured = ebur128(premix)
    (STEMS / "premix-loudness.json").write_text(json.dumps(measured, indent=2) + "\n")
    target = float(plan["masterLufs"])
    current = measured["I"] if measured["I"] is not None else -20.0
    gain = target - current
    master = SPEECH / "complete-v71.wav"
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(premix),
        "-af", f"volume={gain:.2f}dB,alimiter=limit=0.84:attack=5:release=50,loudnorm=I={target}:TP={plan['truePeakDb']}:LRA=8:linear=true",
        "-ar", "48000", "-ac", "2", "-t", f"{AUDIO_SECONDS:.3f}", str(master),
    ])
    final = ebur128(master)
    if final["I"] is None or final["I"] > -14.0 or final["I"] < -16.2 or (final["TP"] is not None and final["TP"] > -1.0):
        adjust = -15.0 - (final["I"] or -15.0)
        corrected = STEMS / "master-corrected.wav"
        run(["ffmpeg", "-y", "-v", "error", "-i", str(master), "-af", f"volume={adjust:.2f}dB,alimiter=limit=0.79", "-t", f"{AUDIO_SECONDS:.3f}", str(corrected)])
        corrected.replace(master)
    run(["ffmpeg", "-y", "-v", "error", "-i", str(master), "-c:a", "libmp3lame", "-q:a", "2", str(SPEECH / "complete-v71.mp3")])
    phone = STEMS / "phone-sim-v71.wav"
    mono = STEMS / "mono-v71.wav"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(master), "-af", "highpass=f=300,lowpass=f=3400,acompressor=threshold=-18dB:ratio=2:attack=10:release=80", str(phone)])
    run(["ffmpeg", "-y", "-v", "error", "-i", str(master), "-ac", "1", str(mono)])
    return master


def speaker_levels(dialogue: Path) -> dict[str, float]:
    levels: dict[str, list[float]] = {}
    for line in LINES:
        dest = STEMS / f"measure-{line['id']}.wav"
        run(["ffmpeg", "-y", "-v", "error", "-ss", f"{line['start']:.3f}", "-t", f"{max(0.2, line['end'] - line['start']):.3f}", "-i", str(dialogue), str(dest)])
        measured = ebur128(dest)
        levels.setdefault(line["speakerId"], []).append(measured["I"] if measured["I"] is not None else -70.0)
    return {speaker: sum(values) / len(values) for speaker, values in levels.items()}


def mux_videos(master: Path) -> dict[str, str]:
    delivered = {}
    for name in VIDEOS:
        src = CLIP / name
        dest_name = name.replace("-v7.mp4", "-v71.mp4")
        dest = OUT / dest_name
        run([
            "ffmpeg", "-y", "-v", "error", "-i", str(src), "-i", str(master),
            "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-t", f"{AUDIO_SECONDS:.3f}", "-movflags", "+faststart", str(dest),
        ])
        shutil.copy2(dest, CLIP / dest_name)
        delivered[dest_name] = str(CLIP / dest_name)
    return delivered


def write_registry(stems: dict[str, Path], master: Path) -> Path:
    assets = [
        {
            "audioId": "onder-de-lampen:dialogue-v71",
            "projectId": "local-episode-onder-de-lampen",
            "customerId": "local-steve",
            "kind": "DIALOGUE",
            "sourceFiles": [line["file"] for line in LINES],
            "sourceVersions": [line["variant"] for line in LINES],
            "spokenLineIds": [line["id"] for line in LINES],
            "containsMusic": False,
            "containsEffects": False,
            "duration": probe_duration(stems["dialogue"]),
            "sampleRate": 48000,
            "timelineVersion": "v7",
            "checksum": sha256(stems["dialogue"]),
            "generationMethod": "local-dialogue-place",
            "rightsStatus": "unverified",
        },
        {
            "audioId": "onder-de-lampen:music-v71",
            "projectId": "local-episode-onder-de-lampen",
            "customerId": "local-steve",
            "kind": "MUSIC",
            "sourceFiles": ["music-v4.mp3", "reggae-cc0-oga.mp3"],
            "sourceVersions": ["music-v4", "alex-mcculloch-regea-cc0"],
            "spokenLineIds": [],
            "containsMusic": True,
            "containsEffects": False,
            "duration": probe_duration(stems["music"]),
            "sampleRate": 48000,
            "timelineVersion": "v7",
            "checksum": sha256(stems["music"]),
            "generationMethod": "local-music-duck",
            "rightsStatus": "cc0",
        },
        {
            "audioId": "onder-de-lampen:ambience-v71",
            "projectId": "local-episode-onder-de-lampen",
            "customerId": "local-steve",
            "kind": "AMBIENCE",
            "sourceFiles": ["sfx-garden.mp3"],
            "sourceVersions": ["cc0-forest-ambience"],
            "spokenLineIds": [],
            "containsMusic": False,
            "containsEffects": False,
            "duration": probe_duration(stems["ambience"]),
            "sampleRate": 48000,
            "timelineVersion": "v7.1",
            "checksum": sha256(stems["ambience"]),
            "generationMethod": "local-garden-loop",
            "rightsStatus": "cc0",
        },
        {
            "audioId": "onder-de-lampen:effects-v71",
            "projectId": "local-episode-onder-de-lampen",
            "customerId": "local-steve",
            "kind": "SOUND_EFFECTS",
            "sourceFiles": ["sfx-lamp-water.mp3", "sfx-lamp-heels.mp3", "sfx-lamp-door.mp3", "atelier-transition.mp3"],
            "sourceVersions": ["cc0-water", "cc0-heels", "cc0-door", "atelier-transition"],
            "spokenLineIds": [],
            "containsMusic": False,
            "containsEffects": True,
            "duration": probe_duration(stems["effects"]),
            "sampleRate": 48000,
            "timelineVersion": "v7.1",
            "checksum": sha256(stems["effects"]),
            "generationMethod": "local-clean-effects",
            "rightsStatus": "cc0",
        },
        {
            "audioId": "onder-de-lampen:master-v71",
            "projectId": "local-episode-onder-de-lampen",
            "customerId": "local-steve",
            "kind": "MASTER_AUDIO",
            "sourceFiles": ["dialogue-v71.wav", "music-v71.wav", "ambience-v71.wav", "effects-v71.wav"],
            "sourceVersions": ["v7.1"],
            "spokenLineIds": [line["id"] for line in LINES],
            "containsMusic": True,
            "containsEffects": True,
            "duration": probe_duration(master),
            "sampleRate": 48000,
            "timelineVersion": "v7.1",
            "checksum": sha256(master),
            "generationMethod": "local-master-mix",
            "rightsStatus": "unverified",
        },
        {
            "audioId": "onder-de-lampen:effects-contaminated",
            "projectId": "local-episode-onder-de-lampen",
            "customerId": "local-steve",
            "kind": "MIXED_AUDIO",
            "sourceFiles": ["effects.mp3"],
            "sourceVersions": ["speech-preview-old-timeline"],
            "spokenLineIds": ["hello", "count", "lamps", "twenty", "self", "same", "come", "bow", "no", "close"],
            "containsMusic": False,
            "containsEffects": True,
            "duration": probe_duration(SPEECH / "effects.mp3"),
            "sampleRate": 44100,
            "timelineVersion": "speech-preview-old",
            "checksum": sha256(SPEECH / "effects.mp3"),
            "generationMethod": "legacy-effects-plus-speech",
            "rightsStatus": "unverified",
        },
    ]
    path = OUT / "audio-provenance-v71.json"
    path.write_text(json.dumps({"projectId": "local-episode-onder-de-lampen", "assets": assets}, indent=2) + "\n")
    shutil.copy2(path, CLIP / "onder-de-lampen-audio-provenance-v71.json")
    return path


def main() -> None:
    P38.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    STEMS.mkdir(parents=True, exist_ok=True)
    (P38 / "qc").mkdir(parents=True, exist_ok=True)
    write_progress("preserve")
    preserved = P38 / "qc" / "effects-contaminated-original.mp3"
    if not preserved.exists():
        shutil.copy2(SPEECH / "effects.mp3", preserved)
    for name in VIDEOS + ["onder-de-lampen-audio-v7.wav", "onder-de-lampen-cover-v7.jpg", "onder-de-lampen-nl-v7.srt"]:
        src = CLIP / name
        if src.exists():
            shutil.copy2(src, P38 / "qc" / f"preserved-{name}")

    plan = json.loads(PLAN.read_text())
    write_progress("stems")
    stems = build_stems(plan)
    levels = speaker_levels(stems["dialogue"])
    (STEMS / "speaker-levels.json").write_text(json.dumps(levels, indent=2) + "\n")
    others = [levels[key] for key in ("rasta", "designer", "sergio") if key in levels]
    cheff_adjust = 0.0
    if others and "cheff" in levels:
        median = sorted(others)[len(others) // 2]
        if levels["cheff"] > median + 2.0:
            cheff_adjust = max(-3.5, median - levels["cheff"])
            stems = build_stems(plan, cheff_adjust)
            levels = speaker_levels(stems["dialogue"])
            (STEMS / "speaker-levels.json").write_text(json.dumps({"levels": levels, "cheffAdjustDb": cheff_adjust}, indent=2) + "\n")

    write_progress("master", {"cheffAdjustDb": cheff_adjust, "levels": levels})
    master = mix_master(stems, plan)
    write_progress("mux")
    videos = mux_videos(master)
    shutil.copy2(CLIP / "onder-de-lampen-cover-v7.jpg", CLIP / "onder-de-lampen-cover-v71.jpg")
    shutil.copy2(CLIP / "onder-de-lampen-cover-v7.jpg", OUT / "onder-de-lampen-cover-v71.jpg")
    shutil.copy2(CLIP / "onder-de-lampen-nl-v7.srt", CLIP / "onder-de-lampen-nl-v71.srt")
    shutil.copy2(CLIP / "onder-de-lampen-nl-v7.srt", OUT / "onder-de-lampen-nl-v71.srt")
    for src, dest_name in (
        (stems["dialogue"], "onder-de-lampen-dialogue-v71.wav"),
        (stems["music"], "onder-de-lampen-music-v71.wav"),
        (stems["effects"], "onder-de-lampen-effects-v71.wav"),
        (stems["ambience"], "onder-de-lampen-ambience-v71.wav"),
        (master, "onder-de-lampen-audio-v71.wav"),
    ):
        shutil.copy2(src, CLIP / dest_name)
        shutil.copy2(src, OUT / dest_name)
        mp3_name = dest_name.replace(".wav", ".mp3")
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-c:a", "libmp3lame", "-q:a", "2", str(SPEECH / mp3_name.replace("onder-de-lampen-", "").replace("-v71", "-v71"))])

    speech_copies = {
        "dialogue-v71.mp3": stems["dialogue"],
        "music-v71.mp3": stems["music"],
        "effects-v71.mp3": stems["effects"],
        "ambience-v71.mp3": stems["ambience"],
        "effects-clean.mp3": stems["effects"],
    }
    for name, src in speech_copies.items():
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-c:a", "libmp3lame", "-q:a", "2", str(SPEECH / name)])

    timeline = {
        "duration": AUDIO_SECONDS,
        "base": "v7-picture",
        "audio": str(master),
        "picture": "delivered v7 video streams copied without re-encode",
        "excluded": ["effects.mp3"],
        "lines": LINES,
        "stems": {key: str(path) for key, path in stems.items()},
        "cheffAdjustDb": cheff_adjust,
        "speakerLevels": levels,
    }
    (OUT / "timeline-v71.json").write_text(json.dumps(timeline, indent=2) + "\n")
    shutil.copy2(OUT / "timeline-v71.json", CLIP / "onder-de-lampen-timeline-v71.json")
    registry = write_registry(stems, master)
    report = {
        "videos": videos,
        "master": str(master),
        "loudness": ebur128(master),
        "durations": {name: probe_duration(CLIP / name) for name in videos},
        "registry": str(registry),
        "cheffAdjustDb": cheff_adjust,
        "v7Preserved": True,
        "effectsOriginalPreserved": (SPEECH / "effects.mp3").exists(),
    }
    (OUT / "assemble-report.json").write_text(json.dumps(report, indent=2) + "\n")
    write_progress("assembled", report)
    print(json.dumps(report))


if __name__ == "__main__":
    main()
