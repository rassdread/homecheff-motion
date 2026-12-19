#!/usr/bin/env python3
"""Send-once atelier lipsync for the approved NIET punchline. WAV 44.1 kHz mono."""
from __future__ import annotations

import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30"
P52 = PROD / "prod-52"
DEST = PROD / "deliver-51f6/lipsync/no-atelier"
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen/v3-no-d5374dd99fee46e189c9.mp3"
VIDEO = P52 / "sergio-no-motion/clip.mp4"
LEDGER = ROOT / ".local-media/orders/approved-opening/production-ledger.json"
JOB_ID = "lipsync-51f6-no-atelier"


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


def duration(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True).strip())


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


def append_ledger(order: dict) -> None:
    current = json.loads(LEDGER.read_text()) if LEDGER.exists() else {"orders": []}
    orders = current.get("orders") if isinstance(current.get("orders"), list) else []
    if any(isinstance(row, dict) and row.get("id") == order.get("id") for row in orders):
        return
    orders.append(order)
    known = 0.0
    for row in orders:
        if isinstance(row, dict):
            known += float(row.get("usd") or 0) + float(row.get("listImageUsd") or 0)
    current["orders"] = orders
    current["knownNewUsd"] = round(known, 4)
    LEDGER.write_text(json.dumps(current, indent=2) + "\n")


def main() -> None:
    load_env()
    DEST.mkdir(parents=True, exist_ok=True)
    record_file = DEST / "record.json"
    clip = DEST / "clip.mp4"
    existing = json.loads(record_file.read_text()) if record_file.exists() else None
    if existing and existing.get("status") == "COMPLETED" and clip.exists():
        print(json.dumps({"id": JOB_ID, "duplicate": True, "sent": False}))
        return
    if existing and existing.get("taskId") and existing.get("status") == "RUNNING":
        task_id = str(existing["taskId"])
        credits = existing.get("credits")
    else:
        packed = DEST / "source.mp4"
        wav = DEST / "speech.wav"
        audio_seconds = duration(SPEECH)
        video_seconds = duration(VIDEO)
        target = max(audio_seconds + 0.25, 1.2)
        length = min(video_seconds, target)
        subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-i", str(VIDEO), "-t", f"{length:.2f}", "-an", "-vf", "fps=24,scale=1080:1920,format=yuv420p", "-c:v", "libx264", "-profile:v", "main", "-level", "4.0", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "24", "-movflags", "+faststart", str(packed)])
        subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-threads", "2", "-i", str(SPEECH), "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", str(wav)])
        video_url = public_file(packed)
        audio_url = public_file(wav)
        ok, status, created = vidu("POST", "/ent/v2/lip-sync", {"video_url": video_url, "audio_url": audio_url})
        task_id = created.get("task_id")
        if not ok or not isinstance(task_id, str):
            record_file.write_text(json.dumps({"id": JOB_ID, "status": "REJECTED", "retry": False, "httpStatus": status, "providerMessage": created.get("message")}, indent=2) + "\n")
            raise SystemExit("VIDU_REJECTED")
        credits = created.get("credits") if isinstance(created.get("credits"), (int, float)) else None
        record_file.write_text(json.dumps({"id": JOB_ID, "status": "RUNNING", "taskId": task_id, "credits": credits, "sent": True, "startedAt": datetime.now(timezone.utc).isoformat()}, indent=2) + "\n")
        print(json.dumps({"id": JOB_ID, "taskId": task_id, "sent": True}))
    url = None
    started = time.time()
    while time.time() - started < 300:
        time.sleep(5)
        _, _, polled = vidu("GET", f"/ent/v2/tasks/{task_id}/creations")
        state = str(polled.get("state") or "")
        if isinstance(polled.get("credits"), (int, float)):
            credits = polled.get("credits")
        creations = polled.get("creations") or []
        if creations and isinstance(creations[0], dict) and isinstance(creations[0].get("url"), str):
            url = creations[0]["url"]
        if state == "success" and url:
            break
        if state in {"failed", "error"}:
            record_file.write_text(json.dumps({"id": JOB_ID, "status": "FAILED", "taskId": task_id, "retry": False, "errCode": polled.get("err_code"), "credits": credits}, indent=2) + "\n")
            raise SystemExit("VIDU_FAILED")
    if not url:
        record_file.write_text(json.dumps({"id": JOB_ID, "status": "RUNNING", "taskId": task_id, "retry": False, "credits": credits}, indent=2) + "\n")
        raise SystemExit("STILL_RUNNING")
    with urllib.request.urlopen(url, timeout=60) as response:
        clip.write_bytes(response.read())
    probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(clip)], text=True))
    video = next((s for s in probe.get("streams", []) if s.get("codec_type") == "video"), {})
    usd = round(float(credits) * 0.005, 4) if credits is not None else None
    record_file.write_text(json.dumps({"id": JOB_ID, "status": "COMPLETED", "taskId": task_id, "credits": credits, "usd": usd, "inspected": {"width": video.get("width"), "height": video.get("height"), "duration": float(video.get("duration") or probe.get("format", {}).get("duration") or 0)}, "retry": False}, indent=2) + "\n")
    append_ledger({"id": JOB_ID, "status": "COMPLETED", "providerRequests": 1, "credits": credits, "usd": usd, "width": video.get("width"), "height": video.get("height"), "duration": float(video.get("duration") or 0)})
    print(json.dumps({"id": JOB_ID, "ok": True, "credits": credits, "usd": usd}))


if __name__ == "__main__":
    main()
