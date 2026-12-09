# Changelog

All notable changes to Teen Tigada are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). One version everywhere: `package.json`,
the README version line, this file and `/api/health` always agree (a test checks the first three).

## [0.2.0] - 2026-12-09

### Changed

- A new look with its own identity, a festive war room: a marigold toran (doorway garland) under
  the header, invitation-card serif headings, warm paper and plum ink by day, a plum night in dark
  mode, and one marigold for action, every text colour pair re-measured for contrast.
- Home hero: the one job in large type, the checks the code runs on every plan, and a drawing of
  the three agents on a triangle with the plan's spark running round it and each agent's ring
  glowing in turn (still under reduced motion).
- A brand mark of three linked dots, one per agent, in the header.
- Team room: each agent has its own colour, ring and band; the working agent glows with a shimmer
  bar; the turns form a timeline with a node per turn, and the Devil's Advocate's verdicts carry a
  "Sent back" or "Approved" stamp; the turn details open from a pill toggle.
- The plan reads like an event ticket: a perforated header with the verdict seal, the schedule as
  a timeline (stacked entries on a phone), one stacked bar for the whole budget split with a
  colour per category, round task markers with due-date chips, and "Needs your decision" as a
  callout; the actions sit in a toolbar with icons.

## [0.1.0] - 2026-12-09

### Added

- Event form: event type, date, budget in rupees, guests, indoor or outdoor, start time and notes;
  opens empty, three samples fill it without running.
- Three agents in turns you can watch: Mastermind splits the work, Workhorse drafts the schedule,
  budget split and checklist, Devil's Advocate checks and sends the plan back (at most two rounds).
- Devil's Advocate checks with tested rules (exact budget total, contingency, food money per guest,
  clashing or out-of-order timings, tasks already too late, funded lines without a task, the 10 PM
  outdoor loudspeaker rule) and asks Gemini only for soft risks; problems only you can solve are
  shown as "Needs your decision".
- The plan: schedule timeline, budget split with shares and cost per guest, checklist with real due
  dates; copy, download, Google Calendar, WhatsApp and print.
- Labelled offline mode: every AI feature has a deterministic twin, so the app works with no keys.
- Quality gate: strict type-check, zero-warning lint, formatting, duplicate-code check, tests with
  coverage floors, production build, and browser journeys with accessibility scans on desktop and
  phone.
