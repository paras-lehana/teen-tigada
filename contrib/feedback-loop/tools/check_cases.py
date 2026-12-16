"""Check contrib/feedback-loop/cases.json before it is committed.

Usage:
    python contrib/feedback-loop/tools/check_cases.py [path/to/cases.json]

Checks the file itself (UTF-8, LF line endings, one final newline) and every case:
an id like FL-01 that is not reused, a known status, the words said (1 to 300
characters), and one of two expectations on the base event (40 guests, Rs 25,000,
an indoor birthday party):
    {"guests": N, "budget": N}                    the figures after a change
    {"drill": NAME, "delayMinutes"?: N,           the Plan B that should run
     "vendor"?: LINE, "extraGuests"?: N}
Prints counts by status and by kind. Exits 1 when anything is wrong.
Python 3.8 or newer, standard library only.
"""

import json
import re
import sys
from collections import Counter
from pathlib import Path

STATUSES = ("proposed", "accepted", "known-gap")
DRILLS = (
    "speaker_late",
    "guests_late",
    "heavy_rain",
    "power_cut",
    "vendor_no_show",
    "projector_down",
    "guest_surge",
    "food_short",
    "drinks_short",
    "guest_of_honour_late",
)
VENDORS = ("food", "decor", "entertainment", "logistics")
CASE_KEYS = {"id", "status", "said", "expect", "why"}
REQUIRED_KEYS = {"id", "status", "said", "expect"}
DRILL_KEYS = {"drill", "delayMinutes", "vendor", "extraGuests"}
ID_PATTERN = re.compile(r"^FL-\d{2,3}$")
MAX_SAID = 300
DELAY_RANGE = (5, 240)
# Things that must never reach a public repo: an email, a 10-digit mobile number, a UPI id.
PRIVATE_PATTERNS = (
    ("an email address", re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")),
    ("a phone number", re.compile(r"(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")),
    ("a UPI id", re.compile(r"\b[\w.-]+@ok[a-z]+\b", re.IGNORECASE)),
)

DEFAULT_PATH = Path(__file__).resolve().parent.parent / "cases.json"


def is_int(value):
    """True for a whole number that is not a bool (JSON true would pass isinstance(int))."""
    return isinstance(value, int) and not isinstance(value, bool)


def check_file_bytes(raw):
    """Problems with the file as bytes: encoding, line endings, final newline."""
    problems = []
    if raw.startswith(b"\xef\xbb\xbf"):
        problems.append("file starts with a byte order mark; save it as UTF-8 without BOM")
    try:
        raw.decode("utf-8")
    except UnicodeDecodeError as error:
        problems.append(f"file is not UTF-8 ({error})")
    if b"\r" in raw:
        problems.append("file has CRLF (Windows) line endings; it must use LF")
    if not raw.endswith(b"\n"):
        problems.append("file must end with one newline")
    elif raw.endswith(b"\n\n"):
        problems.append("file must end with exactly one newline, not a blank line")
    return problems


def check_figures(where, expect):
    """Problems in a {guests, budget} expectation."""
    problems = []
    keys = set(expect)
    if keys != {"guests", "budget"}:
        problems.append(f"{where}: a change needs exactly 'guests' and 'budget', got {sorted(keys)}")
    for key in ("guests", "budget"):
        value = expect.get(key)
        if key in expect and not (is_int(value) and value > 0):
            problems.append(f"{where}: '{key}' must be a whole number above 0, got {value!r}")
    return problems


def check_drill(where, expect):
    """Problems in a {drill, ...} expectation."""
    problems = []
    extra = set(expect) - DRILL_KEYS
    if extra:
        problems.append(f"{where}: unknown keys in a Plan B expectation: {sorted(extra)}")
    drill = expect.get("drill")
    if drill not in DRILLS:
        problems.append(f"{where}: unknown drill {drill!r}; use one of {', '.join(DRILLS)}")
    if "delayMinutes" in expect:
        delay = expect["delayMinutes"]
        low, high = DELAY_RANGE
        if not (is_int(delay) and low <= delay <= high):
            problems.append(f"{where}: 'delayMinutes' must be a whole number from {low} to {high}")
    if "vendor" in expect:
        if drill != "vendor_no_show":
            problems.append(f"{where}: 'vendor' only goes with the vendor_no_show drill")
        if expect["vendor"] not in VENDORS:
            problems.append(f"{where}: unknown vendor {expect['vendor']!r}; use one of {', '.join(VENDORS)}")
    if "extraGuests" in expect:
        if drill != "guest_surge":
            problems.append(f"{where}: 'extraGuests' only goes with the guest_surge drill")
        if not (is_int(expect["extraGuests"]) and expect["extraGuests"] > 0):
            problems.append(f"{where}: 'extraGuests' must be a whole number above 0")
    return problems


def check_case(index, case, seen_ids, seen_said):
    """Problems in one case; also records its id and words to catch repeats."""
    where = f"case {index + 1}"
    if not isinstance(case, dict):
        return [f"{where}: each case must be an object"]
    if "id" in case:
        where = f"case {index + 1} ({case['id']})"
    problems = []
    missing = REQUIRED_KEYS - set(case)
    if missing:
        problems.append(f"{where}: missing {sorted(missing)}")
    unknown = set(case) - CASE_KEYS
    if unknown:
        problems.append(f"{where}: unknown keys {sorted(unknown)}")

    case_id = case.get("id")
    if not (isinstance(case_id, str) and ID_PATTERN.match(case_id)):
        problems.append(f"{where}: 'id' must look like FL-01, got {case_id!r}")
    elif case_id in seen_ids:
        problems.append(f"{where}: id {case_id} is used twice")
    else:
        seen_ids.add(case_id)

    if case.get("status") not in STATUSES:
        problems.append(f"{where}: 'status' must be one of {', '.join(STATUSES)}")

    said = case.get("said")
    if not (isinstance(said, str) and said.strip()):
        problems.append(f"{where}: 'said' must be the words, not empty")
    else:
        if len(said) > MAX_SAID:
            problems.append(f"{where}: 'said' is {len(said)} characters; the limit is {MAX_SAID}")
        key = " ".join(said.lower().split())
        if key in seen_said:
            problems.append(f"{where}: the same words are already in {seen_said[key]}")
        else:
            seen_said[key] = case_id
        for label, pattern in PRIVATE_PATTERNS:
            if pattern.search(said):
                problems.append(f"{where}: 'said' contains {label}; remove it")

    if "why" in case and not (isinstance(case["why"], str) and case["why"].strip()):
        problems.append(f"{where}: 'why' must be a short line of text")

    expect = case.get("expect")
    if not isinstance(expect, dict):
        problems.append(f"{where}: 'expect' must be an object")
    elif "drill" in expect:
        problems.extend(check_drill(where, expect))
    else:
        problems.extend(check_figures(where, expect))
    return problems


def kind_of(case):
    """'change' for a figures case, the drill name for a Plan B case."""
    expect = case.get("expect") if isinstance(case, dict) else None
    if isinstance(expect, dict) and "drill" in expect:
        return f"plan_b:{expect['drill']}"
    return "change"


def main(argv):
    path = Path(argv[1]) if len(argv) > 1 else DEFAULT_PATH
    if not path.is_file():
        print(f"FAIL: {path.name} not found")
        return 1
    raw = path.read_bytes()
    problems = check_file_bytes(raw)
    try:
        cases = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        problems.append(f"not valid JSON: {error}")
        cases = None

    if cases is not None and not isinstance(cases, list):
        problems.append("the file must hold a list of cases: [ {...}, {...} ]")
        cases = None

    if cases is not None:
        seen_ids, seen_said = set(), {}
        for index, case in enumerate(cases):
            problems.extend(check_case(index, case, seen_ids, seen_said))

        by_status = Counter(case.get("status", "?") for case in cases if isinstance(case, dict))
        by_kind = Counter(kind_of(case) for case in cases)
        print(f"{path.name}: {len(cases)} cases")
        print("By status:")
        for status in STATUSES:
            print(f"  {status:<12} {by_status.get(status, 0)}")
        print("By kind:")
        print(f"  {'change':<32} {by_kind.get('change', 0)}")
        known = [f"plan_b:{drill}" for drill in DRILLS]
        unknown = sorted(kind for kind in by_kind if kind != "change" and kind not in known)
        for kind in known + unknown:
            if by_kind.get(kind):
                print(f"  {kind:<32} {by_kind[kind]}")

    if problems:
        print(f"FAIL: {len(problems)} problem(s)")
        for problem in problems:
            print(f"  - {problem}")
        return 1
    print("OK: every case follows the rules")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
