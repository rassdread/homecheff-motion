#!/usr/bin/env python3
"""Send-once Rasta twenty-line variants for phase 5.1F.36. Does not overwrite earlier masters."""
from __future__ import annotations

import json
import os
import subprocess
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
CLAIM = ROOT / ".local-media/orders/speech/local-episode-onder-de-lampen/audio-v6"
LEDGER = ROOT / ".local-media/orders/approved-opening/production-ledger.json"
VOICE = "GLpuYaUYNnusyOVvP3PM"
VARIANTS = {
    "a": "Twintig…? Brother… ik mag er maar vijf.",
    "b": "Twintig…? Broeder… ik mag er maar vijf.",
}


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


def speak(variant: str, text: str) -> dict:
    out = SPEECH / f"v6-twenty-{variant}.mp3"
    record_file = CLAIM / f"twenty-{variant}.json"
    if record_file.exists() and out.exists():
        existing = json.loads(record_file.read_text())
        if existing.get("status") == "COMPLETED":
            print(json.dumps({"duplicate": True, "sent": False, "variant": variant, "file": str(out)}))
            return existing
    key = (os.environ.get("ELEVENLABS_API_KEY") or "").strip()
    if not key:
        raise SystemExit("KEY_MISSING")
    draft = {
        "lineId": "twenty",
        "variant": variant,
        "speakerId": "rasta",
        "voiceId": VOICE,
        "modelId": "eleven_multilingual_v2",
        "text": text,
        "status": "SUBMITTED",
        "sent": True,
        "at": datetime.now(timezone.utc).isoformat(),
    }
    record_file.write_text(json.dumps(draft, indent=2) + "\n")
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}",
        data=json.dumps(
            {
                "text": text,
                "model_id": "eleven_multilingual_v2",
                "voice_settings": {
                    "stability": 0.58,
                    "similarity_boost": 0.86,
                    "style": 0.12,
                    "use_speaker_boost": True,
                },
            }
        ).encode("utf-8"),
        headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        audio = response.read()
        provider_ref = response.headers.get("request-id")
        status = response.status
    if status != 200 or len(audio) < 1500:
        record_file.write_text(json.dumps({**draft, "status": "FAILED", "httpStatus": status, "providerRef": provider_ref}, indent=2) + "\n")
        raise SystemExit("SPEECH_FAILED")
    out.write_bytes(audio)
    duration = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)], text=True).strip())
    record = {**draft, "status": "COMPLETED", "providerRef": provider_ref, "file": str(out), "durationSeconds": duration, "costUsd": 0.0031}
    record_file.write_text(json.dumps(record, indent=2) + "\n")
    ledger = json.loads(LEDGER.read_text())
    orders = ledger.get("orders") or []
    job_id = f"speech-v6-twenty-{variant}"
    if not any(isinstance(row, dict) and row.get("id") == job_id for row in orders):
        orders.append({"id": job_id, "status": "COMPLETED", "providerRequests": 1, "usd": 0.0031, "provider": "elevenlabs", "model": "eleven_multilingual_v2"})
        known = 0.0
        for row in orders:
            if isinstance(row, dict):
                known += float(row.get("usd") or 0) + float(row.get("listImageUsd") or 0)
        ledger["orders"] = orders
        ledger["knownNewUsd"] = round(known, 4)
        LEDGER.write_text(json.dumps(ledger, indent=2) + "\n")
    print(json.dumps({"ok": True, "variant": variant, "duration": duration, "file": str(out)}))
    return record


def main() -> None:
    load_env()
    CLAIM.mkdir(parents=True, exist_ok=True)
    for variant, text in VARIANTS.items():
        speak(variant, text)


if __name__ == "__main__":
    main()
