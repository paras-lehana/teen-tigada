#!/usr/bin/env bash
# Full local gate for the starter kit (and for the product built on it): the whole verify chain,
# then the Playwright journeys and axe scans against a fresh production build on port 8080.
#
# Why the port check: playwright.config.ts reuses any server already answering on :8080, so a
# stale build or another project there would be tested instead of this one and pass or fail for
# the wrong reason. The script prints what holds the port and stops; it never kills anything
# (stop that one process yourself, by its PID).
#
# Usage: scripts/kit-check.sh            (from anywhere; runs at the repository root)
set -euo pipefail
cd "$(dirname "$0")/.."

PORT=8080
NODE_MAJOR_MIN=24

fail() { echo "KIT-CHECK FAILED: $1" >&2; exit 1; }

# Prints the listening process for PORT, with whatever tool this system has.
who_listens() {
  if command -v ss >/dev/null 2>&1; then
    ss -ltnp "sport = :${PORT}" 2>/dev/null | tail -n +2
  elif command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"${PORT}" -sTCP:LISTEN 2>/dev/null || true
  elif command -v netstat >/dev/null 2>&1; then
    # Windows (Git Bash): netstat -ano prints the PID last; tasklist names it.
    local pids
    pids=$(netstat -ano 2>/dev/null | grep -E "[:.]${PORT}[[:space:]].*LISTEN" | awk '{print $NF}' | sort -u || true)
    for pid in ${pids}; do
      echo "PID ${pid}: $(tasklist //FI "PID eq ${pid}" //FO CSV //NH 2>/dev/null | head -n 1)"
    done
  fi
}

echo "--> Node ${NODE_MAJOR_MIN} or newer"
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "${NODE_MAJOR}" -ge "${NODE_MAJOR_MIN}" ] || fail "Node ${NODE_MAJOR} found; ${NODE_MAJOR_MIN}+ is required"

echo "--> dependencies installed"
[ -d node_modules ] || fail "no node_modules; run npm ci (or npm install) first"

echo "--> nothing stale answers on :${PORT}"
HOLDER=$(who_listens)
ANSWER=$(curl -s -m 3 "http://localhost:${PORT}/api/health" || true)
if [ -n "${HOLDER}" ] || [ -n "${ANSWER}" ]; then
  echo "    something already holds :${PORT}:" >&2
  [ -z "${HOLDER}" ] || echo "${HOLDER}" | sed 's/^/    /' >&2
  [ -z "${ANSWER}" ] || echo "    /api/health answered: ${ANSWER}" >&2
  fail "stop that process (by its PID only, never every node process) and run this again"
fi

echo "--> verify (type-check, lint, format, duplicates, tests with coverage, build)"
npm run verify

echo "--> e2e: journeys and axe scans on the fresh build (offline, no gateway)"
# A set E2E_BASE_URL would aim the suite at a deployment; this check is about the local build.
env -u E2E_BASE_URL npm run e2e || fail "e2e failed; if browsers are missing run: npx playwright install chromium"

echo "==> kit-check passed"
