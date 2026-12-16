#!/usr/bin/env bash
# Pre-publish checks for the public repository. Fails on anything that must never ship: secrets,
# private notes and agent files, build artefacts, local paths, banned code patterns, co-author
# trailers, a second branch, a source tree over its size budget, or a repository over 10 MB.
#
# Optional private patterns (host names, people, internal URLs) live in docs/preflight-private.txt,
# one extended regex per line. docs/ is never published, so the patterns themselves stay private.
#
# Usage: scripts/preflight.sh            (or: npm run preflight)
#        scripts/preflight.sh --final    (or: npm run preflight:final) at the freeze: also fails on
#        template blanks such as {LIVE_URL} left in README.md, PROMPTS.md or CHANGELOG.md
#
# Every check reads the repository's tracked files and history, so it runs only at the root of the
# git checkout and stops with one message anywhere else.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "PREFLIGHT FAILED: $1" >&2; exit 1; }

# Temporary files, removed on any exit.
CLEANUP=()
cleanup() { [ "${#CLEANUP[@]}" -eq 0 ] || rm -rf "${CLEANUP[@]}"; }
trap cleanup EXIT

# A repository only counts when this folder is its root (not a folder nested in another repo).
# (An empty --show-prefix means this folder is the work tree's root; comparing paths would not
# work on Windows, where Git Bash spells one folder as /c/..., C:/... or /tmp/....)
if [ "$(git rev-parse --is-inside-work-tree 2>/dev/null || true)" != "true" ] \
  || [ -n "$(git rev-parse --show-prefix 2>/dev/null || echo nested)" ]; then
  fail "$(basename "$(pwd -P)") is not the root of a git repository; run this in the product's checkout"
fi

# Sources the code rules apply to, and the files this script must not match against itself.
SRC=(src e2e)
SELF=(':!scripts/preflight.sh' ':!package-lock.json')

echo "--> tracked files that must never be published"
if git ls-files | grep -E '(^|/)\.env(\..*)?$' | grep -vE '(^|/)\.env\.example$' ; then
  fail "an .env file is tracked"
fi
if git ls-files | grep -E '^(docs|tmp|node_modules|dist|coverage|test-results|playwright-report)/|/node_modules/|^(AGENTS|CLAUDE|KIT)\.md$|^\.agents/rules/house-rules\.md$' ; then
  fail "private notes, agent files or generated files are tracked"
fi

echo "--> .env.example carries names, never values, for the keys"
if git ls-files --error-unmatch .env.example >/dev/null 2>&1 \
  && grep -nE '^(LLM_SERVICE_KEY|LLM_UPSTREAM_KEY)=.+' .env.example ; then
  fail ".env.example holds a key value"
fi

echo "--> secret-looking values in tracked files"
if git grep -nIE 'AIza[0-9A-Za-z_-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[0-9A-Za-z]{36}|github_pat_[0-9A-Za-z_]{20,}|sk-[A-Za-z0-9_-]{20,}|xox[abprs]-[0-9A-Za-z-]{10,}' -- . "${SELF[@]}" ; then
  fail "a secret-looking value is tracked"
fi

echo "--> absolute local paths in tracked files"
if git grep -nIE '[A-Za-z]:[/\\]Users[/\\]|/Users/[A-Za-z0-9_.-]+/|AppData[/\\]Local|(^|[^A-Za-z0-9_.])/root/[A-Za-z0-9_.-]|/home/[a-z][a-z0-9_-]*/' -- . "${SELF[@]}" ; then
  fail "an absolute local path is tracked"
fi

echo "--> links into the private docs/ folder (they 404 on GitHub)"
if git grep -nIE '\]\((\./)?docs/' -- '*.md' ; then
  fail "a markdown link points into docs/"
fi

