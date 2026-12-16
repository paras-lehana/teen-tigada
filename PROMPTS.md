# How we prompted Trishund AI - Event Manager

We started from the user's job, not the agents: someone with a budget, a date and a guest count who needs a plan they
can trust. We wrote the shapes every agent hands to the next before any feature code, gave each part of the app one
clear prompt, and made the "checking" agent half code, half AI, so the hard mistakes are caught by rules that cannot
be talked out of them. The app was called Teen Tigada until 15 December, so earlier prompts use that name. Prompts are shown in order, lightly edited for readability; references to our own tooling are
written out in full. We started from our own generic starter kit (project setup, security headers, test harness, AI
gateway client); everything specific to this problem was built during the event. Tools: Claude Code to write and test the code; inside the app, Gemini (on Vertex AI, with the Gemini API free tier as
failover) and Sarvam AI for voice.

## Timeline

| #   | Time (IST) | Step                                             | Prompt                                                                        |
| --- | ---------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| 1   | 10:12      | Understanding the problem                        | [1](#1-understanding-the-problem)                                             |
| 2   | 10:15      | Choosing the idea                                | [2](#2-choosing-the-idea)                                                     |
| 3   | 10:18      | The contract between the agents                  | [3](#3-the-contract-between-the-agents)                                       |
| 4   | 10:22      | Building the rules and the three agents          | [4](#4-building-the-rules-and-the-three-agents)                               |
| 5   | 10:22      | Building the screens and the team room           | [5](#5-building-the-screens-and-the-team-room)                                |
| 6   | 11:23      | The About page                                   | [6](#6-the-about-page)                                                        |
| 7   | 10:56      | Going live                                       | [7](#7-going-live)                                                            |
| 8   | 11:00      | Fix: a critic that never runs out of objections  | [Fix 1](#fix-1-a-critic-that-never-runs-out-of-objections)                    |
| 9   | 11:15      | Fix: advice that disappeared on approval         | [Fix 2](#fix-2-advice-that-disappeared-on-approval)                           |
| 10  | 11:47      | A second look: a festive war room                | [8](#8-a-second-look-a-festive-war-room)                                      |
| 11  | 12:35      | A fresh-eyes review of our own code              | [9](#9-a-fresh-eyes-review-of-our-own-code)                                   |
| 12  | 13:22      | Checks before the clean-up                       | [10](#10-checks-before-the-clean-up)                                          |
| 13  | 13:41      | The clean-up in six parts                        | [11](#11-the-clean-up-in-six-parts)                                           |
| 14  | 14:03      | Proving nothing changed                          | [12](#12-proving-nothing-changed)                                             |
| 15  | 14:23      | A second review, area by area                    | [13](#13-a-second-review-area-by-area)                                        |
| 16  | 19:40      | A new home page, then every feature checked      | [14](#14-a-new-home-page-then-every-feature-checked)                          |
| 17  | 14 Dec     | The final round: a team of three                 | [15](#15-the-final-round-a-team-of-three)                                     |
| 18  | 14 Dec     | The group as Tigada's chat, and a demo tour      | [16](#16-the-group-as-tigadas-chat-and-a-demo-tour)                           |
| 19  | 15 Dec     | The testers' findings: edits, event day, speed   | [17](#17-the-testers-findings-plans-you-can-edit-the-event-day-a-faster-site) |
| 20  | 15 Dec     | Round two: change the programme, find anything   | [18](#18-round-two-change-the-programme-find-anything)                        |
| 21  | 15 Dec     | One plan on the website and on WhatsApp          | [19](#19-one-plan-on-the-website-and-on-whatsapp)                             |
| 22  | 15 Dec     | A new name, its own address, the WhatsApp logo   | [20](#20-a-new-name-its-own-address-and-the-whatsapp-logo)                    |
| 23  | 16 Dec     | The logo, three trunks, five addresses, the film | [21](#21-the-logo-its-three-trunks-five-addresses-and-a-longer-film)          |
| 24  | 16 Dec     | "Cut the budget to 18k" means 18k                | [22](#22-cut-the-budget-to-18k-means-18k)                                     |
| 25  | 16 Dec     | Real weather, Plan B for what you type           | [23](#23-real-weather-a-plan-b-for-what-you-type-and-a-sense-of-the-season)   |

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

## 9. A fresh-eyes review of our own code

**Goal:** after the redesign, code that a new teammate can read in one sitting, with nothing in it the planner does
not use.

**Prompt**

```text
The planner is live and every test passes. Before the next change, read the whole code base the way a new
teammate would on their first day, and tell us what would slow them down. Go through it one question at a time:
1. What does nothing call? Helpers, schemas, routes, scripts and test helpers this event planner never uses,
   including generic pieces we started with that the planner never needed.
2. Which comments, names and examples describe something that is not there any more?
3. Which rule is written twice: once in the server and once in the browser, or as a number in a prompt and again
   as a constant in the code that checks it?
4. Where does the code decide something by reading an English sentence instead of a field?
5. Which functions and files are too long to hold in your head: exceptions used for normal control flow, long
   components with repeated handlers, style sheets that mix several screens, colours written as raw values?
6. Which tests only cover code that should go, or would not notice a real change?
For each finding give the file and line, why it slows a reader down, the smallest fix, and the risk that the fix
changes what a user sees or what the model receives. List what you would leave alone and why. No code changes yet.
```

**What came back:** 60 findings. The ones we kept: unused helpers and an attachments path from the gateway to the job
runner that no route accepted; comments that pointed at files and examples that do not exist; the past-date rule
written in both the server and the form; four limits typed into the prompt text by hand; the team room deciding a
review's stamp by matching words in its summary; a 112-line form component; a run loop that used exceptions to stop;
four style sheets over 250 lines. **What we changed next:** we dropped the changes that only move code around (a
package split, renaming fields the browser and server share, rewording messages people read), because they would
not make the code easier to read.

## 10. Checks before the clean-up

**Goal:** proof, not hope, that the clean-up changes nothing a user sees and nothing the model receives.

**Prompt**

```text
Before anyone touches the code, build three checks that compare "before" and "after" exactly:
1. Page markup: the home page, the About page, a missing page, each of the three samples filled in and planned
   (with the AI switched off, so the result repeats), and the form with every error showing. Save the HTML with
   React's generated ids and timings normalised.
2. Computed styles: the same ten views at 1440×900 and 390×844, light and dark, with reduced motion, plus one
   desktop pass with motion on. For every element record its box and about 160 computed style properties,
   including ::before and ::after. Finish running animations and read the styles in the same step, so nothing is
   caught mid-frame.
3. What the model receives: point the server at a fake AI gateway that records every request body (dummy keys
   only) and answers "busy" so the offline helpers finish the plan. Run the three samples and save every request
   with the per-request fence markers normalised.
Run each check twice on today's build; each must match itself before we trust it. Also record plain numbers: files
and lines, files over 200 lines, the longest and the most complex function, type casts and non-null assertions.
```

**What came back:** three repeatable checks (10 pages, 50 style views, 18 model requests) and the baseline: 129 source
files, 12 files over 200 lines, the longest function 112 lines, no type casts. **What we changed next:** the second
style run hit the app's own limit of 30 AI requests a minute, so runs now wait a minute apart; a 1-pixel jump in the
sticky header went away once every view is measured from the top of the page.

## 11. The clean-up in six parts

**Goal:** every accepted finding done once, with no two changes touching the same file.

**Prompt**

```text
Group the accepted findings into six parts that never edit the same file, so each can be built, checked and
reviewed on its own:
1. Tooling and unused helpers: one `npm run check` for the whole gate, a smoke test that calls a real route, and
   no helper, barrel file or script that nothing uses.
2. Server: Express's own JSON parser with our size limit instead of a hand-written one; no attachments anywhere
   from the gateway to the job runner; the agents' jobs in their own file; one past-date rule and message in core,
   used by the server and the form.
3. Core contracts and prompts: delete unused schemas and limits; write the numbers in the prompts from the same
   constants the rules check (the plan areas, 60-character labels, at most four risks, quiet hours), and keep every
   prompt and JSON Schema sent to the model byte for byte the same.
4. Planner screens: each review records its outcome ("approved", "sent back", "stopped") as data, so the team
   room's stamps read a field instead of words in a sentence; the form fields share one change handler instead of
   a new arrow per field.
5. Style sheets: split the plan, team and hero sheets at their section comments into smaller files imported in the
   same cascade order, and move raw colours into named tokens; the built CSS must keep the same rules in the same
   order.
6. The planner's run loop: first write tests that pin down what it does today, then replace the exceptions used to
   stop it with early returns, keeping one guard for errors nobody expected.
Each part ends with the type check, lint with zero warnings, the duplicate-code check at zero, formatting, the unit
tests with their coverage floors and a production build, all green. Then three separate reviews: does the behaviour
stay the same, is the code actually clearer, is anything left half done; fix what they find. No text a user reads
changes.
```

**What came back:** six parts, each green on its own. The reviews found 61 things (15 rated medium, 46 low), such as
a test that could not fail (the calendar link check read only the first `action` parameter), the quiet-hours times
rebuilt in six places, an example in a comment that did not match what the code returns, and comments naming style
sheets that had just been split. 45 were fixed inside their part, the rest at the merge (the README's test counts, the
comments across parts); three were left with a reason, such as a CSS alias whose removal would have changed the
computed styles. **What we changed next:** the README's test counts are measured after the last fix, not
before it; they moved from 659 to 664 when the run loop's tests landed.

## 12. Proving nothing changed

**Goal:** the same app and the same requests to the model, from smaller and clearer code.

**Prompt**

```text
Merge the six parts one at a time and run the full gate. Then rebuild and compare against the baseline: the page
markup, the computed styles at both sizes and in both themes, and every request to the model must be identical.
Run the browser tests with their accessibility scans, deploy, run them again on the live site, and report the
before and after numbers in one table.
```

**What came back:** the computed styles in all 50 views and all 18 requests to the model are identical, and the page
markup is identical in all 10 views except the version number on the About page (0.2.0 to 0.2.1). All 664 unit tests
and 32 browser checks pass locally and on the live site.

| Measure                                                | Before (0.2.0)     | After (0.2.1)                         |
| ------------------------------------------------------ | ------------------ | ------------------------------------- |
| Files over 200 lines                                   | 12                 | 6                                     |
| Style sheets over 250 lines                            | 4                  | 0                                     |
| Largest file                                           | 497 lines          | 248 lines                             |
| Longest function                                       | 112 lines          | 96 lines                              |
| Source lines (TypeScript and CSS, without tests)       | 10,838             | 10,725                                |
| Scripts                                                | 4 files, 526 lines | 3 files, 300 lines                    |
| Rules written twice (the past-date check)              | 2                  | 1                                     |
| Numbers typed into prompt text instead of constants    | 4                  | 0                                     |
| Screens that decide a stamp by reading a sentence      | 1                  | 0                                     |
| Raw colour values in the plan and planner style sheets | 23                 | 1 (a mask stop, not a colour you see) |
| Type casts and non-null assertions                     | 0                  | 0                                     |
| Unit tests (core, server, web)                         | 419, 149, 96       | 372, 145, 147                         |

## 13. A second review, area by area

**Goal:** a fresh reader for every part of the code after the first clean-up, so what is left is not just what one
reader happened to notice.

**Prompt**

```text
Read the code again with fresh eyes, one area at a time: the core rules and prompts; the server and the
configuration files a reader opens first; the planner screens; the page shell and the style sheets. For each area,
report what a careful reviewer would still flag: logic written twice, a folder or file whose name says something
else, helpers that sit in the wrong module, components that repeat the same block, sizes typed by hand that the
design tokens should hold, exports nothing else uses, comments and examples that no longer match the code. Give the
file and line, the smallest fix, and the risk that the fix changes what a user sees or what the model receives.
Leave alone anything that is long only because it is a data table or a drawing.
```

**What came back:** 47 findings, all small. For example: the number of whole days between two dates worked out in
both the rules and the browser; "which budget lines have no task yet" written twice; clock maths in the file for
schema building blocks; the same fieldset reset in four style sheets; the words "Plan my event" typed in three
places; security headers in the `http` folder while plain address helpers sat in `middleware`. We kept 45 and left
two: a small change to the run loop we had just rewritten, and moving the print rules, which our style check does
not cover.

**Prompt**

```text
Group the 45 kept findings into four parts, one per area, that never edit the same file. Each part ends with the
full local gate green, then two reviews: does the behaviour stay exactly the same, and is the code actually
clearer. Fix what they find. Merge the four parts, run the gate again, and repeat the three before and after checks
against 0.2.1: page markup, computed styles and every request to the model.
```

**What came back:** four parts, each green on its own; the reviews found a handful of small things, such as a date
helper still copied in the browser and a comment naming the wrong user of a rule. One change looked right and was
not: the event-type labels, moved to the planner's profile file so the browser could reuse them, pulled the
server's planning tables into the page's JavaScript (6 KB more). **What we changed next:** the labels got a small
file of their own, and the page's JavaScript went back to about 49 KB. Then the same checks as before:
the computed styles in all 50 views and all 18 requests to the model are identical, and the page markup is identical
in all 10 views except the version number on the About page (0.2.1 to 0.2.2). All 688 unit tests and 32 browser
checks pass, locally and on the live site.

| Measure                                                     | 0.2.1         | 0.2.2         |
| ----------------------------------------------------------- | ------------- | ------------- |
| Files over 200 lines                                        | 6             | 4             |
| Functions over 40 lines                                     | 11            | 7             |
| Longest function                                            | 96 lines      | 87 lines      |
| Highest complexity of any function                          | 10            | 9             |
| Logic or wording written in two or more places (of 9 found) | 9             | 0             |
| Small font sizes typed by hand (outside the hero drawing)   | 5             | 1             |
| Source lines (TypeScript and CSS, without tests)            | 10,725        | 10,965        |
| Unit tests (core, server, web)                              | 372, 145, 147 | 395, 145, 148 |

The nine things written twice were: whole days between two dates, the UTC midnight of a date, the uncovered budget
lines check, the event-type labels, the submit button's words, the three agent route names (server and browser),
the fieldset reset, the plan's two external link buttons and one lint message. The source grew by 240 lines: 126
are comments (each of the five new files starts with a header saying what it holds, and moved helpers gained a short
example), 34 are blank, and the rest are the imports and signatures of the new files and shared components.

## 14. A new home page, then every feature checked

**Goal:** the evening before judging, make the first screen explain the product and offer its one action, then use
every feature on the live site the way different people would, and fix what falls short.

**Prompt**

```text
The planner works, but the home page reads like a tool, not like something you would trust with your event.
Redesign it as a landing page: the first screen says what it does and offers the main action, then how the three
agents work together, the rules the checker enforces, short answers to a first-time visitor's questions, and a
closing band with the same action. Keep the planner where it is, keep every colour pair readable in light and dark,
keep the strict content security policy (no inline styles or scripts), and check it on a phone and a laptop.
```

**What came back:** a first screen with an illustrated example run (the Devil's Advocate strikes a DJ night past
10 PM, the Workhorse moves it, the plan is stamped approved) beside "Plan my event"; the three agents step by step;
every rule that code checks; eight questions and answers; a closing band with the saying the name comes from. A
landing-page checklist (an action and proof on the first screen, no more than two competing actions, clear action
words, at least six questions, something that removes the risk of trying, the same action at the end, and a page
that ends with it) went from 3 of 8 to 8 of 8 at 390 and 1440 px, light and dark, with no console errors under the
strict policy. The check also found that the display font named in the styles had never loaded; it is now preloaded.

**Prompt**

```text
Now use the live site the way different people would, with the real model: both samples on a laptop and on a
phone, a keyboard-only run, an office party outdoors at 9:30 PM written in Hinglish, 200 guests on 5,000 rupees, a
college fest tomorrow, a workshop today, notes in Hindi, notes with a phone number and an email. For each run keep
the requests, the answers, screenshots and the time taken, and list everything a visitor would find wrong,
confusing or untrue, with the place in the code it comes from.
```

**What came back:** 14 live runs and 29 findings. The worst: the office party left its guests 30 minutes before
10 PM and was approved with nothing for the user to decide; the tiny budget and the fest tomorrow both read
"Verified by the Devil's Advocate: approved" while a rule had failed, and the copied plan said it "passed every
check"; the AI raised allergies in every run and invented elderly guests at a children's party; the offline helper's
badge always blamed an unavailable model, even when the model had answered and its fix broke a rule; a saved answer
looked like a fresh one; "Only 1 days are left"; and any wrong address answered 200.

**Prompt**

```text
Fix every finding a visitor would notice, each with a test that fails before the fix. Where the model is wrong,
change the prompt, not its answer. Where a rule is missing, add it to the checker in code. Then run the hardest
five cases again on the live site and compare them with the first run.
```

**What came back:** a 13th rule (an outdoor start that leaves less time before 10 PM than the event usually runs goes
to "Needs your decision" with the latest start that fits); a headline that says "Approved, with decisions for you"
whenever something is left to the user, on the page and in Copy, Download and WhatsApp; an offline badge that names
its reason; "saved answer" on a cached reply; "See what changed" listing the real differences in each fix; a real
404; a start time that has already passed refused before anything is sent; and prompt lines for meals, paid items,
invented names, weather without a city, and allergies only when the notes mention food. Checking that release on the
live site found four more, fixed in 0.3.1 and 0.3.2: the About page did not end with its action, the not-found
page's way home was a 21 px text link on a phone, the AI raised a small budget as its own risk next to the rule's
item (which sent the plan back for a fix only the user can make), and the new rule wrote "a office party".

The five hardest cases again, same inputs, real Gemini answers (the tiny budget was run once more on 0.3.1 to check
the last prompt change):

| Case                                           | 0.2.2                                                                                  | After                                                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Office party outdoors at 21:30, Hinglish notes | Approved; guests get 21:30 to 22:00 and nothing is left to decide                      | Approved, with decisions for you: 30 minutes before 10 PM, where an office party usually runs 3.5 hours            |
| 200 guests on ₹5,000                           | "Verified ... approved"; the failed budget rule only in the checks card; 5 model calls | Approved, with decisions for you; no fix round on 0.3.1: 3 model calls                                             |
| College fest tomorrow, outdoors                | Approved; short notice rated medium; a band on the schedule and no line paying for it  | Short notice rated high, for the user; the guest artist on the schedule has an Entertainment line that pays for it |
| Birthday sample on a phone                     | Short-notice warning on the app's own sample; "elderly guests" no one mentioned        | Neither                                                                                                            |
| College fest sample on a laptop                | Short-notice warning on the sample; "guests with disabilities" no one mentioned        | Neither                                                                                                            |

Across the five: allergies raised though the notes say nothing about food went from 2 of 2 runs to 0 of 2; guest
groups the notes never mention, from 2 runs to 0; plans headlined plain "approved" while something waited on the
user, from 4 of 5 to 0 of 5. What did not change: the AI still rates the cold of a January night outdoors as a high
risk without knowing the city (it no longer names a place), and once it raised the cold again after the fix had
added heaters. After the first round such notes are shown as "Worth checking" and no longer decide the verdict.

| Measure                                                 | 0.2.2         | 0.3.2                             |
| ------------------------------------------------------- | ------------- | --------------------------------- |
| Landing checklist (of 8; phone and laptop, both themes) | 3             | 8                                 |
| Rules code checks on every plan                         | 12            | 13                                |
| A wrong address                                         | 200, app page | 404, the app's own not-found page |
| Unit tests (core, server, web)                          | 395, 145, 148 | 412, 147, 164                     |
| Browser checks with accessibility scans                 | 32            | 32                                |
| Source lines (TypeScript and CSS, without tests)        | 10,965        | 12,599                            |

The new home page is about 1,060 of the 1,634 new source lines, 644 of them the drawing's and the sections' styles.
Our own size check failed on 0.3.0; its ceiling went from 11,500 to 13,000 lines with that reason written in the
commit.

## 15. The final round: a team of three

**Goal:** Teen Tigada reached the final round, and two people joined: one tests on the live site, one scouts ideas.
They sent eight ideas and their own prototype's background themes. Turn the ones that help a person planning an event
into working features, without letting the AI decide anything code can check.

**Prompt**

```text
The team sent eight ideas: a Solo vs Trio arena with a replay, planning from one sentence, a Monte Carlo budget,
live Plan B drills, a reality check against festivals and permissions, an injection shield people can try to break,
a shareable plan passport, and tasks with reminders and approvals. For each one, say what it adds for someone
planning an event and what could go wrong, then build them. Every number, date and score must come from tested
code; the AI may write words, never figures. Nothing is sent to anyone without a person pressing a button.
```

**What came back:** a short review first, then eight engines in plain code, each with its tests. The review changed
three ideas. The budget simulation is seeded, so the same plan always gets the same odds (a random answer on every
click looks broken). The arena scores both plans with the same 13 rules the Devil's Advocate uses, instead of asking
an AI which plan is better. "Autonomous execution" became tasks with owners, due dates, approvals and a reminder you
forward yourself: an event planner that messages vendors on its own would be a liability. The reality check reads
holiday, festival, exam and monsoon tables for 2026 and 2027, each with a source, rather than asking a model what
falls on a date.

**Prompt**

```text
Now one assistant for all of it. A chat in the corner of every page that can fill the form from one sentence
without running it, start the planner when the person says yes, and answer "what if 100 more people come?" or "it's
raining, what now?" by running the right tool and opening its tab under the plan. Typing or talking, in English,
Hindi or Hinglish. The same brain should answer in our team's WhatsApp group and through an API with a key, so
there is one place to fix a wrong answer. If the model is down, it still has to work.
```

**What came back:** one router prompt that picks one of 12 tools and fills its arguments (the tool computes every
number), the same router as plain code that reads the words when the model is unavailable, and four doors to it:
the chat widget, voice (speech to text and back, server-side), the WhatsApp group, and `POST /api/v1/chat` with a
key. Each answer carries a card with the tool's result and says whether the model or the word reader understood the
question. An attack is stopped by the shield before any model sees it, and the home page now invites people to try.

**Prompt**

```text
Ask every sample question in the chat the way a visitor would, once with no plan and once with a plan on the page,
with the model switched off so you test the fallback too. Then try an empty voice recording and a voice service
that times out. List what answers the wrong thing, and fix each with a test that fails first.
```

**What came back:** the word reader missed "for 300" and "40 kids" as the guest count, sent "Will we stay in
budget?" to the general answer instead of the budget check, and answered "what if 100 more people come?" with the
product description when no plan existed yet (it now asks for the plan first, and when the form is already filled it
says one "yes" starts the trio). Two "Try these" questions asked for two tools at once while the assistant runs one
per question; there is now one question per tool. On the voice side, a silent recording came back as an error
instead of "I could not hear that", and a timed-out voice key stopped the next key from being tried. Both fixed. The
WhatsApp typing dots never hold back an answer: the answer goes out the moment it is ready.

**Prompt**

```text
Run the whole check the way a visitor's browser would: every page, the chat and theme panels open, and every
toolkit tab under a finished plan, at laptop and phone size, light and dark, with the accessibility scans. Fix what
fails, and say when a failure is the test's fault rather than the app's.
```

**What came back:** three findings. On a laptop the chat launcher shows "Tigada · Online", but its accessible name
was "Open the Teen Tigada assistant", so someone using voice control who says "click Tigada" would not reach it; the
name now starts with the words on screen (WCAG 2.5.3, label in name). Several checks failed with "429 Too Many
Requests": the new checks planned a sample event 18 times from one address, past the AI routes' limit of 30
requests a minute. The limit stayed; each answer is now scanned in both colour schemes instead of being planned
twice, so the suite asks for 12 plans and runs in under a minute. And one failure was the test's: on a phone the
chat closes after filling the form so the form can be seen, while the test was still waiting for a reply inside it.
Run against the live site, one chat reply stalled on its way to the browser and the chat kept its busy line for 90
seconds. The same sentence and four rewordings, answered fresh 17 times on the live server by each of the three
models (once by the word reader), filled the form every time, so the fix went into the page: every request now ends
within 100 s with a plain "please try again" (version 0.4.1). Reading the 14 saved demo answers then showed one more
thing: Tigada's lead line is written before the tool runs, and over a rain drill it said the Devil's Advocate
suggested moving indoors while the drill's steps said cover up and start later. The router now writes only what it is
doing, never the result (version 0.4.2). Last, the landing check on the live site at phone size: the new "Try to
break it" box used 15 px text, which makes iPhone Safari zoom the page; it is 16 px now (version 0.4.3).

| Measure                                          | 0.3.2         | 0.4.3                                                        |
| ------------------------------------------------ | ------------- | ------------------------------------------------------------ |
| Ways to ask                                      | the form      | the form, a chat, voice, a WhatsApp group, an API with a key |
| Tools the assistant runs                         | no assistant  | 12                                                           |
| Toolkit tabs under a plan                        | 0             | 8                                                            |
| Colour palettes (each light or dark)             | 1             | 6                                                            |
| Rules code checks on every plan                  | 13            | 13                                                           |
| Unit tests (core, server, web)                   | 412, 147, 164 | 729, 215, 247                                                |
| Browser checks with accessibility scans          | 32            | 46                                                           |
| Source lines (TypeScript and CSS, without tests) | 12,599        | 29,325                                                       |

Our own size check's ceiling went from 13,000 to 31,000 lines, with the reason written in the commit. Each folder
still holds at most 20 source files, so three folders were split into subfolders (drills, reality and what-if under
the tools; voice and messages under the assistant; one folder per area for the styles).

## 16. The group as Tigada's chat, and a demo tour

**Goal:** the team uses its WhatsApp group as the chatbot itself (it saves the number's per-chat allowance), so every
message there should get an answer, and anyone (a teammate, a judge) should be able to see every feature without
knowing where to click.

**Prompt**

```text
Why is it not answering in the group? The group is the chatbot, the same as the website's, so answer every message
from a person there, no tag needed, just never the bot's own number. Use the same brain and prompt as the website, so
a change in one place changes both. Then make a demo walkthrough with spotlights and highlights that anyone can
choose to see the features.
```

**What came back:** the messages had arrived; the group door answered only messages that started with "Tigada" (and
an @-mention arrives as "@" and a phone number, so even a tag did not count), and it logged nothing when it skipped
one, so a quiet group looked like a broken one. Now every message with words, and every voice note, from anyone but
the number itself goes to the same `converse()` the website uses; photos, stickers, reactions and emoji-only
messages are skipped, and every skip is logged with its reason, never the text.

The demo tour has 18 steps and drives the real app the way a visitor would: it fills the college fest sample through
the form's own state, presses the planner's own submit, and opens each toolkit tab through the same event the
assistant uses, so it shows the live product, not a recording. While the agents work it shows the parts that need no
plan (the rules, the shield, Tigada, the themes); a step that needs the plan waits on the team room and carries on by
itself. The site allows no inline styles, so the spotlight is an SVG mask drawn with geometry attributes, and the card
docks to the free side of the screen instead of floating at computed coordinates. Checking it at 390 px found one
more thing: the header's new button squeezed the name into three lines ("Teen / Tigad / a"), so on phones under 480 px
the "Home" link steps aside (the name already links home). Walking the tour on the live site found one more: on a
phone, "Watch the three agents work" showed the form, because pressing "Plan my event" scrolled to the planner after
the spotlight had scrolled to the team room; the action now runs first (version 0.5.1).

| Measure                                          | 0.4.3                        | 0.5.2                                         |
| ------------------------------------------------ | ---------------------------- | --------------------------------------------- |
| WhatsApp group messages Tigada answers           | only those starting "Tigada" | every message with words, and voice notes     |
| A skipped group message in the log               | nothing                      | one line with the reason, never the text      |
| Guided tour                                      | none                         | 18 steps, from the header, the hero or /?tour |
| Unit tests (core, server, web)                   | 729, 215, 247                | 729, 219, 260                                 |
| Browser checks with accessibility scans          | 46                           | 50                                            |
| Source lines (TypeScript and CSS, without tests) | 29,325                       | 30,345                                        |

## 17. The testers' findings: plans you can edit, the event day, a faster site

**Goal:** the testers found three gaps (Plan B only offered buttons; "venue costs 4000rs" was not understood; a change
asked in the chat never reached the plan on the page) and suggested locks, editable amounts, an event-day dashboard and
a QR for guests. The owner added: make the site faster and easier to find.

**Prompt**

```text
My testers found: Plan B has only suggestions, nothing to type; in What if, "venue costs 4000rs" or "décor cost cuts
to 600rs" is not understood, and What if should update the budget split; a venue cost changed through the chatbot
never reaches the main budget. They suggest commitment locks (freeze what is booked, show exact changes, one-click
Undo), editable prices that re-run the checks, a live event dashboard that mixes What if and Plan B with the chatbot,
and an event QR that guests scan for timings, a chatbot and complaints that reach the dashboard. Then work on loading
speed, SEO and snappiness.
```

**What came back:** first an edit layer under the whole page: every hand edit, what-if or Plan B becomes a new version
of the plan, judged again by the same 13 rules with no AI call, with the AI's notes kept, one-click Undo, and a note
naming exactly what changed ("Food and drinks: ₹60,000 → ₹82,286"). Budget lines can be locked; a change to one line is
shared by the unlocked lines in proportion, in whole rupees, so the total never moves; a what-if keeps locked lines; a
drill that needs money from a locked line moves none and says why. The what-if reader learned budget lines in English
and Hinglish (and rupees written after the figure, "600rs"), the Plan B tab got a sentence box read by the same word
reader as the chat, and a chat what-if now comes back as an action the page applies through the same code, with its
locks. The event day was built in parallel: a guest page reached by a QR (only the event, date and timings travel in
it; the chat answers only from those facts, and its answer is dropped for the offline helper if it names a figure the
facts do not have), problem reports kept in memory for up to 7 days, and a dashboard with the event clock, Plan B and
the reports. The speed pass prerendered the home and About pages, loaded the chat panel, the toolkit and the tour only
when needed, and sent pages compressed.

Two things went wrong on the way and were fixed before release: the prerendered form kept the build day as its earliest
date (it now waits until the browser owns the page), and a development server left running since the day before kept
restarting on the test port and answered half of one test run with another build.

| Measure                                          | 0.5.2          | 0.6.0              |
| ------------------------------------------------ | -------------- | ------------------ |
| "venue costs 4000rs" in What if                  | not understood | applied, with Undo |
| Budget lines a reader can lock                   | 0              | all                |
| First paint at 390×844, throttled lab run        | 2.8 s          | 1.8 s              |
| JavaScript on first load (gzipped)               | 191 kB         | 159 kB             |
| Unit tests (core, server, web)                   | 729, 219, 260  | 827, 256, 286      |
| Browser checks with accessibility scans          | 50             | 54                 |
| Source lines (TypeScript and CSS, without tests) | 30,345         | 34,708             |

## 18. Round two: change the programme, find anything

**Goal:** the testers used 0.6.0 for a day and hit three walls: a guest could not send a suggestion without picking a
problem, the dashboard did not understand "extend the games", and the dashboard itself was hard to find again. A
teammate also sent a prototype with a sidebar and asked if it would suit our site.

**Prompt**

```text
More observations from my testers. 1) On the guest page the message needs a problem picked first; a guest who wants to
suggest "let's play musical chairs" cannot. 2) On the live dashboard, "guests are telling to extend games time to 8pm
from 7:30pm" gets no useful answer. 3) The dashboard is hard to reach: one of us found it last night and could not find
it today. 4) Can we add a sidebar like the one in this prototype, so every feature is easy to explore? Beside the plan
on a computer, a drop-down button on a phone.
```

**What came back:** a guest's message needs no category; the server reads the kind from the words. A new kind of change,
"this block ends at…", joined the what-if reader, so the same sentence works in the dashboard, in What if and in the
chat. It reads the schedule while it reads the words: "to 8" is 8 PM because the games start at 6:30 PM, "from 7:30pm" is
the old time, and "power cut till 8" is still a power cut. The dashboard got a place in the header, a sample party for
visitors without a plan, and the last plan kept on the visitor's own device. The menu is one list of links drawn two
ways, so a place can be opened from any page and shared.

Writing down every feature for a full product description at the same time found two more: the Plan B box suggested
"juice is running out" but did not understand it, and the chat did not remove phone numbers before calling the model
(the notes did). Both are fixed and tested. Filming the live site for the launch video found two more, fixed in 0.6.2: with the AI
answering, its advice on an approved plan made any edit read "some problems are still open", and a block that only ended
later read "nothing needed to change". The offline tests had missed the first because the offline helper leaves no such
advice.

| Measure                                          | 0.6.0          | 0.6.1              |
| ------------------------------------------------ | -------------- | ------------------ |
| "extend games time to 8pm from 7:30pm"           | not understood | applied, with Undo |
| A guest's suggestion without picking a problem   | refused        | filed and shown    |
| Presses from any page to the dashboard           | 5              | 1                  |
| Places in the plan menu                          | no menu        | 16                 |
| Unit tests (core, server, web)                   | 827, 256, 286  | 868, 257, 304      |
| Browser checks with accessibility scans          | 54             | 56                 |
| Source lines (TypeScript and CSS, without tests) | 34,708         | 36,148             |

## 19. One plan on the website and on WhatsApp

**Goal:** the website and the WhatsApp group were two separate planners with one brain. A plan made in one could not be
opened in the other.

**Prompt**

```text
Let every plan be saved, so a plan from the website can be continued on WhatsApp and one from WhatsApp on the website.
The person just types the plan ID. Give the options where they are needed, like "send to WhatsApp" while planning on
the website, so it feels like one seamless ecosystem.
```

**What came back:** a plan ID a person can read out on a phone call, and one saved plan behind every door instead of copies
that drift apart. The hard part was two people changing it at once. Each save names the version it was made from; the
server refuses one made from an older version, the page takes the newer one first as an edit with what changed, and the
reader's own edit is one Undo away. On WhatsApp the assistant always works on the newest version, and says so when the
website was faster. The ID in a message is read by code, not by the model, so opening a plan needs no AI and cannot be
misheard.

Saving plans also changed a promise: until now nothing was kept on our server. So the page says what is kept, until when
and who can open it, next to a delete button, and the old "plan ID" on the passport became a fingerprint, because two
IDs for one plan would confuse everyone.

| Measure                                          | 0.6.2         | 0.7.0                   |
| ------------------------------------------------ | ------------- | ----------------------- |
| Open a WhatsApp plan on the website              | not possible  | plan ID or link         |
| A change on one side shows on an open page       | never         | within about 12 seconds |
| Two changes at the same moment                   | (two copies)  | none lost, with Undo    |
| Unit tests (core, server, web)                   | 870, 257, 304 | 896, 277, 316           |
| Browser checks with accessibility scans          | 56            | 58                      |
| Source lines (TypeScript and CSS, without tests) | 36,153        | 37,704                  |

## 20. A new name, its own address and the WhatsApp logo

**Goal:** the product got a name of its own and a domain to match. Everything a person sees had to change with it,
without losing anything people had already saved or shared.

**Prompt**

```text
We bought trishund.in. Host the app there as its main address and keep the old address working. Use the real WhatsApp
logo on every "send to WhatsApp" option. The name is now Trishund AI - Event Manager: use it everywhere instead of
Teen Tigada.
```

**What came back:** one place for the name (`src/core/product.ts`) already fed the titles, share texts and the model's
rules, so most of the rename was one line; the rest was copy written around the old saying, which needed new words, not
a search and replace. Trishund means "three trunks": the line above the headline now reads "three trunks, one wise
head", and the closing band strikes out the second "तीन" in "तीन सूंड, तीन सोच" for "एक": three agents, one mind. The
assistant is now Trishund, and the WhatsApp group still understands its old name, because people type what they are used
to. What a visitor saved in the browser keeps its old key, so nobody loses a theme, a chat or a plan, and every plan ID
still opens. The logo is WhatsApp's own glyph in white on its green, so it reads the same on light, dark and coloured
buttons; the words beside it stay the button's name for screen readers.

| Measure                                          | 0.7.0                             | 0.8.0                                 |
| ------------------------------------------------ | --------------------------------- | ------------------------------------- |
| Main address                                     | teen-tigada.lehana.in             | trishund.in (the old one still works) |
| WhatsApp actions with the real logo              | 0 of 5 (three had a drawn bubble) | 5 of 5                                |
| Names the WhatsApp group answers to              | Tigada                            | Trishund, Trishund AI, त्रिशुंड, Tigada  |
| Unit tests (core, server, web)                   | 896, 277, 316                     | 898, 282, 316                         |
| Browser checks with accessibility scans          | 58                                | 58                                    |
| Source lines (TypeScript and CSS, without tests) | 37,704                            | 37,777                                |

## 21. The logo, its three trunks, five addresses and a longer film

**Goal:** the product had a name and a domain, but no face. The owner brought the logo and asked for the rest of the
brand around it.

**Prompt**

```text
Here is our logo: Ganpati with three trunks, and the three trunks are the trio. Use it on the website, and somewhere show
the trunks as the three agents, animated. Give the product its own subdomains: demo for the video, about for the product,
whatsapp to join the bot, chat to chat. Keep everything on the main site as it is; just link them from the header. Then
rework the demo video with the new name, show a plan continuing from the website to WhatsApp, highlight the WhatsApp bot
and the domain, and make it a bit longer.
```

**What came back:** the logo became the header mark, the chat's face and the site icon, and "How it works" now shows the
head with each trunk lighting up in its agent's colour, left to right: the Mastermind plans, the Workhorse builds, the
Devil's Advocate checks. Under reduced motion all three stay lit, so the meaning never depends on movement. The four
subdomains are small static pages beside the app (demo, about, whatsapp) or the app itself with the chat open (chat);
the header links them, and nothing left the main site.

The film is two minutes and shows a plan carried from the website into a WhatsApp group and back. Its WhatsApp answers
are the assistant's own words, recorded by a second copy of the app whose messages were kept instead of sent, so the
group saw nothing and the open web page still changed by itself. Recording them found three real bugs, each now fixed
with a test: schedule lines in the cards dropped their minutes ("6 PM–7 PM" for a half-hour block), a plan opened by its
ID claimed "after 0 fix rounds" when the count was not saved, and a new plan made where another was open lost its plan ID
when both were at their first version, because only the version numbers were compared.

| Measure                                          | 0.8.0                     | 0.9.2                                                 |
| ------------------------------------------------ | ------------------------- | ----------------------------------------------------- |
| The product's face                               | three linked dots         | the logo: header, hero line, chat, icon, How it works |
| Addresses                                        | trishund.in               | trishund.in + demo, about, whatsapp, chat             |
| Demo film                                        | 84 s, made as Teen Tigada | 2 min, website ⇄ WhatsApp, real answers               |
| A half-hour block in a card                      | "6 PM–7 PM"               | "6:30 PM–7:00 PM"                                     |
| New plan in a group, both at version 1           | no plan ID in the answer  | plan ID and link                                      |
| Unit tests (core, server, web)                   | 898, 282, 316             | 900, 283, 321                                         |
| Browser checks with accessibility scans          | 58                        | 58                                                    |
| Source lines (TypeScript and CSS, without tests) | 37,777                    | 37,943                                                |

## 22. "Cut the budget to 18k" means 18k

**Goal:** a tester sent a plain sentence and the plan went the wrong way. Fix the reading, not only the one sentence, and
prove it with the real model.

**Prompt**

```text
Our tester found a problem in Plan B and in the chat, and the same on WhatsApp. The plan was for 40 guests and 25k. He
wrote "cut the budget to 18k and 30 more guests are coming" and it made the budget 25k + 18k = 43k instead of 18k, and
the guests did not change. It only understood "make the overall budget 18k from 25k". Plan B said it could not tell
what went wrong for "Entertainment and games are cancled", and "guests are arriving 30min late" became a late speaker.
These are genuine cases, so fix this understanding and the cases like it. Run the real assistant in a loop: write down
the answer you expect, check the real answer, change the prompt or the code, and run it again until it is at least as
good as you expected. Repeat with many different sentences.
```

**What came back:** the cause was in code, not in the model. The reader looked at the whole sentence for a direction,
so the "more" in "30 more guests" turned "cut the budget to 18k" into a step of 18k; and it read only one change per
message. Now a message is split into clauses ("and", "aur", commas, "with"), each clause gets its own direction ("to
18k", "is now 18k", "18k kar do" and "18k tak" name the new figure; "by 5k", "5k more", "5k kam" and "remove 5k" are
steps; a named old figure, "from 25k" or "25k se ghata ke 18k", makes the other figure the new one), and all the changes
are applied together with one Undo. The person's own words are read before the assistant's rewording of them, the
assistant is told to copy the change word for word, and when the model picks "change the plan" for words that describe
a problem with no change, code runs Plan B instead. Plan B gained a "guests arrive late" drill and reads cancelled
entertainment, typos included.

The loop ran the real assistant on a copy of the new build beside the live app, with a plan for 40 guests and ₹25,000,
and compared every answer with the figures a person expects. The first set of 26 sentences came from the tester and
their neighbours; a second set of 30 was written after the first fix and kept back as a check. That second set found
four more gaps ("18k tak", "remove 5k", "25k se ghata ke 18k", "in 18k with 60 people"), each fixed and added to the
unit table, and then both sets were run again.

| Measure                                                         | 0.9.2                   | 0.9.3                          |
| --------------------------------------------------------------- | ----------------------- | ------------------------------ |
| "cut the budget to 18k and 30 more guests are coming" (40, 25k) | ₹43,000, 40 guests      | ₹18,000, 70 guests, one Undo   |
| "guests are arriving 30min late"                                | the entertainer is late | Plan B: guests are 30 min late |
| Real-model eval, testers' set (26 sentences)                    | 15 as expected          | 26                             |
| Real-model eval, held-back set (30 sentences)                   | 19 as expected          | 30                             |
| Unit tests (core, server, web)                                  | 900, 283, 321           | 961, 285, 321                  |
| Browser checks with accessibility scans                         | 58                      | 58                             |
| Source lines (TypeScript and CSS, without tests)                | 37,943                  | 38,225                         |

## 23. Real weather, a Plan B for what you type, and a sense of the season

**Goal:** our QA tester went through every feature on a phone and on WhatsApp and sent screenshots. Three of them showed
the assistant missing what a person meant. Fix those, the cases like them, and every other problem the screenshots show.

**Prompt**

```text
Here are a few examples that need work. When asked about the weather, the chat said it was checking the forecast, but
it only showed a reality check with no weather: add a weather service to get the actual weather. Plan B still picks one
of the preset options instead of making a Plan B for what we typed. I said the birthday person is stuck in traffic and
will be 45 minutes late, with 25 guests already hungry, and it gave "guests are 45 minutes late". And when I asked to
put the LED wall and the mixing console in an open lawn with no canopy and serve only chilled shakes and ice cream at
9 PM on 1 January, it said everything looks good. It is freezing then; it should suggest serving something else. Build
the context from all the tester's screenshots and fix what they show too.
```

**What came back:** a city on the form, and real weather from Open-Meteo (free, no key) fetched by our server: the live
forecast within 15 days of the date, the same week in the past five years further out, and measured monthly averages
for ten Indian climate regions when the service cannot be reached. The Reality check, the chat, voice and WhatsApp show
the numbers first and then what to do about them. Plan B now reads a message part by part, so the late person and the
hungry guests are two facts, not one: a new Plan B for a late guest of honour feeds the guests who are already there
and moves dinner before the cake. For anything no standard Plan B covers, the model writes one for the exact words, and
code checks every time and rupee in it against the plan before it is shown; if the check fails, code's own Plan B names
what the problem is about and says so. Every plan and change is read against the weather on the date, and code, not the
model, now writes the reply to a change, so the chat can no longer say it changed something it did not. The tester's
screenshots also gave ten smaller fixes (New Year's Eve, a sponsor email for a private party, the shield's label and
others).

The same loop as section 22, with the real model: 24 new sentences, six from the tester's reports and 18 written before
any fix and kept back. The first build missed two (a double-booked hall, hot soup at an outdoor lunch in May); a second
round showed the model's own variety (a winter menu without a warm note, a Plan B draft that failed code's check), and
both were fixed in code, not by retrying.

| Measure                                                          | 0.9.3                        | 0.10.0                                      |
| ---------------------------------------------------------------- | ---------------------------- | ------------------------------------------- |
| "The birthday person is 45 minutes late, 25 guests are hungry"   | "guests are 45 minutes late" | the birthday person is late; dinner first   |
| "What will the weather be on the day?" (Delhi, 6 Jan)            | no numbers                   | 8–17°C, about 12°C at the party, fog advice |
| LED wall in the open, only ice cream at 9 PM on 1 January        | "Looks good", "Done"         | "Check this": a hot counter, a canopy       |
| Real-model eval, new sentences (6 from the tester, 18 kept back) | 3 of 24 as expected          | 24 of 24 (on the released build)            |
| Real-model eval, the 56 sentences of section 22                  | 56                           | 56                                          |
| Unit tests (core, server, web)                                   | 961, 285, 321                | 1,081, 320, 337                             |
| Browser checks with accessibility scans                          | 58                           | 58                                          |
| Source lines (TypeScript and CSS, without tests)                 | 38,225                       | 43,009                                      |

## Prompts inside the app

The app's own prompts are part of the product, so they are shown as they are. The three agents' prompts live in
[`src/core/planner/prompts.ts`](src/core/planner/prompts.ts), Trishund's router in
[`src/core/assistant/router.ts`](src/core/assistant/router.ts) and the Solo plan in
[`src/core/tools/arena.ts`](src/core/tools/arena.ts); in each, the user's notes (and any plan or issue the
browser sends back) are cleaned of personal details and fenced as data with a fresh marker per request, and the reply
must match a fixed JSON shape before code checks it.

| Job               | Route                       | What the prompt makes sure of                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mastermind        | `POST /api/trio/mastermind` | 3 to 6 steps covering the schedule, the budget and the checklist; the event's facts, India's date today and the days left                                                                                                                                                                                                                                                                       |
| Workhorse         | `POST /api/trio/workhorse`  | Whole rupees adding up exactly to the budget, at least 5% contingency, the food floor per guest, 24-hour times, the 22:00 outdoor rule, a budget line for every paid item, a meal across lunch or dinner, no invented names; for a fix, the previous plan and every open issue                                                                                                                  |
| Devil's Advocate  | `POST /api/trio/advocate`   | Soft risks only (the rules own every number and the budget's size), at most four, no figure that is not in the facts or the plan, weather from the month only, allergies only when the notes mention food                                                                                                                                                                                       |
| Trishund's router | `POST /api/assistant/chat`  | One tool per message with its arguments, never a number the tool will compute, and a lead line that says what it is doing, never the result; events and Trishund AI only, other topics declined in one line; the reply in the person's language (Hinglish in Roman letters); the thread and the message fenced as data; the reply's length set by where it is read (chat, voice, WhatsApp, API) |
| Solo plan         | `POST /api/arena/solo`      | Deliberately one plain line ("plan this event in one reply") and none of the trio's rules, so the arena compares the trio with a plain AI call; both plans are then scored by the same 13 rules                                                                                                                                                                                                 |

The Devil's Advocate's rules, as the code sends them:

```text
You are the Devil's Advocate of a three-agent event-planning team. Code has already checked every number: totals, food per guest, contingency, times, overlaps, the 22:00 rule, due dates and whether the budget is big enough for the guests (that is the user's decision). Never comment on arithmetic, totals, times or the size of the budget.
List at most 4 soft risks the rules cannot see: weather, permissions and licences, safety and crowding, food and dietary needs, accessibility, and anything in the user notes that the plan ignores.
Severity: "high" only for a real danger or a likely failure of the event, "medium" for something the plan should add, "low" for a nice-to-have. Skip any risk that a checklist task or schedule item already covers, even in other words; return an empty list when the plan already handles these.
Do not state any number that is not in the facts or the plan.
The city is not known: judge the weather only from the month and whether the venue is indoors or outdoors, and never name a place.
Raise allergies or special diets only when the user notes mention food needs; raise children, elderly or disabled guests only when the notes mention them.
```

Models: Gemini on Vertex AI (gemini-3.5-flash, then gemini-3.1-flash-lite) on Google Cloud trial credit, failing over to
gemini-3.5-flash-lite on the Gemini API free tier, called only from the server. If the models are busy, each agent's
rule-based twin answers, labelled "Offline helper" with the reason, and Tigada's word reader picks the tool, instead
of an error.
