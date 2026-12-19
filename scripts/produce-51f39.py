#!/usr/bin/env python3
"""Phase 5.1F.39 send-once Sergio presentation motion and lipsync. No retries."""
from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f39"
P52 = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-52"
LEDGER = ROOT / ".local-media/orders/approved-opening/production-ledger.json"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
PLATE = P52 / "shot-e-close/plate.png"
CLOSE_AUDIO = SPEECH / "close-93e6999bf07e53211780.mp3"
MOTION_ID = "sergio-close-motion-v72"
MOTION_LOCK_ID = "sergio-close-motion-v72-lock"
LIPSYNC_ID = "lipsync-51f39-close"
MOTION_SECONDS = 10

MOTION_PROMPT = (
    "A realistic, relaxed and confident male entrepreneur speaking directly to the camera "
    "in a friendly and authentic conversational manner. Maintain his exact facial identity, "
    "natural skin texture, facial proportions, hairstyle, facial hair, cream polo shirt and "
    "the same workspace, camera angle and lighting. His expression is warm, approachable and "
    "mildly enthusiastic. A subtle genuine smile gradually appears. He maintains comfortable "
    "eye contact with the viewer. His eyes stay open and move naturally with very small gaze "
    "adjustments. Blinking is spontaneous, subtle and infrequent. Avoid repetitive blinking, "
    "rapid double blinks, prolonged eye closure and rhythmic eyelid movements. Do not keep "
    "the eyes closed. His eyebrows respond subtly. His head makes small natural conversational "
    "movements. Include subtle breathing and a calm upright posture. Hands stay relaxed and "
    "mostly still. The mouth stays gently closed or only slightly relaxed; do not mime talking, "
    "because speech will be added later. The performance develops continuously throughout the "
    "shot. No repeated motion cycles. No looping facial animation. No copied movement sequences. "
    "No exaggerated expressions. No artificial staring. No nervous blinking. No sudden eye "
    "movement. No facial distortion. No identity drift. No beauty filter. No rejuvenation. "
    "No camera motion. No background deformation. Keep a stable natural camera perspective "
    "and consistent realistic lighting. The result should feel like a genuine recorded video "
    "of the founder personally introducing his business."
)

LOCKED_PROMPT = (
    MOTION_PROMPT
    + " Locked tripod camera. No orbit, no pan, no tilt, no zoom, no dolly, no handheld shake. "
    "Keep the exact starting framing, window on the left, table and chairs unchanged. "
    "The background stays still. He looks into the camera lens the whole time. "
    "Eyes remain open except for brief natural blinks. Do not close the eyes for a long moment. "
    "Do not turn the head away from the camera."
)


def load_env() -> None:
    for name, override in ((".env", False), (".env.local", True)):
        path = ROOT / name
        if not path.exists():
            continue
        for line in path.read_text().splitlines():
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"')
            if override or key not in os.environ:
                os.environ[key] = value


def write_progress(step: str, extra: dict | None = None) -> None:
    PROD.mkdir(parents=True, exist_ok=True)
    payload = {"phase": "5.1F.39", "step": step, **(extra or {})}
    (PROD / "progress-51f39.json").write_text(json.dumps(payload, indent=2) + "\n")


def duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


def append_ledger(order: dict) -> None:
    current = json.loads(LEDGER.read_text()) if LEDGER.exists() else {"orders": []}
    orders = current.get("orders") if isinstance(current.get("orders"), list) else []
    if any(isinstance(row, dict) and row.get("id") == order.get("id") for row in orders):
        return
    orders.append(order)
    known = 0.0
    for row in orders:
        if not isinstance(row, dict):
            continue
        known += float(row.get("usd") or 0) + float(row.get("listImageUsd") or 0)
    current["orders"] = orders
    current["knownNewUsd"] = round(known, 4)
    LEDGER.write_text(json.dumps(current, indent=2) + "\n")


def vidu(method: str, url_path: str, body: dict | None = None) -> tuple[bool, int, dict]:
    key = (os.environ.get("VIDU_API_KEY") or "").strip()
    if not key or os.environ.get("VIDU_ENABLE_REAL_CALLS") != "true":
        raise SystemExit("REAL_PROVIDER_NOT_AUTHORIZED")
    base = (os.environ.get("VIDU_BASE_URL") or "https://api.vidu.com").rstrip("/")
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Authorization": f"Token {key}"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{base}{url_path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            return True, response.status, json.loads(response.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as error:
        payload = error.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(payload)
        except Exception:
            parsed = {"message": payload[:200]}
        return False, error.code, parsed


