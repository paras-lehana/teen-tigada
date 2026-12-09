# Changelog

All notable changes to Teen Tigada are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). One version everywhere: `package.json`,
the README version line, this file and `/api/health` always agree (a test checks the first three).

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
