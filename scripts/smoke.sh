#!/usr/bin/env bash
# Post-deploy smoke test against a base URL (the public origin browsers use, or a local server).
# Fails loudly if the page, the security headers (with no-transform), the health check, the API 404 or one AI call does
# not work, and prints which engine answered (the model, or the labelled offline twin), so a deploy
# that silently fell back to offline is visible. Prints no secrets and no response beyond 300 chars.
#
# Usage: scripts/smoke.sh https://<slug>.example.com      (or: npm run smoke -- <base-url>)
#   SMOKE_AI_PATH  the AI route to call      (default /api/example/summarise, the kit's example job)
#   SMOKE_AI_BODY  its JSON request body     (default: a short text to summarise)
set -euo pipefail
BASE="${1:?usage: smoke.sh <base-url>}"
BASE="${BASE%/}"
AI_PATH="${SMOKE_AI_PATH:-/api/example/summarise}"
DEFAULT_BODY='{"text":"The library opens at nine on weekdays and at ten on Saturdays. It is closed on Sundays and on public holidays. Members can borrow six books at a time for three weeks."}'
AI_BODY="${SMOKE_AI_BODY:-${DEFAULT_BODY}}"

fail() { echo "SMOKE FAILED: $1" >&2; exit 1; }

# Reads JSON on stdin and runs a check written in JavaScript against it as `body`.
check_json() {
  node --input-type=module -e "
    import { text } from 'node:stream/consumers';
    const body = JSON.parse(await text(process.stdin));
    ${1}
  "
}

echo "--> GET / (web app shell)"
curl -fsS -o /dev/null -w "    %{http_code} %{content_type} in %{time_total}s\n" "${BASE}/"

echo "--> security headers on /"
HEADERS="$(curl -fsSI "${BASE}/" | tr -d '\r')"
for header in content-security-policy x-content-type-options referrer-policy; do
  echo "${HEADERS}" | grep -qi "^${header}:" || fail "missing ${header}"
done
echo "${HEADERS}" | grep -i '^content-security-policy:' | grep -q "script-src 'self'" \
  || fail "the CSP does not limit scripts to 'self'"
echo "${HEADERS}" | grep -i '^cache-control:' | grep -q 'no-transform' \
  || fail "the HTML shell must be Cache-Control no-transform (a proxy could inject a script the CSP blocks)"
echo "    CSP, nosniff, referrer policy and no-transform present"

echo "--> GET /api/health"
curl -fsS "${BASE}/api/health" | check_json "
  if (body.status !== 'ok') throw new Error('status is ' + body.status);
  console.log('    version', body.version, '| ai configured:', body.ai?.configured, '| models:', (body.ai?.models ?? []).join(', '));
"

echo "--> GET /api/no-such-route answers JSON 404, not the web page"
STATUS="$(curl -sS -o /dev/null -w '%{http_code} %{content_type}' "${BASE}/api/no-such-route")"
echo "    ${STATUS}"
case "${STATUS}" in
  "404 application/json"*) ;;
  *) fail "unknown API routes must answer a JSON 404" ;;
esac

echo "--> POST ${AI_PATH}"
curl -fsS -X POST "${BASE}${AI_PATH}" -H 'content-type: application/json' -d "${AI_BODY}" | check_json "
  const provenance = body.provenance ?? body.data?.provenance;
  if (provenance === undefined) throw new Error('the answer carries no provenance');
  console.log('    provenance:', JSON.stringify(provenance));
  console.log('    answer:', JSON.stringify(body).slice(0, 300));
"

echo "==> smoke test passed"