def public_file(path: Path) -> str:
    cat = subprocess.run(
        ["curl", "-sS", "-m", "40", "-F", "reqtype=fileupload", "-F", f"fileToUpload=@{path}", "https://catbox.moe/user/api.php"],
        capture_output=True,
        text=True,
    )
    text = (cat.stdout or "").strip()
    if cat.returncode == 0 and text.startswith("https://"):
        return text
    tmp = subprocess.run(
        ["curl", "-sS", "-m", "40", "-F", f"file=@{path}", "https://tmpfiles.org/api/v1/upload"],
        capture_output=True,
        text=True,
    )
    try:
        parsed = json.loads(tmp.stdout or "{}")
    except Exception:
        parsed = {}
    url = str(((parsed.get("data") or {}).get("url") or "")).replace("://tmpfiles.org/", "://tmpfiles.org/dl/")
    if url.startswith("https://tmpfiles.org/dl/"):
        return url
    raise SystemExit(f"UPLOAD_FAILED {text[:80]}")


def poll_creation(task_id: str, seconds: int) -> tuple[str, dict]:
    started = time.time()
    last: dict = {}
    while time.time() - started < seconds:
        _, _, polled = vidu("GET", f"/ent/v2/tasks/{task_id}/creations")
        last = polled
        state = str(polled.get("state") or "").lower()
        creations = polled.get("creations") or []
        url = creations[0].get("url") if creations and isinstance(creations[0], dict) else None
        if state == "success" and isinstance(url, str) and url:
            return url, polled
        if state in {"failed", "error"}:
            return "", polled
        time.sleep(4)
    return "", last


def generate_motion(job_id: str = MOTION_ID, prompt: str = MOTION_PROMPT) -> None:
    dest = PROD / job_id
    dest.mkdir(parents=True, exist_ok=True)
    record_file = dest / "record.json"
    clip = dest / "clip.mp4"
    existing = json.loads(record_file.read_text()) if record_file.exists() else None
    if existing and existing.get("status") == "COMPLETED" and clip.exists():
        print(json.dumps({"id": job_id, "duplicate": True, "sent": False}))
        return
    if existing and existing.get("sent") and existing.get("taskId") and not clip.exists():
        write_progress("motion-resume", {"taskId": existing.get("taskId")})
        url, polled = poll_creation(str(existing["taskId"]), 420)
        if not url:
            raise SystemExit("STILL_RUNNING")
        with urllib.request.urlopen(url, timeout=60) as response:
            clip.write_bytes(response.read())
        finish_motion(dest, existing, str(existing["taskId"]), polled, clip, job_id)
        return
    if existing and existing.get("sent"):
        print(json.dumps({"id": job_id, "duplicate": True, "sent": False, "status": existing.get("status")}))
        return
    key = (os.environ.get("VIDU_API_KEY") or "").strip()
    if not key or os.environ.get("VIDU_ENABLE_REAL_CALLS") != "true":
        raise SystemExit("REAL_PROVIDER_NOT_AUTHORIZED")
    jpeg = BytesIO()
    Image.open(PLATE).convert("RGB").save(jpeg, format="JPEG", quality=90)
    raw = jpeg.getvalue()
    if len(raw) >= 10 * 1024 * 1024:
        raise SystemExit("IMAGE_TOO_LARGE")
    request = {
        "model": "viduq3-turbo",
        "images": [f"data:image/jpeg;base64,{base64.b64encode(raw).decode('ascii')}"],
        "prompt": prompt,
        "duration": MOTION_SECONDS,
        "resolution": "1080p",
        "audio": False,
        "is_rec": False,
        "off_peak": False,
    }
    record = {
        "id": job_id,
        "model": request["model"],
        "resolution": request["resolution"],
        "duration": MOTION_SECONDS,
        "audio": False,
        "providerRequests": 1,
        "retries": 0,
        "status": "RUNNING",
        "sent": True,
        "startedAt": datetime.now(timezone.utc).isoformat(),
        "plate": str(PLATE),
    }
    record_file.write_text(json.dumps(record, indent=2) + "\n")
    write_progress("motion-sent")
    ok, status, created = vidu("POST", "/ent/v2/img2video", request)
    task_id = created.get("task_id")
    if not ok or not isinstance(task_id, str):
        record_file.write_text(json.dumps({**record, "status": "REJECTED", "retry": False, "httpStatus": status}, indent=2) + "\n")
        raise SystemExit("VIDU_REJECTED")
    record_file.write_text(json.dumps({**record, "taskId": task_id, "credits": created.get("credits")}, indent=2) + "\n")
    url, polled = poll_creation(task_id, 420)
    if not url:
        state = str(polled.get("state") or "")
        record_file.write_text(json.dumps({**record, "status": "FAILED" if state.lower() in {"failed", "error"} else "RUNNING", "taskId": task_id, "retry": False}, indent=2) + "\n")
        raise SystemExit("VIDU_FAILED" if state.lower() in {"failed", "error"} else "STILL_RUNNING")
    with urllib.request.urlopen(url, timeout=60) as response:
        clip.write_bytes(response.read())
    (dest / "source-url.txt").write_text(url + "\n")
    finish_motion(dest, record, task_id, {**created, **polled}, clip, job_id)


