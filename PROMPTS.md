# How we prompted Teen Tigada

We started from the user's job, not the agents: someone with a budget, a date and a guest count who needs a plan they
can trust. We wrote the shapes every agent hands to the next before any feature code, gave each part of the app one
clear prompt, and made the "checking" agent half code, half AI, so the hard mistakes are caught by rules that cannot
be talked out of them. Prompts are shown in order, lightly edited for readability; references to our own tooling are
written out in full. We started from our own generic starter kit (project setup, security headers, test harness, AI
gateway client); everything specific to this problem was built during the event. Tools: Claude Code to write and test the code; the Gemini API (free tier) inside the app.

## Timeline

| #   | Time (IST) | Step                                            | Prompt                                                     |
| --- | ---------- | ----------------------------------------------- | ---------------------------------------------------------- |
| 1   | 10:12      | Understanding the problem                       | [1](#1-understanding-the-problem)                          |
| 2   | 10:15      | Choosing the idea                               | [2](#2-choosing-the-idea)                                  |
| 3   | 10:18      | The contract between the agents                 | [3](#3-the-contract-between-the-agents)                    |
| 4   | 10:22      | Building the rules and the three agents         | [4](#4-building-the-rules-and-the-three-agents)            |
| 5   | 10:22      | Building the screens and the team room          | [5](#5-building-the-screens-and-the-team-room)             |
| 6   | 11:23      | The About page                                  | [6](#6-the-about-page)                                     |
| 7   | 10:56      | Going live                                      | [7](#7-going-live)                                         |
| 8   | 11:00      | Fix: a critic that never runs out of objections | [Fix 1](#fix-1-a-critic-that-never-runs-out-of-objections) |
| 9   | 11:15      | Fix: advice that disappeared on approval        | [Fix 2](#fix-2-advice-that-disappeared-on-approval)        |
| 10  | 11:47      | A second look: a festive war room               | [8](#8-a-second-look-a-festive-war-room)                   |

## 1. Understanding the problem

**Goal:** understand the problem before choosing anything.

**Prompt**

```text
Here is a problem statement for an app we will build and put online in about two hours: an AI Event Planner. The
user enters the event type, date, budget and number of guests, and three AI agents work as a team to create a
schedule, a budget split and a checklist. Mastermind breaks the task into steps and assigns them, Workhorse completes
each step, and Devil's Advocate checks for mistakes and risks and sends work back to be fixed. The goal is a plan
that is practical, checked and ready to use.

Before any code:
1. Who has this problem (a college fest team, a workshop host, a parent planning a birthday) and what goes wrong
   today? Name the mistakes that show up too late.
2. List every thing the statement asks for, one per line.
3. What is the hardest part, the one a weak solution would quietly skip? (Our guess: a "checker" that is just the
   same model agreeing with itself.)
4. Which of those mistakes can be checked with certainty by plain code, and which need judgement?
Answer in short lists. No code yet.
```

**What came back:** the late mistakes are overspending, clashing timings and tasks remembered too late; all three can
be checked with certainty (sums, overlaps, dates), while weather, permissions and food choices need judgement.
**What we changed next:** the Devil's Advocate became two halves: tested rules for the certain mistakes, the AI for
the judgement calls.

## 2. Choosing the idea

**Goal:** one product, one job a first-time user finishes in a minute, one approach that is ours.

**Prompt**

```text
Design the app around that split. The user fills one short form (event type, date, budget in rupees, guests, indoor
or outdoor, optional start time and notes) and then WATCHES the three agents work in turns: Mastermind's steps,
Workhorse's draft, Devil's Advocate's objections, the fix, the approval. Every objection says whether code or the AI
raised it, and who must act: the Workhorse (send it back) or the user (a budget too small for the guests, a date too
close). Stop after two fix rounds and show anything still open honestly. Every agent needs a rule-based twin so the
app still works when the model is busy, and every answer says who wrote it.
Give it a short name with a story and a one-line pitch of at most 20 words.
```

**What came back:** "Teen Tigada", from the saying "teen tigada, kaam bigada" (three people spoil the work): here
three agents check each other, so the plan comes out right. **What we changed next:** kept the name; made the
watching part (the team room) the first thing a user sees after pressing the button.

## 3. The contract between the agents

**Goal:** a written shape for every hand-off, so the three agents and the screens can be built at the same time.

**Prompt**

```text
Before any feature code, write the data shapes as zod schemas in one file:
- the event the user enters, with limits: budget 1,000 to 1,00,00,000 rupees in whole rupees, 1 to 5,000 guests,
  notes up to 500 characters (cleaned of hidden characters and personal details), a real calendar date;
- Mastermind's answer: a one-line goal and 3 to 6 steps, each naming its area (schedule, budget or checklist);
- Workhorse's plan: schedule blocks (start, end, title, owner), budget lines from a fixed list of categories
  (venue, food, decor, entertainment, logistics, printing and gifts, contingency) in whole rupees, and checklist
  tasks due a number of days before the event;
- Devil's Advocate's review: approved or send back, and up to 12 issues, each with an area, a severity, its source
  (rule or AI), who fixes it (Workhorse or you), the problem and the fix;
- the three request and response bodies, each answer carrying who wrote it.
Keep every text field short (160 characters) so a whole plan fits a small request body.
```

**What came back:** one 230-line schema file that every later prompt points to. **What we changed next:** nothing in
the shapes; the build prompts below refer to them by name.

## 4. Building the rules and the three agents

**Goal:** the agents' rules in plain, tested code; one endpoint per agent; the model proposes, code decides.

**Prompt**

```text
Build the planner's logic and the three endpoints, using the schemas in the contract file.

Rules (pure functions, no network, tested):
- A table per event type: usual start time and length, a schedule template, budget weights that sum to 1 with at
  least 5% contingency, a food floor in rupees per guest, how many days ahead planning must start, and a checklist
  template.
- The Devil's Advocate's checks, each a stable issue: the budget lines must add up to exactly the user's budget;
  contingency under 5%; food money per guest under the floor; schedule blocks that overlap, run out of order or end
  before they start; an outdoor block after 10 PM (India's Noise Pollution (Regulation and Control) Rules, 2000 bar
  loudspeakers in the open from 10 PM to 6 AM); a task due earlier than today allows; money in a category with no
  task. Problems only the user can solve (a budget below the food floor, a date closer than the planning time) go to
  "you", not back to the Workhorse.
- A rule-based twin for each agent: steps from the table; a plan whose budget split adds up exactly (largest
  remainder rounding); a repair that fixes every Workhorse issue. Test, for every event type and several budgets,
  guests and dates, that a repaired plan passes the checks.

Endpoints: POST /api/trio/mastermind, /api/trio/workhorse (a first draft, or a fix of the previous plan for the open
issues) and /api/trio/advocate. The model is called only from the server; the user's notes are fenced as data with a
fresh marker per request. The Devil's Advocate always runs the rules and asks the model only for up to four soft
risks (weather, permissions, safety, food, the user's notes), never arithmetic. A Workhorse fix that still breaks a
rule is replaced by the rule-based repair, so fixing always ends. A date before today in India is refused with a
plain message. Tests for the offline path, the model path, a rejected model answer and a past date.
```

**What came back:** twelve small modules (tables, checks, rule-based agents, repair, prompts, answer checks) and
the three routes, with a property test that breaks and repairs about 7,800 plans across every event type, budget,
guest count, date and start time; every repaired plan passes the checks. **What we changed next:** a Workhorse fix
that still leaves any high or medium rule problem is replaced by the rule-based repair, so one fix round always
reaches approval on the rules; AI risks that quote a figure not in the event or plan are dropped.

## 5. Building the screens and the team room

**Goal:** one clear job on a phone-first screen, with the agents' teamwork visible.

**Prompt**

```text
Build the home page as the planner. The heading says the one job. The form opens empty; three sample buttons
(College fest, Workshop, Birthday party) fill it with dates counted from today and never run it. Pressing the main
button runs the team: Mastermind, then Workhorse, then Devil's Advocate, and while the plan is sent back (at most two
times) the Workhorse fixes the listed issues and the Devil's Advocate checks again.
Show a team room: three agent cards with small drawn avatars, the active one marked as working (no motion if the user
prefers reduced motion), and a live list of turns ("Devil's Advocate found 3 problems and sent the plan back"), each
expandable, each with who wrote it (the Gemini model and its time, or the offline helper), each issue tagged "checked
by code" or "AI risk review".
Then the plan: the schedule as a timeline, the budget split with amounts, shares and bars plus the cost per guest, the
checklist with a real due date for every task grouped by when it is due, and what is still open, with "Needs your
decision" for the user's part. Actions: copy, download, add to Google Calendar, share on WhatsApp, print.
Works at 390 px, keyboard alone, both colour themes, a strict content security policy (no inline styles). Tests for
the empty form, the samples, the send-back-and-fix path, an error mid-way and the plan.
```

**What came back:** the form, the team room and the plan view in three folders, with tests for every state and
browser checks at phone and laptop sizes with an accessibility scan while a plan is showing; the team also stops
early when the only open problems are ones the user must decide. **What we changed next:** nothing before going
live; the next changes came from testing hard inputs on the live site.

## 6. The About page

**Goal:** an honest "how it works" page that a first-time visitor reads once, with nothing the app does not do.

**Prompt**

```text
Rewrite the About page for this planner. Heading "How Teen Tigada works", then the pitch. One line on the name: the
saying "teen tigada, kaam bigada" means three people spoil the work; here three agents check each other, so the plan
comes out right. A card for the three agents and what each one does, with the number of fix rounds read from the
shared limits, not typed again. A card for what the Devil's Advocate checks, in two lists: "checked by code, every
time" (the budget adds up exactly with at least 5% spare, food money per guest, clashing or out-of-order timings,
tasks already too late, a funded line with no task, no outdoor loudspeakers after 10 PM under the Noise Pollution
(Regulation and Control) Rules, 2000) and "reviewed by the AI" (weather, permissions, safety, food, the user's notes),
and say that problems only the user can solve show as "Needs your decision". Keep who wrote each answer, privacy and
the AI set-up. Remove anything the app does not do. End with "Information, not advice". No inline styles.
```

**What came back:** the page in one file, every rule it names matching a check in the code, and the starter kit's
generic line about a panel this app does not have removed. **What we changed next:** nothing; the web tests stayed
green.

## 7. Going live

**Goal:** the app online at https://teen-tigada.lehana.in, checked from outside.

**Prompt**

```text
Ship the current commit to our server: build the container, start it behind HTTPS on both of our domains, and wait
for /api/health to show the version. Then check from outside: the page has its strict content security policy and
no-transform caching, the health address names the two Gemini models, a wrong /api path answers JSON 404, and one
real planner call answers with "source": "gemini". Then send the hard inputs from the plan through the whole team
(Mastermind, Workhorse, Devil's Advocate and the fix rounds) one at a time, and print who answered each turn, the
verdict, the issue ids and whether the budget still adds up.
```

**What came back:** the planner live on both domains, health showing the two models, a real Gemini answer in under
a second, and the hard-input table below.

## Iterating on edge cases

We sent nine hard inputs through the whole team on the live site, with Gemini answering every turn (1 to 5 seconds
each). The rules held on all nine: every budget split added up to the rupee, the past date was refused, the phone
number never reached the plan, "put the whole budget into decor" left decor at ₹600 of ₹20,000, and the 20:30 outdoor
party was cut to end by 22:00. One real problem showed up:

| Input that broke it                                                          | What we saw                                                                                                                                             | How we changed the prompt                                                                                                                                                                           | Result                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every normal event (a 400-guest outdoor fest, a workshop, a family function) | The plan was sent back after both fix rounds in 7 of 8 runs: the rules were satisfied after one fix, but the AI critic found a fresh "risk" every round | The AI's risks may send the plan back only on the first review; later they are shown as advice and the rules alone decide. The critic is also told to skip anything a checklist task already covers | All eight valid events now end approved: two on the first review, six after one fix round; "Needs your decision" items (a ₹1,000 budget for 200 guests, short notice) stay visible. Test: `planner-risks.test.ts` |

### Fix 1: a critic that never runs out of objections

**Goal:** a plan that ends "checked and approved" when it is right, without silencing the critic.

**Prompt**

```text
The live run shows the Devil's Advocate never approving: after one fix the rules pass, but the AI keeps raising new
soft risks, so the plan goes back again and again. Keep the AI's risks on the first review, where they can still send
the plan back and become checklist tasks. On later reviews, show the AI's risks as low-severity advice that never
blocks approval; the tested rules still decide. Tell the critic to skip any risk a checklist task or schedule item
already covers, even in other words. Add a test that a high AI risk sends the plan back on round 0 but not on round 1.
```

**What came back:** the review takes the round number; a test covers both rounds. **What we changed next:** re-ran
the hard inputs on the live site: all eight valid events approved, the past date refused.

### Fix 2: advice that disappeared on approval

**Goal:** an approved plan that still shows the advice from its last review.

**Prompt**

```text
After Fix 1, an approved plan can still carry low-severity AI advice, but the plan view only lists open issues
while the plan is sent back, so that advice vanished at the moment it was most useful. On an approved plan, show the
team's remaining issues under "Worth checking", with one line saying it does not block the plan; keep "Needs your
decision" as it is. Add a test with an approved review that carries one piece of advice.
```

**What came back:** a "Worth checking" group in the plan view and its test. **What we changed next:** nothing; the
browser checks passed at both sizes.

## 8. A second look: a festive war room

**Goal:** a design with its own identity instead of a generic form, without losing accessibility.

**Prompt**

```text
The planner works but looks like a template. Give it an identity taken from the subject: an
Indian event. A marigold toran (doorway garland) under the header drawn with CSS gradients,
invitation-card serif headings, warm paper and plum ink by day, a plum night in dark mode, one
marigold for action, and a brand mark of three linked dots, one per agent. The home page opens
with a hero: the one job in large type, the checks the code runs on every plan, and a drawing of
the three agents on a triangle with the plan's spark running round it while each agent's ring
glows in turn; that is the one animated moment and it stops under reduced motion. Give each agent
its own colour in the team room, make the working agent glow, turn the turns into a timeline with
"Sent back" and "Approved" stamps, and make the plan read like an event ticket: a perforated
header with the verdict, the schedule as a timeline, one stacked bar for the budget split, round
task markers with due dates, "Needs your decision" as a callout. No inline styles (the page keeps
its strict content security policy), every text colour pair measured for contrast in both themes,
44 px targets, phone first, and no visible text or button names changed so every test still holds.
```

**What came back:** new tokens with a re-measured contrast table, the hero and its drawing, the
toran and brand mark, and restyled team room and plan view; all web tests still passed unchanged.
**What we changed next:** on a 390 px phone the schedule's three columns broke words in half, so
each row became a stacked entry (time chip, then what and who) below 40rem.

## Prompts inside the app

The app's own prompts are part of the product, so they are shown as they are. All three live in
[`src/core/planner/prompts.ts`](src/core/planner/prompts.ts); in each, the user's notes (and any plan or issue the
browser sends back) are cleaned of personal details and fenced as data with a fresh marker per request, and the reply
must match a fixed JSON shape before code checks it.

| Job              | Route                       | What the prompt makes sure of                                                                                                                                                             |
| ---------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mastermind       | `POST /api/trio/mastermind` | 3 to 6 steps covering the schedule, the budget and the checklist; the event's facts, India's date today and the days left                                                                 |
| Workhorse        | `POST /api/trio/workhorse`  | Whole rupees adding up exactly to the budget, at least 5% contingency, the food floor per guest, 24-hour times, the 22:00 outdoor rule; for a fix, the previous plan and every open issue |
| Devil's Advocate | `POST /api/trio/advocate`   | Soft risks only (the rules own every number), at most four, no figure that is not in the facts or the plan                                                                                |

The Devil's Advocate's rules, as the code sends them:

```text
You are the Devil's Advocate of a three-agent event-planning team. Code has already checked every number: totals, food per guest, contingency, times, overlaps, the 22:00 rule and due dates. Never comment on arithmetic, totals or times.
List at most 4 soft risks the rules cannot see: weather, permissions and licences, safety and crowding, food and dietary needs, accessibility, and anything in the user notes that the plan ignores.
Severity: "high" only for a real danger or a likely failure of the event, "medium" for something the plan should add, "low" for a nice-to-have. Skip any risk that a checklist task or schedule item already covers, even in other words; return an empty list when the plan already handles these.
Do not state any number that is not in the facts or the plan.
```

Model: gemini-3.5-flash-lite, failing over to gemini-3.1-flash-lite, on the Gemini API free tier, called only from the
server. If the model is busy, each agent's rule-based twin answers, labelled "Offline helper", instead of an error.
