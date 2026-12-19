#!/usr/bin/env python3
"""Phase 5.2 send-once Gemini plates and optional Vidu clips. No retries."""
from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PROD = ROOT / ".local-media/orders/approved-opening/prod-51f30/prod-51f36"
LEDGER = ROOT / ".local-media/orders/approved-opening/production-ledger.json"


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


def jpeg_b64(path: Path, max_side: int = 1280) -> tuple[str, str]:
    im = Image.open(path).convert("RGB")
    im.thumbnail((max_side, max_side))
    buf = BytesIO()
    im.save(buf, format="JPEG", quality=88)
    return "image/jpeg", base64.b64encode(buf.getvalue()).decode("ascii")


def last_image(node) -> str | None:
    found: list[str] = []

    def walk(value) -> None:
        if isinstance(value, dict):
            data = value.get("data")
            mime = str(value.get("mime_type") or value.get("mimeType") or "")
            if isinstance(data, str) and len(data) > 8 and mime.startswith("image/"):
                found.append(data)
            for child in value.values():
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    walk(node)
    return found[-1] if found else None


def gemini_plate(job_id: str, images: list[Path], prompt: str) -> None:
    dest = PROD / job_id
    dest.mkdir(parents=True, exist_ok=True)
    record_file = dest / "record.json"
    if record_file.exists():
        print(json.dumps({"id": job_id, "duplicate": True, "sent": False}))
        return
    key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if not key:
        raise SystemExit("KEY_MISSING")
    record = {
        "id": job_id,
        "model": "gemini-nano-banana-3",
        "imageSize": "2K",
        "aspectRatio": "9:16",
        "providerRequests": 1,
        "retries": 0,
        "status": "RUNNING",
        "sent": True,
        "startedAt": datetime.now(timezone.utc).isoformat(),
        "references": [str(p) for p in images],
    }
    record_file.write_text(json.dumps(record, indent=2) + "\n")
    payload_input = []
    for image in images:
        mime, data = jpeg_b64(image)
        payload_input.append({"type": "image", "mime_type": mime, "data": data})
    payload_input.append({"type": "text", "text": prompt})
    started = time.time()
    try:
        import urllib.request

        req = urllib.request.Request(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            data=json.dumps(
                {
                    "model": "gemini-nano-banana-3",
                    "input": payload_input,
                    "response_modalities": ["image"],
                    "response_format": {
                        "type": "image",
                        "mime_type": "image/png",
                        "aspect_ratio": "9:16",
                        "image_size": "2K",
                    },
                    "generation_config": {"thinking_level": "minimal"},
                }
            ).encode("utf-8"),
            headers={"content-type": "application/json", "x-goog-api-key": key},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=180) as response:
            body = json.loads(response.read().decode("utf-8"))
            status = response.status
    except Exception as error:
        record_file.write_text(json.dumps({**record, "status": "UNCLEAR", "retry": False, "error": type(error).__name__, "processingMs": int((time.time() - started) * 1000)}, indent=2) + "\n")
        raise
    if status != 200:
        record_file.write_text(json.dumps({**record, "status": "REJECTED", "retry": False, "httpStatus": status}, indent=2) + "\n")
        raise SystemExit(f"REJECTED {status}")
    image = last_image(body)
    if not image:
        record_file.write_text(json.dumps({**record, "status": "NO_IMAGE", "retry": False}, indent=2) + "\n")
        raise SystemExit("NO_IMAGE")
    raw = base64.b64decode(image)
    plate = dest / "plate.png"
    plate.write_bytes(raw)
    with Image.open(plate) as im:
        width, height = im.size
    record_file.write_text(
        json.dumps(
            {
                **record,
                "status": "COMPLETED",
                "width": width,
                "height": height,
                "calculatedUsd": None,
                "invoicedUsd": None,
                "listImageUsd": 0.0504,
                "processingMs": int((time.time() - started) * 1000),
                "retry": False,
            },
            indent=2,
        )
        + "\n"
    )
    append_ledger({"id": job_id, "status": "COMPLETED", "providerRequests": 1, "imageSize": "2K", "calculatedUsd": None, "listImageUsd": 0.0504})
    print(json.dumps({"id": job_id, "ok": True, "width": width, "height": height}))


