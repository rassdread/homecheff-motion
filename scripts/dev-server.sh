#!/usr/bin/env bash
# One local Next dev server. Keeps the .next cache.
# Wipe that cache only with: npm run dev:clean
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PORT="${PORT:-3000}"

if [[ -z "${NODE_OPTIONS:-}" ]]; then
  export NODE_OPTIONS="--max-old-space-size=1536"
fi

stop_if_ours() {
  local port="$1"
  local pid cwd
  [[ -n "${pid}" ]] || true
  while IFS= read -r pid; do
    [[ -n "${pid}" ]] || continue
    cwd="$(lsof -a -p "${pid}" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' || true)"
    if [[ "${cwd}" == "${ROOT}" ]]; then
      echo "[dev] Stopping the dev server already running for this project on port ${port} (${pid})"
      kill -9 "${pid}" 2>/dev/null || true
    fi
  done < <(lsof -ti tcp:"${port}" -sTCP:LISTEN 2>/dev/null || true)
}

if command -v lsof >/dev/null 2>&1; then
  stop_if_ours "${PORT}"
  if [[ "${PORT}" == "3000" ]]; then
    stop_if_ours 3017
  fi
  sleep 0.2
  OTHER="$(lsof -ti tcp:"${PORT}" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "${OTHER}" ]]; then
    echo "[dev] Port ${PORT} is already used by another program (${OTHER//$'\n'/ }). No second dev server was started." >&2
    exit 1
  fi
fi

NEXT_BIN="${ROOT}/node_modules/.bin/next"
if [[ ! -x "${NEXT_BIN}" ]]; then
  echo "[dev] Missing ${NEXT_BIN}. Run: npm install" >&2
  exit 1
fi

echo "[dev] Reusing the Next.js cache in .next"
echo "[dev] Starting one Next.js server at http://localhost:${PORT}"
exec "${NEXT_BIN}" dev -H 127.0.0.1 -p "${PORT}"
