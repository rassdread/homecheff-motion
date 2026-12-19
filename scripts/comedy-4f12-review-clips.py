"""Local review clips for the 4F.12 page. No provider calls."""
import subprocess
from pathlib import Path

ROOT = Path("/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private")
F11 = ROOT / "phase4f9/film/4f11/animatie-muziek.mp4"
F12V = ROOT / "phase4f9/film/4f12/animatie-stemmen.mp4"
F12M = ROOT / "phase4f9/film/4f12/animatie-muziek.mp4"
BOSSA = ROOT / "phase4f9/film/bossa-nova-cc0.mp3"
REGGAE = ROOT / "phase4f9/film/reggae-cc0-oga.mp3"
OUT = ROOT / "phase4f9/film/4f12/beoordeling"
OUT.mkdir(parents=True, exist_ok=True)


def run(args: list[str]) -> None:
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def opening(music: Path, music_ss: float, delay: float, dest: Path) -> None:
    delay_ms = int(round(max(0, delay) * 1000))
    run([
        "ffmpeg", "-y", "-t", "8", "-i", str(F12V),
        "-ss", f"{music_ss:.3f}", "-t", "8", "-i", str(music),
        "-filter_complex",
        f"[1:a]aresample=48000,adelay={delay_ms}|{delay_ms},volume=0.34[m];"
        "[0:a]aresample=48000,volume=1[v];"
        "[v][m]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[a]",
        "-map", "0:v", "-map", "[a]",
        "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(dest),
    ])


def slice_video(src: Path, ss: float, length: float, dest: Path) -> None:
    run([
        "ffmpeg", "-y", "-ss", f"{ss:.3f}", "-t", f"{length:.3f}", "-i", str(src),
        "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", dest.as_posix(),
    ])


def best_offset() -> float:
    """Correlate dance motion with reggae onsets. Video and speech stay put."""
    import wave
    import array
    motion = Path("/tmp/f12-motion.wav")
    run(["ffmpeg", "-y", "-t", "5.7", "-i", str(F12V), "-vn", "-ac", "1", "-ar", "8000", str(motion)])
    # Use frame-difference energy from the picture instead of the voice.
    raw = Path("/tmp/f12-diff.txt")
    subprocess.run([
        "ffmpeg", "-t", "5.7", "-i", str(F12V),
        "-vf", "select=not(mod(n\\,2)),scale=160:240,format=gray,tblend=all_mode=difference,signalstats,metadata=print:file=" + str(raw),
        "-an", "-f", "null", "-",
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    energies = []
    for line in raw.read_text(errors="ignore").splitlines():
        if "YAVG" in line:
            energies.append(float(line.split("YAVG=")[1].split()[0]))
    audio = Path("/tmp/f12-reggae.wav")
    run(["ffmpeg", "-y", "-t", "5.7", "-i", str(REGGAE), "-ac", "1", "-ar", "8000", str(audio)])
    with wave.open(str(audio)) as handle:
        samples = array.array("h", handle.readframes(handle.getnframes()))
    hop = 800
    onsets = []
    prev = 0.0
    for index in range(0, len(samples) - hop, hop):
        window = samples[index:index + hop]
        energy = sum(abs(v) for v in window) / hop
        onsets.append(max(0.0, energy - prev))
        prev = energy
    count = min(len(energies), len(onsets))
    best = (0.0, 0.0)
    for lag in range(-6, 7):
        score = 0.0
        used = 0
        for i in range(count):
            j = i + lag
            if 0 <= j < count:
                score += energies[i] * onsets[j]
                used += 1
        if used:
            score /= used
        if score > best[0]:
            best = (score, lag * 0.1)
    zero = 0.0
    used = 0
    for i in range(count):
        zero += energies[i] * onsets[i]
        used += 1
    zero = zero / used if used else 0
    print(f"offset {best[1]:.1f} score {best[0]:.1f} zero {zero:.1f}")
    return best[1]


def sergio() -> None:
    still = Path("/tmp/f12-sergio-still.jpg")
    run(["ffmpeg", "-y", "-ss", "0.6", "-i", str(ROOT / "phase4f9/lipsync/sergio-line-v2.mp4"), "-frames:v", "1", "-update", "1", str(still)])
    for key, name in (("a-droog", "sergio-droog.mp4"), ("b-geamuseerd", "sergio-geamuseerd.mp4"), ("c-sarcastisch", "sergio-sarcastisch.mp4")):
        run([
            "ffmpeg", "-y", "-loop", "1", "-i", str(still),
            "-i", str(ROOT / f"sergio-nl-voice/sergio-line-{key}.mp3"),
            "-t", "2.2", "-vf", "fps=24,scale=1080:1620:flags=lanczos,format=yuv420p",
            "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart",
            str(OUT / name),
        ])


def concat(first: Path, second: Path, dest: Path) -> None:
    listing = OUT / "mondieu.txt"
    listing.write_text(f"file '{first}'\nfile '{second}'\n")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", "-movflags", "+faststart", str(dest)])


def main() -> None:
    offset = best_offset()
    opening(BOSSA, 0, 0, OUT / "muziek-bossa.mp4")
    opening(REGGAE, 0, 0, OUT / "muziek-reggae-begin.mp4")
    opening(REGGAE, 48, 0, OUT / "muziek-reggae-later.mp4")
    opening(REGGAE, 0, offset, OUT / "muziek-reggae-verschoven.mp4")
    old = OUT / "mondieu-oud.mp4"
    new = OUT / "mondieu-nieuw.mp4"
    slice_video(F11, 6.7, 2.7, old)
    slice_video(F12M, 6.7, 2.7, new)
    concat(old, new, OUT / "mondieu-vergelijking.mp4")
    slice_video(F11, 18.125, 2.25, OUT / "mand-oud.mp4")
    slice_video(F12M, 18.125, 2.25, OUT / "mand-nieuw.mp4")
    slice_video(F12M, 25.875, 3.58, OUT / "einddans.mp4")
    sergio()
    print("clips-ready", f"{offset:.1f}")


if __name__ == "__main__":
    main()