def finish_motion(dest: Path, record: dict, task_id: str, created: dict, clip: Path, job_id: str = MOTION_ID) -> None:
    probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(clip)], text=True))
    video = next((s for s in probe.get("streams", []) if s.get("codec_type") == "video"), {})
    audio_streams = sum(1 for s in probe.get("streams", []) if s.get("codec_type") == "audio")
    credits = created.get("credits") if isinstance(created.get("credits"), (int, float)) else MOTION_SECONDS * 13
    usd = round(float(credits) * 0.005, 4)
    ok = video.get("width") == 1080 and video.get("height") == 1920 and audio_streams == 0
    payload = {
        **record,
        "status": "COMPLETED" if ok else "CHECK_FAILED",
        "taskId": task_id,
        "credits": credits,
        "usd": usd,
        "inspected": {
            "width": video.get("width"),
            "height": video.get("height"),
            "duration": float(video.get("duration") or probe.get("format", {}).get("duration") or 0),
            "audioStreams": audio_streams,
        },
        "retry": False,
    }
    (dest / "record.json").write_text(json.dumps(payload, indent=2) + "\n")
    append_ledger({
        "id": job_id,
        "status": "COMPLETED",
        "providerRequests": 1,
        "credits": credits,
        "usd": usd,
        "width": video.get("width"),
        "height": video.get("height"),
        "duration": float(video.get("duration") or 0),
        "audioStreams": audio_streams,
        "kind": "technical-repair",
    })
    write_progress("motion-done", {"usd": usd, "ok": ok})
    print(json.dumps({"id": job_id, "ok": ok, "credits": credits, "usd": usd, "duration": payload["inspected"]["duration"]}))


