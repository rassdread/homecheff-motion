#!/usr/bin/env python3
"""Reburn v7 overlays from existing clean cuts. Does not remount picture or audio."""
from __future__ import annotations

import importlib.util
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("assemble_51f6", ROOT / "scripts/assemble-51f6.py")
MOD = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MOD)


def reburn(tag: str, extra_hold: float) -> None:
    cut = MOD.OUT / tag
    clean = cut / f"onder-de-lampen-clean-{tag}.mp4"
    seconds = MOD.AUDIO_SECONDS + extra_hold
    layers = cut / "layers"
    overlays = MOD.make_overlay_pngs(layers)
    MOD.write_srt(layers / "onder-de-lampen-nl.srt", extra_hold)
    subtitle_rows = MOD.make_subtitle_pngs(layers, extra_hold)
    branded = cut / f"onder-de-lampen-branded-{tag}.mp4"
    subtitled = cut / f"onder-de-lampen-subtitled-{tag}.mp4"
    preview = cut / f"onder-de-lampen-preview-{tag}.mp4"
    MOD.burn_overlays(clean, overlays, branded, seconds, extra_hold, None)
    MOD.burn_overlays(clean, overlays, subtitled, seconds, extra_hold, subtitle_rows)
    shutil.copy2(subtitled, preview)
    for path in (branded, subtitled, preview):
        shutil.copy2(path, MOD.CLIP / path.name)
    print(tag, "reburned")


def main() -> None:
    reburn("v7", 0.0)
    reburn("v7-long", 3.0)


if __name__ == "__main__":
    main()
