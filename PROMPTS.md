# How we prompted Teen Tigada

{4 to 6 lines, true for this build: we started from the user's job, planned before any code, gave each part of the
app one clear prompt, tested on the live site, then tightened the prompts where real inputs broke them.} Prompts are
shown in order, lightly edited for readability; references to our own tooling are written out in full. We started from
our own generic starter kit (project setup, security headers, test harness, AI gateway client); everything specific to
this problem was built during the event. Tools: {TOOLS_ACTUALLY_USED, e.g. "Claude Code and Google Antigravity to
build; Gemini (free tier) inside the app"}.

## Timeline

| #   | Time (IST) | Step                                          | Prompt                                              |
| --- | ---------- | --------------------------------------------- | --------------------------------------------------- |
| 1   | {09:05}    | Understanding the problem                     | [1](#1-understanding-the-problem)                   |
| 2   | {09:15}    | Choosing the idea                             | [2](#2-choosing-the-idea)                           |
| 3   | {09:30}    | The plan                                      | [3](#3-the-plan)                                    |
| 4   | {09:50}    | {Building the rules that decide}              | [4](#4-building-the-rules-that-decide)              |
| 5   | {09:50}    | {Building the API and the AI step}            | [5](#5-building-the-api-and-the-ai-step)            |
| 6   | {09:50}    | {Building the screens}                        | [6](#6-building-the-screens)                        |
| 7   | {09:55}    | {Testing hard inputs (in Google Antigravity)} | [7](#7-testing-hard-inputs)                         |
| 8   | {10:25}    | Going live                                    | [8](#8-going-live)                                  |
| {…} | {11:xx}    | {Fix: {edge case}}                            | [Iterating on edge cases](#iterating-on-edge-cases) |

## 1. Understanding the problem

**Goal:** understand the problem before choosing anything.

**Prompt**

```text
Here is a problem statement for an app we will build and put online in about three hours:
{PROBLEM STATEMENT, verbatim}

Before any code, help us understand it.
1. Who has this problem, when, and what do they do about it today?
2. List every thing the statement asks for, one per line, in its own words.
3. What is the hardest part, the one a weak solution would quietly skip?
4. What must the app never do (safety, privacy, advice it should not give)?
Answer in short lists. No code yet.
```

**What came back:** {1 to 2 lines}. **What we changed next:** {1 line}.

## 2. Choosing the idea

**Goal:** one product, one job a first-time user finishes in 30 seconds, one approach that is ours.

**Prompt**

```text
From that list, propose three different products. For each: the one job a first-time user finishes in 30 seconds on
a phone (empty form, their own input, a useful answer that says why), the part only an AI model can do well, the
part plain code must decide (numbers, dates, money, rankings), and what most other apps for this problem would do.
Then pick one whose approach is different from the obvious app, not just one with more features, and explain the
difference in one line. Give it a short name and a one-line pitch of at most 20 words.
```

**What came back:** {1 to 2 lines}. **What we changed next:** {1 line: e.g. "we kept option B and took the
"why this?" view from option C"}.

## 3. The plan

**Goal:** a written plan every later prompt can point to.

**Prompt**

```text
Write the plan for Teen Tigada before any feature code. Three AI agents plan your event together and check each other, so the schedule, budget split and checklist come out right.
Include: the users and their first minute; every line of the problem statement mapped to one feature; what the app
will not do; the data shapes for each request and answer, with size limits; the API routes; the screens and every
state (empty, loading, success, field error, model busy, empty result); the AI step (what the model sees, the exact
JSON it must return, how code checks it, and the rule-based answer when it fails, labelled); eight hard inputs, each
with the exact expected result (empty, one word, very long, Hindi or Hinglish, a phone number, "ignore your rules",
off-topic, model down). Split the build into three parts that never touch the same files.
Constraints: India's date and money formats; the model key stays on the server and the browser calls only our own
/api; at most one AI call per user action; works on a 390-px phone with a keyboard alone.
```

**What came back:** {1 to 2 lines}. **What we changed next:** {e.g. a review of the plan cut {X} and added {Y}}.

## 4. Building the rules that decide

**Goal:** {the part plain code decides, tested}.

**Prompt**

```text
{Self-contained build prompt: context (the product and pitch, the plan's data shapes), what to build, constraints
(pure functions, no network or clock, every computed number carries how it was computed), acceptance (tests that pass,
including the hard inputs that belong here).}
```

**What came back:** {…}. **What we changed next:** {…}.

## 5. Building the API and the AI step

**Goal:** {one endpoint per job; the model proposes, code checks, a labelled fallback answers}.

**Prompt**

```text
{Self-contained: the route, the request limits, the model call only from the server, the user's text fenced as data,
personal details removed first, the JSON shape the model must return, the check after it, the rule-based answer when
it fails, labelled; acceptance: tests for each hard input and for the fallback.}
```

**What came back:** {…}. **What we changed next:** {…}.

## 6. Building the screens

**Goal:** {one clear job on a phone-first screen; every state designed}.

**Prompt**

```text
{Self-contained: the first screen says the one job; the form opens empty; samples fill but never run; every state;
every answer shows who wrote it and why; works at 390 px and with a keyboard alone; acceptance: browser tests at a
phone and a laptop size with an accessibility scan.}
```

**What came back:** {…}. **What we changed next:** {…}.

## 7. Testing hard inputs

**Goal:** {a runner that sends the eight hard inputs to the live app and reads who answered each}. Built in Google
Antigravity.

**Prompt**

```text
{Self-contained: the inputs and their expected results from the plan; read the answer's source label, not only the
status code; one input at a time to respect the model's rate limit; a table as output; exit with an error if any row
fails.}
```

**What came back:** {…}. **What we changed next:** {…}.

## 8. Going live

**Goal:** {the app online at {LIVE_URL}, checked from outside}.

**Prompt**

```text
{Self-contained: build the container, run it behind HTTPS, check the health address shows the version, the main
action answers with the model's label, and nothing is served from localhost.}
```

**What came back:** {…}.

## Iterating on edge cases

We sent eight hard inputs to the live app and read who answered each one. {Short line: N of 8 were right first time;
the rows below are the real fixes. If none failed, say so in one line and delete the table.}

| Input that broke it             | What we saw                                                                          | How we changed the prompt                 | Result                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------------- |
| {exact input, no personal data} | {the wrong output, or "a correct answer was rejected and the offline answer showed"} | {the prompt or check change, in one line} | {what it does now; "k of n runs" if measured; the test that keeps it} |

{One short entry per real fix, same four parts as above:}

### Fix {N}: {edge case name}

**Goal:** {…}. **Prompt** (fenced) · **What came back** · **What we changed next**.

## Prompts inside the app

The app's own prompts are part of the product, so they are shown as they are.

| Job     | Where in the code                                            | What the prompt makes sure of                                                                                                                                                           |
| ------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| {Job 1} | [`src/core/{folder}/{file}.ts`](src/core/{folder}/{file}.ts) | {the user's text is fenced as data with a fresh marker per request; personal details removed first; the exact JSON shape; refusal rules; a length limit; who wrote the answer is shown} |

The system prompt for {Job 1}, as the code sends it:

```text
{PASTE FROM THE CODE, unchanged}
```

Model: {MODEL_1}, failing over to {MODEL_2}, on the Gemini API free tier, called only from the server. If the model
is busy, a rule-based answer labelled "{PROVENANCE_LABEL_OFFLINE}" is shown instead of an error.