def generate_lipsync() -> None:
    dest = PROD / "lipsync-close"
    dest.mkdir(parents=True, exist_ok=True)
    record_file = dest / "record.json"
    clip = dest / "clip.mp4"
    existing = json.loads(record_file.read_text()) if record_file.exists() else None
    locked = PROD / MOTION_LOCK_ID / "clip.mp4"
    motion = locked if locked.exists() else PROD / MOTION_ID / "clip.mp4"
    if not motion.exists():
        raise SystemExit("MOTION_MISSING")
    if existing and existing.get("status") == "COMPLETED" and clip.exists():
        print(json.dumps({"id": LIPSYNC_ID, "duplicate": True, "sent": False}))
        return
    if existing and existing.get("sent") and existing.get("taskId") and not clip.exists():
        url, polled = poll_creation(str(existing["taskId"]), 360)
        if not url:
            raise SystemExit("STILL_RUNNING")
        with urllib.request.urlopen(url, timeout=60) as response:
            clip.write_bytes(response.read())
        finish_lipsync(dest, existing, str(existing["taskId"]), polled, clip)
        return
    if existing and existing.get("sent"):
        print(json.dumps({"id": LIPSYNC_ID, "duplicate": True, "sent": False, "status": existing.get("status")}))
        return
    packed = dest / "source.mp4"
    wav = dest / "speech.wav"
    audio_seconds = duration(CLOSE_AUDIO)
    video_seconds = duration(motion)
    if video_seconds + 0.04 < audio_seconds:
        raise SystemExit("SOURCE_TOO_SHORT")
    # Keep native timing. Do not stretch or loop a short source.
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error", "-i", str(motion), "-t", f"{video_seconds:.3f}", "-an",
        "-vf", "fps=24,scale=1080:1920,format=yuv420p",
        "-c:v", "libx264", "-profile:v", "main", "-level", "4.0", "-crf", "18", "-preset", "veryfast",
        "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-r", "24", "-movflags", "+faststart",
        str(packed),
    ])
    subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-threads", "2", "-i", str(CLOSE_AUDIO), "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", str(wav)])
    video_url = public_file(packed)
    audio_url = public_file(wav)
    record = {"id": LIPSYNC_ID, "status": "RUNNING", "sent": True, "startedAt": datetime.now(timezone.utc).isoformat(), "video": str(motion), "audio": str(CLOSE_AUDIO)}
    record_file.write_text(json.dumps(record, indent=2) + "\n")
    write_progress("lipsync-sent")
    ok, status, created = vidu("POST", "/ent/v2/lip-sync", {"video_url": video_url, "audio_url": audio_url})
    task_id = created.get("task_id")
    if not ok or not isinstance(task_id, str):
        record_file.write_text(json.dumps({**record, "status": "REJECTED", "retry": False, "httpStatus": status, "providerMessage": created.get("message")}, indent=2) + "\n")
        raise SystemExit("VIDU_REJECTED")
    record_file.write_text(json.dumps({**record, "taskId": task_id, "credits": created.get("credits")}, indent=2) + "\n")
    url, polled = poll_creation(task_id, 360)
    if not url:
        state = str(polled.get("state") or "")
        record_file.write_text(json.dumps({**record, "status": "FAILED" if state.lower() in {"failed", "error"} else "RUNNING", "taskId": task_id, "retry": False}, indent=2) + "\n")
        raise SystemExit("VIDU_FAILED" if state.lower() in {"failed", "error"} else "STILL_RUNNING")
    with urllib.request.urlopen(url, timeout=60) as response:
        clip.write_bytes(response.read())
    finish_lipsync(dest, record, task_id, {**created, **polled}, clip)


def finish_lipsync(dest: Path, record: dict, task_id: str, created: dict, clip: Path) -> None:
    probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(clip)], text=True))
    video = next((s for s in probe.get("streams", []) if s.get("codec_type") == "video"), {})
    credits = created.get("credits") if isinstance(created.get("credits"), (int, float)) else 40
    usd = round(float(credits) * 0.005, 4)
    payload = {
        **record,
        "status": "COMPLETED",
        "taskId": task_id,
        "credits": credits,
        "usd": usd,
        "inspected": {
            "width": video.get("width"),
            "height": video.get("height"),
            "duration": float(video.get("duration") or probe.get("format", {}).get("duration") or 0),
        },
        "retry": False,
    }
    (dest / "record.json").write_text(json.dumps(payload, indent=2) + "\n")
    append_ledger({
        "id": LIPSYNC_ID,
        "status": "COMPLETED",
        "providerRequests": 1,
        "credits": credits,
        "usd": usd,
        "width": video.get("width"),
        "height": video.get("height"),
        "duration": payload["inspected"]["duration"],
        "kind": "technical-repair",
    })
    write_progress("lipsync-done", {"usd": usd})
    print(json.dumps({"id": LIPSYNC_ID, "ok": True, "credits": credits, "usd": usd, "duration": payload["inspected"]["duration"]}))


def main() -> None:
    load_env()
    PROD.mkdir(parents=True, exist_ok=True)
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "motion":
        generate_motion()
        return
    if cmd == "motion-lock":
        generate_motion(MOTION_LOCK_ID, LOCKED_PROMPT)
        return
    if cmd == "lipsync":
        generate_lipsync()
        return
    raise SystemExit("cmd")


if __name__ == "__main__":
    main()
