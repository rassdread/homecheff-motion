#!/usr/bin/env python3
"""Send-once Sergio punchline for phase 5.2. Does not overwrite audio v4."""
from __future__ import annotations

import json
import os
import subprocess
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEECH = ROOT / ".local-media/speech/local-episode-onder-de-lampen"
CLAIM = ROOT / ".local-media/orders/speech/local-episode-onder-de-lampen/audio-v5"
OUT = SPEECH / "v5-no.mp3"
RECORD = CLAIM / "punch.json"
VOICE = "1c1Hg7vr1SSa6iuEnDTU"
TEXT = "Nee broer… gaan we nie doen."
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


def main() -> None:
    load_env()
    CLAIM.mkdir(parents=True, exist_ok=True)
    if RECORD.exists() and OUT.exists():
        print(json.dumps({"duplicate": True, "sent": False, "file": str(OUT)}))
        return
    key = (os.environ.get("ELEVENLABS_API_KEY") or "").strip()
    if not key:
        raise SystemExit("KEY_MISSING")
    draft = {
        "lineId": "no",
        "speakerId": "sergio",
        "voiceId": VOICE,
        "modelId": "eleven_v3",
        "text": TEXT,
        "status": "SUBMITTED",
        "sent": True,
        "at": datetime.now(timezone.utc).isoformat(),
    }
    RECORD.write_text(json.dumps(draft, indent=2) + "\n")
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}",
        data=json.dumps(
            {
                "text": TEXT,
                "model_id": "eleven_v3",
                "language_code": "nl",
                "voice_settings": {
                    "stability": 0.42,
                    "similarity_boost": 0.82,
                    "style": 0.28,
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
        RECORD.write_text(json.dumps({**draft, "status": "FAILED", "httpStatus": status, "providerRef": provider_ref}, indent=2) + "\n")
        raise SystemExit("SPEECH_FAILED")
    OUT.write_bytes(audio)
    duration = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(OUT)], text=True).strip())
    record = {**draft, "status": "COMPLETED", "providerRef": provider_ref, "file": str(OUT), "durationSeconds": duration, "costUsd": 0.0026}
    RECORD.write_text(json.dumps(record, indent=2) + "\n")
    ledger = json.loads(LEDGER.read_text())
    orders = ledger.get("orders") or []
    if not any(isinstance(row, dict) and row.get("id") == "speech-v5-no" for row in orders):
        orders.append({"id": "speech-v5-no", "status": "COMPLETED", "providerRequests": 1, "usd": 0.0026})
        known = 0.0
        for row in orders:
            if isinstance(row, dict):
                known += float(row.get("usd") or 0) + float(row.get("listImageUsd") or 0)
        ledger["orders"] = orders
        ledger["knownNewUsd"] = round(known, 4)
        LEDGER.write_text(json.dumps(ledger, indent=2) + "\n")
    print(json.dumps({"ok": True, "duration": duration, "file": str(OUT)}))


if __name__ == "__main__":
    main()
