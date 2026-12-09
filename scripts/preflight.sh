#!/usr/bin/env bash
# Pre-publish checks for the public repository. Fails on anything that must never ship: secrets,
# private notes and agent files, build artefacts, local paths, banned code patterns, kit placeholders,
# co-author trailers, a second branch, a source tree over its size budget, or a repository over 10 MB.
#
# Optional private patterns (host names, people, internal URLs) live in docs/preflight-private.txt,
# one extended regex per line. docs/ is never published, so the patterns themselves stay private.
#
# Usage: scripts/preflight.sh            (or: npm run preflight)
#        scripts/preflight.sh --final    (or: npm run preflight:final) at the freeze: also fails on
#        template blanks such as {LIVE_URL} left in README.md, PROMPTS.md or CHANGELOG.md
#
# Outside a git repository (the starter kit folder before `git init`), the content checks run on
# what `git add -A` would publish, staged into a throwaway index in a temporary folder; KIT.md is
# left out because step 2 of KIT.md moves it into docs/. The checks that only mean something for
# a real repository (tracked files, placeholders before the rename, history, branches, size) are
# skipped with a note. Inside the product's repository every check runs.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "PREFLIGHT FAILED: $1" >&2; exit 1; }
note() { echo "    skipped (no git repository here): $1"; }

# Temporary files, removed on any exit.
CLEANUP=()
cleanup() { [ "${#CLEANUP[@]}" -eq 0 ] || rm -rf "${CLEANUP[@]}"; }
trap cleanup EXIT

# A repository only counts when this folder is its root (not a folder nested in another repo).
# (An empty --show-prefix means this folder is the work tree's root; comparing paths would not
# work on Windows, where Git Bash spells one folder as /c/..., C:/... or /tmp/....)
IN_REPO=0
if [ "$(git rev-parse --is-inside-work-tree 2>/dev/null || true)" = "true" ] \
  && [ -z "$(git rev-parse --show-prefix 2>/dev/null || echo nested)" ]; then
  IN_REPO=1
else
  echo "--> no git repository at $(basename "$(pwd -P)"): kit mode (content checks on what git add -A would publish)"
  KIT_GIT_DIR=$(mktemp -d)
  CLEANUP+=("${KIT_GIT_DIR}")
  export GIT_DIR="${KIT_GIT_DIR}" GIT_WORK_TREE="$(pwd -P)"
  git init -q
  git add -A
  git rm -q --cached --ignore-unmatch KIT.md
fi

# Sources the code rules apply to, and the files this script must not match against itself.
SRC=(src e2e)
SELF=(':!scripts/preflight.sh' ':!scripts/rename.mjs' ':!package-lock.json')

echo "--> tracked files that must never be published"
if [ "${IN_REPO}" -eq 1 ]; then
  if git ls-files | grep -E '(^|/)\.env(\..*)?$' | grep -vE '(^|/)\.env\.example$' ; then
    fail "an .env file is tracked"
  fi
  if git ls-files | grep -E '^(docs|tmp|node_modules|dist|coverage|test-results|playwright-report)/|/node_modules/|^(AGENTS|CLAUDE|KIT)\.md$|^\.agents/rules/house-rules\.md$' ; then
    fail "private notes, agent files or generated files are tracked"
  fi
else
  note "nothing is tracked yet; .gitignore decides what git add -A publishes"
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

echo "--> kit placeholders left after scripts/rename.mjs"
if [ "${IN_REPO}" -eq 1 ]; then
  if git grep -nIE '\{\{(PRODUCT_NAME|SLUG|PITCH)\}\}' -- . "${SELF[@]}" ; then
    fail "a kit placeholder is still in a tracked file; run: npm run rename -- --help"
  fi
else
  note "the unrenamed kit carries its placeholders by design ($(git grep -lIE '\{\{(PRODUCT_NAME|SLUG|PITCH)\}\}' -- . "${SELF[@]}" | wc -l | tr -d ' ') files)"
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
# A ceiling, not a target: a 4-hour build plus this kit's chassis. Raise it only with a reason in
# the commit message.
BUDGET=10500
SRC_LINES=$( (git ls-files -- src | grep -E '\.(ts|tsx|css)$' | grep -vE '__tests__|\.test\.' \
  | tr '\n' '\0' | xargs -0 cat 2>/dev/null || true) | wc -l | tr -d ' ')
echo "    ${SRC_LINES} lines (budget ${BUDGET})"
[ "${SRC_LINES}" -le "${BUDGET}" ] || fail "source is ${SRC_LINES} lines (budget ${BUDGET})"
BIG_DIR=$(git ls-files -- src | grep -vE '__tests__' | xargs -r -n1 dirname | sort | uniq -c \
  | sort -rn | awk '$1 > 20 {print $2" ("$1" files)"}')
[ -z "${BIG_DIR}" ] || fail "folders over 20 source files: ${BIG_DIR}"

echo "--> commit history: no co-author trailers, one branch"
if [ "${IN_REPO}" -eq 1 ]; then
  if git rev-parse --verify -q HEAD >/dev/null ; then
    if git log --format=%B | grep -qiE '^co-authored-by:' ; then
      fail "a co-author trailer is in the history (credit tools in PROMPTS.md instead)"
    fi
  fi
  BRANCHES=$(git for-each-ref --format='%(refname:short)' refs/heads | wc -l | tr -d ' ')
  [ "${BRANCHES}" -le 1 ] || fail "${BRANCHES} local branches; the published repository has one"
else
  note "there is no history or branch yet"
fi

# In kit mode this is the size of the objects git add -A staged, a close estimate of the first push.
echo "--> repository size"
SIZE_KB=$(git count-objects -v | awk '/size-pack/ {print $2}')
LOOSE_KB=$(git count-objects -v | awk '/^size:/ {print $2}')
TOTAL_KB=$((SIZE_KB + LOOSE_KB))
echo "    ${TOTAL_KB} KB"
[ "${TOTAL_KB}" -lt 10240 ] || fail "repository is ${TOTAL_KB} KB (limit 10 MB)"

echo "==> preflight passed"
