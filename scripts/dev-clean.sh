#!/usr/bin/env bash
# Explicit clean start. npm run dev keeps the Next.js cache.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "[dev] Removing .next because a clean start was requested"
rm -rf .next
exec bash "${ROOT}/scripts/dev-server.sh"
