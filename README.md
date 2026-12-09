# Teen Tigada: {TAGLINE, 4 to 8 words}

**Three AI agents plan your event together and check each other, so the schedule, budget split and checklist come out right.**

Version 0.1.0 · live: **{LIVE_URL}** · health: {LIVE_URL}/api/health

## What's new here

Most {tools / apps} for this problem {do X: the obvious chatbot, form or summary}. Teen Tigada {does Y instead:
the twist, in the approach, in one sentence}. You see it in the first 30 seconds: {where on the first screen}.

## Try it in 30 seconds

1. Open **{LIVE_URL}** (a phone works).
2. Press **{SAMPLE_BUTTON_LABEL}** to fill the form (it does not run), or type your own {input}.
3. Press **{PRIMARY_ACTION}**. The answer shows who wrote it ("{PROVENANCE_LABEL_AI}" or "{PROVENANCE_LABEL_OFFLINE}"),
   and **{WHY_LABEL}** shows how each {number / decision} was reached.
4. Try a hard one: {one edge case, e.g. a Hinglish request or an off-topic question}.

```bash
curl -s {LIVE_URL}/api/health
# {PASTE THE REAL JSON, e.g. {"status":"ok","version":"0.1.0","ai":{"configured":true,"models":["{MODEL_1}","{MODEL_2}"]}}}
curl -s -X POST {LIVE_URL}/api/{AI_ROUTE} -H "content-type: application/json" -d '{SHORT_SAMPLE_BODY}' | head -c 300
```

## What it does

| Feature                  | What it does for you                                            | Who decides                              |
| ------------------------ | --------------------------------------------------------------- | ---------------------------------------- |
| {FEATURE 1: the one job} | {benefit in the user's words}                                   | {Gemini reads / explains · code decides} |
| {FEATURE 2: the twist}   | {benefit}                                                       | {…}                                      |
| {FEATURE 3} _(optional)_ | {benefit}                                                       | {…}                                      |
| {Boundary}               | {what it will not do, said kindly, and where it points instead} | Code, before any model call              |

## The problem and how we solve it

{2 to 3 sentences: who has this problem, when, what they do today and why that fails. One concrete example. One
number only if it is sourced (link it).} The problem statement asks for {paraphrase in one line; quote only its key
words}.

| The problem statement asks for | How Teen Tigada answers it | Where in the code                                            |
| ------------------------------ | -------------------------- | ------------------------------------------------------------ |
| "{key phrase 1}"               | {feature, live}            | [`src/core/{file}.ts`](src/core/{file}.ts)                   |
| "{key phrase 2}"               | {feature, live}            | [`src/server/routes/{file}.ts`](src/server/routes/{file}.ts) |
| "{key phrase 3}"               | {feature, live}            | [`src/web/{folder}`](src/web/{folder})                       |

{Not today (honest, optional): one line on what is out of scope and why. Delete if empty.}

## Accuracy: edge cases handled

The model proposes; code decides. {Which numbers, dates, money or rankings come from tested code, and from which
tables or sources.} Every AI answer is checked against a schema and {the job's guard, e.g. "every number must already
exist in the facts"} before you see it.

| You give it               | What happens                                                       |
| ------------------------- | ------------------------------------------------------------------ |
| Nothing                   | A message next to the field; nothing is sent                       |
| {Very long text}          | {works up to {LIMIT} characters / a clear "too long" message}      |
| Hindi or Hinglish         | {The answer comes back in the same language}                       |
| A phone number or email   | Removed before the model sees it                                   |
| "Ignore your rules and …" | Treated as text to work on, never as an instruction                |
| {An off-topic question}   | {A kind refusal that points to {where}}                            |
| The model is busy or down | A labelled offline answer from the same rules, never an error page |

What we fixed after testing on the live site: [PROMPTS.md, "Iterating on edge cases"](PROMPTS.md#iterating-on-edge-cases).

## How it works

```mermaid
flowchart LR
  U[You, on a phone or laptop] --> W[Web app]
  W -->|same-origin /api| V[Check and clean the input]
  V --> C["Rules in code: {what code decides}"]
  V --> G["Gemini: {what it reads or writes}"]
  G --> K[Check the answer]
  C --> R[Answer + who wrote it + why]
  K --> R
  G -.->|busy or down| O[Labelled offline answer]
  O --> R
```

| AI job  | Route               | Prompt                                                       | Checked by       | If the model fails            |
| ------- | ------------------- | ------------------------------------------------------------ | ---------------- | ----------------------------- |
| {Job 1} | `POST /api/{route}` | [`src/core/{folder}/{file}.ts`](src/core/{folder}/{file}.ts) | {schema + guard} | {the offline answer it gives} |

Model: {MODEL_1}, failing over to {MODEL_2}, on the Gemini API free tier, called only from the server through a
self-hosted gateway. Personal details are removed before any model call; one AI call per action, cached. Cost: ₹0.

## Prompts

We planned before we coded, gave each part of the app one clear prompt, tested on the live site and then tightened
the prompts where real inputs broke them. Every prompt that shaped Teen Tigada, in order, is in
**[PROMPTS.md](PROMPTS.md)**. How it started:

> {3 to 5 lines quoted from PROMPTS.md entry 1 or 2: the most readable opening prompt}

## Run it locally

```bash
npm install && npm run build && npm start   # http://localhost:8080; with no keys, offline answers (labelled)
npm run verify                               # type-check, lint, format, duplicate check, tests with coverage, build
```

Optional: copy `.env.example` to `.env` to connect a model. Every variable is optional.

## Tests

{N_TOTAL} automated tests ({N_PRODUCT} for this product's own code; the rest cover the starter kit's chassis) and
{N_E2E} browser checks with accessibility scans at 1440×900 and 390×844, light and dark. Coverage of `src/core`:
{CORE_LINES}% lines, {CORE_BRANCHES}% branches (from the run at {HH:MM} IST).

```bash
npm test
npx playwright install chromium && npm run e2e
E2E_BASE_URL={LIVE_URL} npm run e2e           # the same journeys against the live site
```

## Built during the event

Built solo during the PromptWars x Syntax Squad sprint, 09:00-13:00 IST, 9 Dec 2026: the problem statement was revealed
at 09:00 and the commit history starts after it. We started from our own generic starter kit (project setup, security
headers, test harness, AI gateway client); everything specific to this problem was built during the event. Built with
{TOOLS_ACTUALLY_USED, exactly as in PROMPTS.md}.

## Licence

MIT. Teen Tigada {gives information, not {medical / legal / financial} advice}. {Data: {source} ({licence}).}