def vidu_clip(job_id: str, plate: Path, seconds: int, prompt: str) -> None:
    dest = PROD / job_id
    dest.mkdir(parents=True, exist_ok=True)
    record_file = dest / "record.json"
    if record_file.exists():
        print(json.dumps({"id": job_id, "duplicate": True, "sent": False}))
        return
    key = (os.environ.get("VIDU_API_KEY") or "").strip()
    if not key or os.environ.get("VIDU_ENABLE_REAL_CALLS") != "true":
        raise SystemExit("REAL_PROVIDER_NOT_AUTHORIZED")
    jpeg = BytesIO()
    Image.open(plate).convert("RGB").save(jpeg, format="JPEG", quality=90)
    raw = jpeg.getvalue()
    if len(raw) >= 10 * 1024 * 1024:
        raise SystemExit("IMAGE_TOO_LARGE")
    request = {
        "model": "viduq3-turbo",
        "images": [f"data:image/jpeg;base64,{base64.b64encode(raw).decode('ascii')}"],
        "prompt": prompt,
        "duration": seconds,
        "resolution": "1080p",
        "audio": False,
        "is_rec": False,
        "off_peak": False,
    }
    record = {
        "id": job_id,
        "model": request["model"],
        "resolution": request["resolution"],
        "duration": seconds,
        "audio": False,
        "providerRequests": 1,
        "retries": 0,
        "status": "RUNNING",
        "sent": True,
        "startedAt": datetime.now(timezone.utc).isoformat(),
    }
    record_file.write_text(json.dumps(record, indent=2) + "\n")
    import urllib.request

    base = (os.environ.get("VIDU_BASE_URL") or "https://api.vidu.com").rstrip("/")
    req = urllib.request.Request(
        f"{base}/ent/v2/img2video",
        data=json.dumps(request).encode("utf-8"),
        headers={"content-type": "application/json", "Authorization": f"Token {key}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        created = json.loads(response.read().decode("utf-8"))
        http_status = response.status
    task_id = created.get("task_id")
    if http_status != 200 or not isinstance(task_id, str):
        record_file.write_text(json.dumps({**record, "status": "REJECTED", "retry": False, "httpStatus": http_status}, indent=2) + "\n")
        raise SystemExit("VIDU_REJECTED")
    video_url = ""
    for _ in range(50):
        poll = urllib.request.Request(
            f"{base}/ent/v2/tasks/{task_id}/creations",
            headers={"Authorization": f"Token {key}"},
        )
        with urllib.request.urlopen(poll, timeout=30) as response:
            polled = json.loads(response.read().decode("utf-8"))
        state = str(polled.get("state") or "").lower()
        if state in {"failed", "error"}:
            record_file.write_text(json.dumps({**record, "status": "FAILED", "taskId": task_id, "retry": False}, indent=2) + "\n")
            raise SystemExit("VIDU_FAILED")
        creations = polled.get("creations") or []
        url = creations[0].get("url") if creations else None
        if state == "success" and url:
            video_url = url
            break
        time.sleep(3)
    if not video_url:
        record_file.write_text(json.dumps({**record, "status": "RUNNING", "taskId": task_id, "retry": False}, indent=2) + "\n")
        raise SystemExit("STILL_RUNNING")
    clip = dest / "clip.mp4"
    with urllib.request.urlopen(video_url, timeout=60) as response:
        clip.write_bytes(response.read())
    (dest / "source-url.txt").write_text(video_url + "\n")
    probe = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(clip)], text=True)
    parsed = json.loads(probe)
    video = next((s for s in parsed.get("streams", []) if s.get("codec_type") == "video"), {})
    audio_streams = sum(1 for s in parsed.get("streams", []) if s.get("codec_type") == "audio")
    credits = created.get("credits") if isinstance(created.get("credits"), (int, float)) else seconds * 13
    usd = round(float(credits) * 0.005, 4)
    ok = video.get("width") == 1080 and video.get("height") == 1920 and audio_streams == 0
    record_file.write_text(
        json.dumps(
            {
                **record,
                "status": "COMPLETED" if ok else "CHECK_FAILED",
                "taskId": task_id,
                "credits": credits,
                "usd": usd,
                "inspected": {
                    "width": video.get("width"),
                    "height": video.get("height"),
                    "duration": float(video.get("duration") or parsed.get("format", {}).get("duration") or 0),
                    "audioStreams": audio_streams,
                },
                "retry": False,
            },
            indent=2,
        )
        + "\n"
    )
    append_ledger({"id": job_id, "status": "COMPLETED", "providerRequests": 1, "credits": credits, "usd": usd, "width": video.get("width"), "height": video.get("height"), "duration": float(video.get("duration") or 0), "audioStreams": audio_streams})
    print(json.dumps({"id": job_id, "ok": ok, "credits": credits, "usd": usd}))


def main() -> None:
    load_env()
    PROD.mkdir(parents=True, exist_ok=True)
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "plate":
        job_id = sys.argv[2]
        prompt = sys.argv[3]
        images = [Path(p) for p in sys.argv[4:]]
        gemini_plate(job_id, images, prompt)
        return
    if cmd == "clip":
        vidu_clip(sys.argv[2], Path(sys.argv[3]), int(sys.argv[4]), sys.argv[5])
        return
    raise SystemExit("cmd")


if __name__ == "__main__":
    main()