echo "--> private patterns (docs/preflight-private.txt, if present)"
if [ -f docs/preflight-private.txt ] && grep -qvE '^[[:space:]]*(#|$)' docs/preflight-private.txt ; then
  # A temporary file, not <(...): git on Windows cannot open a process-substitution path, and a
  # blank line in a pattern file would match every line.
  PATTERNS=$(mktemp)
  CLEANUP+=("${PATTERNS}")
  grep -vE '^[[:space:]]*(#|$)' docs/preflight-private.txt | tr -d '\r' > "${PATTERNS}"
  if git grep -nIiE -f "${PATTERNS}" -- . "${SELF[@]}" ; then
    fail "a private pattern is tracked"
  fi
fi

# Final check only: the first commit legitimately carries the docs' blanks, the submission must not.
# Fenced code blocks are skipped (JSON and code use braces); bracket expressions keep it portable.
if [ "${1:-}" = "--final" ]; then
  echo "--> template blanks left in the public docs (final check)"
  BLANKS=$(awk 'FNR == 1 { fence = 0 } /^```/ { fence = !fence; next }
    !fence && /[{][A-Za-z][^{}"]+[}]/ { print FILENAME ":" FNR ": " $0 }' \
    README.md PROMPTS.md CHANGELOG.md 2>/dev/null || true)
  if [ -n "${BLANKS}" ]; then
    echo "${BLANKS}"
    fail "fill or remove the template blanks above before submitting"
  fi
fi

echo "--> banned code patterns in sources"
# `any` only where it is a type (followed by ; , ) > = | & [] or the line end), so prose such as
# "two minutes: any call" in a comment is not a hit; ESLint bans every `any` on the syntax tree.
if git grep -nE 'console\.[a-z]+\(|eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|TODO|FIXME|(: |\bas |<)any[[:space:]]*([;,)>=|&]|\[\]|$)|dangerouslySetInnerHTML|style=\{' -- "${SRC[@]}" ; then
  fail "banned pattern found"
fi

echo "--> type casts other than 'as const' (ESLint enforces this on the syntax tree; this is a second look)"
# Comments and strings say things like "send it as JSON", so comment lines are skipped and quoted
# text is removed (perl) before the line is matched again.
if git grep -nP '\bas (?!const\b)[A-Z{\[(][A-Za-z]' -- "${SRC[@]}" \
  | grep -vE '^[^:]+:[0-9]+:[[:space:]]*(\*|//|/\*)' \
  | grep -vE '^[^:]+:[0-9]+:[[:space:]]*(import |export \{|export \* )|\* as ' \
  | perl -ne '($c = $_) =~ s/^[^:]+:\d+://; $c =~ s/(["\x27`])(?:\\.|(?!\1).)*\1//g; print if $c =~ /\bas (?!const\b)[A-Z{\[(][A-Za-z]/' \
  | grep . ; then
  fail "a type cast was found"
fi

echo "--> AI assistants or IDEs named in code or comments (credit tools once, in PROMPTS.md and the README)"
if git grep -nIiE '\b(claude|anthropic|copilot|chatgpt|antigravity)\b' -- "${SRC[@]}" scripts ':!scripts/preflight.sh' ; then
  fail "a coding assistant is named in code"
fi

echo "--> local server URLs in the web app (the browser calls the relative path /api)"
if git grep -nE 'localhost:[0-9]|127\.0\.0\.1' -- src/web ':!src/web/**/__tests__/**' ; then
  fail "the web source names a local server"
fi
if [ -d dist/web ] && grep -rnoE 'https?://(localhost|127\.0\.0\.1):[0-9]+' dist/web ; then
  fail "the web build names a local server (rebuild after fixing the source)"
fi

echo "--> mis-encoded text (UTF-8 read as Windows-1252, e.g. an em dash shown as three characters)"
if LC_ALL=C.UTF-8 git grep -nIP '\x{00C3}[\x{0080}-\x{00BF}]|\x{00E2}\x{20AC}|\x{00C2}[\x{00A0}-\x{00BF}]' -- . "${SELF[@]}" ; then
  fail "mojibake found; re-save the file as UTF-8"
fi

echo "--> control characters in tracked text files (a mangled escape, e.g. a backspace where \\b was meant)"
if git grep -nIP '[\x00-\x08\x0B\x0C\x0E-\x1F]' -- . ':!package-lock.json' ; then
  fail "a control character was found; rewrite the escape sequence"
fi

echo "--> constants and helpers defined once (a shared value lives in one module)"
DUPES=$(git grep -hoE '^export (const|function|async function) [A-Za-z_][A-Za-z0-9_]*|^(const|function) [A-Z][A-Z0-9_]{3,}\b' -- \
  src ':!src/**/__tests__/**' | awk '{print $NF}' | sort | uniq -d || true)
if [ -n "${DUPES}" ] ; then
  echo "${DUPES}"
  fail "the names above are defined in more than one file"
fi

echo "--> size budget (non-test source lines; breadth belongs in data tables)"
# A ceiling, not a target: the planner, the three agents' prompts and rules, the API and the web
# app. Raise it only with a reason in the commit message. 0.4.0 raised it from 13,000 to 31,000:
# the eight toolkit engines and tabs, the assistant (router, word reader, cards, widget, voice,
# WhatsApp and the tool API), the passport page and the palettes took the source to 29,268 lines.
# 0.6.0 raised it to 36,000: hand edits with locks and Undo, the event-day dashboard, the guest page
# and its chat and reports, and the prerender took the source to 34,708 lines.
# 0.6.1 raised it to 38,000: the block-time reader (English and Hinglish), the plan menu, the plan kept
# on the device and the dashboard's sample took the source past 36,100 lines.
# 0.9.3 raised it to 38,500: reading several changes in one message ("budget is now 18k and 30 more
# guests"), the new figure versus a step, and the late-guests drill took the source to 38,225 lines.
# 0.10.0 raised it to 43,500: real weather on the event's date (live forecast, past years, offline
# averages by region, the city field and the weather panel), season checks on plans and changes,
# honest what-if replies, a Plan B written for the situation typed (guest of honour late, needs like
# hungry guests, the model's words checked by code) and the QA tester's fixes took the source from
# 38,664 to 43,009 lines.
BUDGET=43500
SRC_LINES=$( (git ls-files -- src | grep -E '\.(ts|tsx|css)$' | grep -vE '__tests__|\.test\.' \
  | tr '\n' '\0' | xargs -0 cat 2>/dev/null || true) | wc -l | tr -d ' ')
echo "    ${SRC_LINES} lines (budget ${BUDGET})"
[ "${SRC_LINES}" -le "${BUDGET}" ] || fail "source is ${SRC_LINES} lines (budget ${BUDGET})"
BIG_DIR=$(git ls-files -- src | grep -vE '__tests__' | xargs -r -n1 dirname | sort | uniq -c \
  | sort -rn | awk '$1 > 20 {print $2" ("$1" files)"}')
[ -z "${BIG_DIR}" ] || fail "folders over 20 source files: ${BIG_DIR}"

echo "--> commit history: no co-author trailers, one branch"
if git rev-parse --verify -q HEAD >/dev/null ; then
  if git log --format=%B | grep -qiE '^co-authored-by:' ; then
    fail "a co-author trailer is in the history (credit tools in PROMPTS.md instead)"
  fi
fi
BRANCHES=$(git for-each-ref --format='%(refname:short)' refs/heads | wc -l | tr -d ' ')
[ "${BRANCHES}" -le 1 ] || fail "${BRANCHES} local branches; the published repository has one"

echo "--> repository size"
SIZE_KB=$(git count-objects -v | awk '/size-pack/ {print $2}')
LOOSE_KB=$(git count-objects -v | awk '/^size:/ {print $2}')
TOTAL_KB=$((SIZE_KB + LOOSE_KB))
echo "    ${TOTAL_KB} KB"
[ "${TOTAL_KB}" -lt 10240 ] || fail "repository is ${TOTAL_KB} KB (limit 10 MB)"

echo "==> preflight passed"
