# Changelog

All notable changes to Trishund AI - Event Manager (called Teen Tigada until 0.7.0) are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). One version everywhere: `package.json`,
the README version line, this file and `/api/health` always agree (a test checks the first three).

## [0.10.1] - 2026-12-16

Fixes from an independent check of 0.10.0 on the live site, at phone and desktop sizes.

### Fixed

- A hot (or cold) event whose plan already has shade or heaters no longer says "Mild weather" with a tick: it says it is
  hot or cold, that the plan has cover for it and to keep it in place, as a "check this" note.
- A late bride, groom or couple holds the ceremony, never a "Vendor setup" block before the guests arrive; and when the
  guests are hungry, dinner moves up even if the same person runs the cake and the dinner.
- On a phone, a Plan B or a "Check this" answer in the chat stays on screen (the toolkit tab still opens behind it).
- A Plan B reply never says "I am updating your plan": code writes it ("Here is a Plan B for that. Your plan stays as
  it is unless you apply it."), and a Plan B for something no playbook covers is never marked "looks good".
- A misspelt city ("Bangalor", "Hydrabad") finds its place, and a city that cannot be found is a warning, not a tick.
- Smaller: "with rain is rare" read aloud is now "with little rain"; no sponsor-email suggestion for a private party; the
  weather panel is set apart from the permissions notice.

## [0.10.0] - 2026-12-16

Real weather, a Plan B written for the situation typed, and season sense, from the team's QA round.

### Added

- **Real weather on the event's date.** An optional **City** on the form (or a city named in the chat). Within 15 days of
  the date the Reality check shows the live forecast; further out, the same week in the past five years; with no
  connection, monthly averages for ten Indian climate regions (2015–2024, measured, labelled as averages). The card leads
  with the numbers ("Weather in Delhi on Wed, 6 Jan 2027 (same week, past 5 years): usually 8–17°C; 12–14°C during the
  event; rain on 1 day in 10"), then advice: hot drinks and a corner for shawls on a cold evening, a canopy and covers
  for sound and power in rain, shade and water in heat, travel time in fog. The chat, voice and WhatsApp say the numbers
  when asked about the weather. Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), fetched by our
  server only; only the city and the date leave it.
- **A Plan B written for the situation typed.** "Birthday person is stuck in traffic, arriving 45 mins late, and 25
  guests are already hungry" is now read clause by clause: a new **guest of honour is late** Plan B (birthday person,
  bride, groom, couple) serves starters to the 25 now and moves dinner before the cake, never later. The chief guest and
  the CEO are named as typed. A problem no standard Plan B covers ("the cake fell", "a guest fainted", "the venue
  double-booked our hall") gets one written by the AI for those words, with every time and rupee checked by code; when
  the AI cannot, code's own Plan B names what it is about and says so. On the website, in the chat, on WhatsApp and on
  the event-day dashboard.
- **Season sense.** Plans and changes are read against the weather on the date: "serve only chilled shakes and ice-cream
  at 9 PM" on a January night suggests a hot counter (masala chai, coffee, soup, gajar halwa); an LED wall and sound desk
  in the open at night asks for a canopy; hot soup at an outdoor lunch in May asks for cold drinks and shade; rainy
  spells ask for cover. These are suggestions for you; they never send a plan back.

### Fixed

- **The chat never claims a change it did not make.** Code writes every what-if reply. A change that changes nothing
  ("place the console in the open lawn" on an outdoor plan, a date that is already the date) says "Nothing changed" and
  is not offered as an edit; the menu and the stage layout, which the plan does not hold, are named as not changed.
  "Keep the DJ console in the garden" no longer moves an indoor party outdoors. "Extend party time by more 30min" adds 30
  minutes indoors and says how many fit before 10 PM outdoors. A vendor quote "… = 56,640" sets that budget line.
- From the QA tester's screenshots: New Year's Eve is flagged as a big day; the event kit offers a sponsor email only for
  public events; the invite says "Dinner will be served."; the poster lists the meal; a guest's message confirms "Sent
  to the organisers. Thank you!" and the dashboard counts "1 open: 1 message."; a message stopped by the shield says no
  AI was used; the approved verdict no longer says "nothing to fix" above advice; the host's own tasks say "Remind
  yourself"; the drinks Plan B no longer warns about hot weather in winter, asks the caterer first, sends one volunteer
  from a small crew and never takes the spare money below 5%; "Plan B · Plan B:" is no longer doubled.
- Checked with the real model on 24 new sentences (6 from the QA round, 18 written before the fix and kept back): 3 of 24
  as expected on 0.9.3, 22 of 24 on the first build, 24 of 24 on the released build; the 56 sentences of
  0.9.3 still pass 56 of 56.

## [0.9.3] - 2026-12-16

Understanding what testers really type, from the team's test round.

### Fixed

- **"Cut the budget to 18k" now means a budget of ₹18,000**, not ₹18,000 less or more. A message that named the new figure
  but also said "more" somewhere ("overall budget is now 18k and 50 more guests are coming") was read as a step and the
  budget went from ₹25,000 to ₹43,000. Each part of a sentence now has its own direction: "to 18k", "is now 18k", "make
  it 18k", "only 18k", "18k kar do" and "18k tak" name the new figure; "by 5k", "5k more", "5k kam" and "remove 5k"
  are steps; when the old figure is named ("from 25k", "25k se ghata ke 18k") the other figure is the new one.
- **Two changes in one message are both made**: "cut the budget to 18k and 30 more guests are coming" (or "can we do it
  in 18k with 60 people?") changes the budget AND the guests, on the website, in the chat, on WhatsApp and on the event-day dashboard, and one Undo takes both back.
  If one of them cannot be made, neither is.
- The chat and WhatsApp now read the person's own words before the assistant's rewording of them, and the assistant is
  told to copy the change word for word and never work out a figure itself. When the model picks "change the plan" for
  words that describe a problem on the day and no change, code runs the Plan B drill instead.
- Checked with the real model on 56 sentences (26 from the testers' round and its neighbours, 30 written afterwards and
  kept back until the fix was done): 15 of 26 and 19 of 30 read as a person expects before, 56 of 56 after.
- **Plan B reads cancelled entertainment and late guests**: "Entertainment and games are cancled" (typo included) is a
  vendor no-show for the entertainment line, "the DJ cancelled" and "the band backed out" too; "guests are arriving 30min
  late" is a new drill, **Guests arrive late**, that holds the first item after arrivals instead of treating it as a late
  speaker. "The chief guest is late" is still the late-speaker drill.
- "10 guests won't come" with a phone's curly apostrophe, "can't come" and "will not come" are read as fewer guests; a
  number of minutes or a clock time ("guests are arriving 30min late", "guests at 6:30") is never read as a head count;
  "inside and outside" stays unclear instead of picking one.

## [0.9.2] - 2026-12-16

### Fixed

- A new plan made in a WhatsApp group (or through the API) where another plan was already open now always comes back with
  its plan ID and website link. Before, the ID was left out when the new plan and the old one were both at their first
  version, because only the version numbers were compared (found while recording the film's WhatsApp answers).

## [0.9.1] - 2026-12-16

### Fixed

- A plan opened by its ID (in the chat or on WhatsApp) no longer claims "after 0 fix rounds" when the saved copy does not
  know how many rounds it took: the card then just says "Approved by the Devil's Advocate." A plan approved without a
  fix says "on the first draft".

## [0.9.0] - 2026-12-16

The Trishund logo, and the product's own subdomains.

### Added

- **The Trishund logo** (Ganpati with three trunks) beside the name in the header, in the line above the headline
  ("Trishund · Three minds. One mission."), as the chat's face and as the site icon.
- **The three trunks are the three agents.** "How it works" shows the logo with each trunk lighting up in turn in its
  agent's colour: the left trunk plans (Mastermind), the middle one builds (Workhorse), the right one checks (Devil's
  Advocate). Under reduced motion all three stay lit.
- **Trishund everywhere**: the header links to demo.trishund.in (the demo film), whatsapp.trishund.in (the WhatsApp
  bot), chat.trishund.in (the chat) and about.trishund.in (the product page); on phones and tablets the four links sit
  in a row under the header. Everything they lead to also stays on the main site.
- **chat.trishund.in opens the chat on arrival** (and `/?chat` does the same on any of the site's addresses; the flag
  then drops from the address).

### Fixed

- Schedule lines in the assistant's cards (the chat and WhatsApp) keep their minutes: a block from 18:30 to 19:00
  reads "6:30 PM–7:00 PM", not "6 PM–7 PM".

### Changed

- The header's link to the method page reads "How it works" (the page is the same, `/about`), so it is not confused
  with the new product page.

## [0.8.0] - 2026-12-15

A new name and its own address: **Trishund AI - Event Manager**, at **https://trishund.in**.

### Changed

- **The product is now Trishund AI - Event Manager**, and the assistant is **Trishund**: the header, page titles, share
  texts, file names, the tour, the chat, the WhatsApp answers and the model's rules all use the new name. Trishund means
  "three trunks": three agents that work as one head. The closing band's Hindi line now reads "तीन सूंड, ~~तीन~~ एक
  सोच" (three trunks, one mind).
- **https://trishund.in is the main address**: canonical links, the sitemap, share links, plan links and the links in
  WhatsApp answers point there. `www.trishund.in` goes to it, and the old addresses still serve the same app.
- **The real WhatsApp logo** (WhatsApp's own glyph on its green) on every "send to WhatsApp" action: Continue on
  WhatsApp, Share on WhatsApp under the plan, Send on WhatsApp in the toolkit, the invite and the task reminders.
- In the WhatsApp group, a message may start with "Trishund", "Trishund AI" or the old name "Tigada": all three are
  taken off before the question is read.

### Fixed

- Two web tests could fail now and then when a lazily loaded page took more than a second to arrive under
  the full suite's load; every `findBy…` now waits up to 3 s by default.

### Kept

- Everything a visitor saved in the browser before the rename (theme, chat, last plan, task ticks) and every plan ID
  (`TT-…`) still opens.

## [0.7.0] - 2026-12-15

One plan, everywhere: plan it on the website, carry on in WhatsApp, finish on another phone.

### Added

- **Every plan is saved under a short plan ID** (like `TT-7K4M-92QX`, made only of letters and digits nobody mixes up).
  "Carry on anywhere", at the top of the plan and on the event-day dashboard, has **Continue on WhatsApp** (the message
  is filled in), **Copy ID**, **Copy link** and **Delete it from our server**.
- **Open a plan by its ID** in any spelling: "Have a plan ID?" on the home page and the dashboard, a link
  (`/?plan=…`, `/live?plan=…`), or in the chat ("open plan TT-7K4M-92QX").
- **The same on WhatsApp.** Send the ID and the group carries on with that plan, its locked lines included; "TT-7K4M-92QX
  50 more guests" opens and changes it in one message. A plan made or changed there comes back with its ID and website
  link, "undo" steps back, and the group's plan survives a server update.
- **One live plan on both sides.** A change on WhatsApp or another device shows up on an open page within seconds as an
  edit with exactly what changed, and Undo. A save made from an older version is refused (409), so nothing is
  overwritten unseen. Every saved version is judged again by the 13 rules on the server.
- The tool API answers with a `planId` for a plan it made, and opens one by its ID.

### Changed

- Plans are now kept on our server until 30 days after the event (before, only in the browser). Phone numbers, emails and
  ID numbers are removed before a plan is saved, and the page, the FAQ and the README say how long and how to delete.
- The plan passport's code is now called a **fingerprint** (`FP-…`): it proves what was checked, while the plan ID opens
  the plan.

### Fixed

- The website chat read the event from the form even after the plan had been changed, so "50 more guests" could count
  from the old number. It now reads the plan on the page.

## [0.6.2] - 2026-12-15

### Fixed

- **An edit no longer turns an approved plan into "some problems are still open".** With the AI answering, its advice
  stays on an approved plan as notes; a hand edit, a what-if or a Plan B counted those notes as problems. Now only the
  13 rules decide the verdict after an edit, as they already did on every review after the first.
- **The "what changed" note names every block that moved or got longer** ("Live Band Performance" now ends at 7:30 PM,
  was 7:00 PM). A block that only ended later read as "Nothing in the plan needed to change".

Both were found while filming the live site for the launch video.

## [0.6.1] - 2026-12-15

The testers' second round: guests write freely, the dashboard takes changes as well as problems and is always one press
away, and a menu lists every part of the plan.

### Added

- **The programme changes when you ask**, in the dashboard's box, in What if and in the chat: "extend games time to 8pm
  from 7:30pm", "games 8 baje tak", "30 more minutes for dinner", "dinner should end at 9", "start the games at 7 pm".
  Later blocks move only as far as they must, a bare hour ("to 8") takes the half of the day that fits the block, and
  what cannot work is refused in plain words (an outdoor day must end by 10 PM).
- **A plan menu**: a sidebar beside the plan on a computer, a "Go to" drop-down on a phone, with every part of the
  plan, the eight tools, the live dashboard and the guest QR, marking where you are.
- **Event day in the header**, and **Try it with a sample party** on the dashboard, so it works without a plan.
- **Your last plan on this device**: the planner and the dashboard offer it again after a reload or the next day, and
  "Forget it" removes it. A plan whose day has passed is not offered.
- **A guest's message becomes a change**: "See what it changes" beside a message such as "please extend the games to 8
  pm" tries it on the plan.
- A Plan B for **water or drinks running out**, and a question on the home page about the day itself.

### Changed

- **Guests send any message without picking a problem first** ("let's play musical chairs"). "Report a problem" is now
  "Tell the organisers"; the quick choices are optional.

### Fixed

- The dashboard's box read "extend games time to 8pm" as nothing.
- "Juice is running out" was suggested by the Plan B box but not understood.
- Phone numbers, emails and ID numbers typed in the chat are now removed before the model sees the message, as they
  already were in the form's notes and the guests' chat.
- "Try to break it" said the planner refuses less than ₹30 a guest; it is the assistant that does, and now it says so.

## [0.6.0] - 2026-12-15

The testers' findings: edit the plan by hand with locks and Undo, the event day (a dashboard for the organiser, a QR
page for guests), and a faster, findable site.

### Added

- **Edit the plan by hand, with locks and Undo.** In the budget split, "Change amounts" turns every amount into a
  field ("4,000", "₹4000", "4000rs", "50k" or "2 lakh"); the other unlocked lines share the difference in proportion,
  the total stays the budget, and the 13 rules check the plan again with no AI call. A padlock on every line locks what
  is booked or paid: no edit, what-if or Plan B moves a locked line (a drill that needs a locked line moves no money
  and says why). A note at the top of the plan, and above the toolkit, names the edit, lists exactly what changed
  ("Food and drinks: ₹60,000 → ₹82,286") and undoes it in one click.
- **What if on one budget line**: "venue costs 4000rs", "décor cost cuts to 600rs", "set catering to 2 lakh", "cut
  décor by 20%", "DJ 15k". Every what-if and Plan B now has **Apply to my plan**.
- **Plan B in your own words**: "Describe what went wrong" ("the speaker is 45 minutes late", "light chali gayi",
  "juice is running out", "50 extra people came") runs the matching drill.
- **Event day.** In the Event kit, **Guest QR for the venue**: print it and stick it around the venue. A guest who scans
  it gets a page with what is on now and next, the day's timings, a chat that answers only from the day's plan ("when
  is lunch?"), and **Report a problem** (dustbin full, washroom, water or food ran out, too loud, something broken). The
  QR carries only the event, the date and the timings, never the budget, notes or checklist.
- **Event-day dashboard** (`/live`) for the organiser: the event clock (now, next, and "pretend the time is…" to try it
  before the day), "Something happened?" in your words or with quick buttons (speaker late, rain, power cut, food or
  drinks running out…) that runs the Plan B and applies it with Undo, and the guests' reports within 15 seconds (kept
  on the server for up to 7 days; a server update clears them).

### Changed

- **Tigada changes the plan on the page**: a what-if asked in the chat ("venue costs 4000", "50 more guests") is
  applied to the plan on the page as an undoable edit, honouring the locks; before, it only showed a card.
- **Faster first load.** The home and About pages are prerendered, so a phone shows the real page before the scripts
  run (first paint 2.8 s → 1.8 s in a throttled lab run at 390×844); the chat panel, the toolkit and the tour load when
  they are needed (first-load JavaScript 191 → 159 kB gzipped); pages are sent Brotli-compressed; the About page no
  longer jumps while it loads.
- **Findable and shareable.** A description on every page, share cards (Open Graph, Twitter) with an image, structured
  data (WebApplication), `robots.txt` and `sitemap.xml`; guest links and the dashboard are kept out of search.

## [0.5.2] - 2026-12-14

### Fixed

- Demo tour: the waiting step said the plan comes "in under a minute with the AI"; a live run with the real models took
  about a minute (today's runs: 43 to 63 s). It now says "about a minute".

## [0.5.1] - 2026-12-14

### Fixed

- Demo tour on a phone: at "Watch the three agents work" the page showed the form instead of the team room, because
  pressing "Plan my event" scrolled to the planner after the spotlight had scrolled to the team room. The step's action
  now runs first and the spotlight scrolls last (found by walking the tour on the live site at 390×844).

## [0.5.0] - 2026-12-14

A demo tour for anyone who wants to see every feature, and the team's WhatsApp group as Tigada's own chat.

### Added

- **Demo tour**: "Demo tour" in the header on every page, "Take the 2-minute demo tour" under the hero, and `/?tour` as
  a link to share. 18 steps: the job and the three agents; the tour fills the college fest sample and presses "Plan my
  event"; the rules, "Try to break it", Tigada and the themes while the agents work; then the checked plan and each of
  the eight toolkit tabs. A step that needs the plan waits on the team room ("Waiting for the plan…") and carries on by
  itself when it arrives. The page dims around the part being shown (an SVG spotlight, no inline styles); the card
  docks on the free side of the screen; "End the tour" or Escape leaves and focus goes back to where the tour started.
  A plan already on the page is used, never replaced.

### Changed

- **WhatsApp**: the team group is Tigada's chat. Every message with words, and every voice note, from anyone but the
  number itself gets an answer from the same brain and prompt as the website; no "Tigada" or tag is needed (a leading
  name or @-mention is taken off). Photos, stickers, reactions and emoji-only messages are skipped, and every skip is
  logged with its reason, never the text. Follow-up lines in answers no longer start with "Tigada".
- Phones narrower than 480 px: the header's "Home" link steps aside (the name already links home) so the name, About,
  Demo tour and Theme fit on one row.

## [0.4.3] - 2026-12-14

### Fixed

- "Try to break it": the text box uses 16 px text, so iPhone Safari no longer zooms the page when it is tapped (found
  by the landing check at 390×844).

## [0.4.2] - 2026-12-14

### Fixed

- Tigada's one-line lead above a tool's card is written before the tool runs, and once it described a result the card
  did not show (a rain drill's lead said the Devil's Advocate suggested moving indoors; the steps said cover up and
  start at 5:30 PM). The router's rules now say the lead line only says what is being done, never the result or what
  an agent decided.
- Budget risk: the verdict rounds the likely total to ₹100 and now says "about" before it, so it no longer reads as a
  second exact figure beside the card's.

## [0.4.1] - 2026-12-14

### Fixed

- Every request from the page now ends within 100 s (past the server's longest answer and the proxy's limit). On the
  live site one chat reply stalled on its way to the browser and the chat showed its busy line for good; such a reply
  now ends with "The reply took too long to arrive. Please try again." The server keeps the answer, so asking again
  is instant.

## [0.4.0] - 2026-12-14

The final round: a team of three, eight new tools under every plan, and Tigada, one assistant for the website, voice,
WhatsApp and an API.

### Added

- **Tigada**, the assistant in the corner of every page: fills the planner's form from one sentence without running
  it, starts the trio on "yes", and answers with one of 12 tools, showing the tool's card and opening its tab under the
  plan. English, Hindi and Hinglish; typed or spoken (speech to text and replies read aloud); 👍/👎 on every answer;
  page-aware starter questions and "Try these", one question per tool. When the model is unavailable, a word reader
  picks the tool, labelled.
- **The toolkit** under every plan: What if (guests, budget, date, start, venue or one block's time), Plan B drills
  (rain, a late speaker, a power cut, a vendor no-show, a projector failure, a guest surge, food running short), Budget
  risk (a seeded 1,000-run simulation: the chance of staying within budget, P50 and P90), Reality check (2026-27
  holidays, festivals, exams and monsoon, plus permissions and letters), Event kit (invite, poster, sponsor email,
  volunteers, registration), Tasks (owners, due dates, approvals, a reminder to forward), Solo vs Trio (one plain AI
  call against the trio, both scored by the same 13 rules, with a replay of the trio's run) and the Plan passport (a
  plan ID, a QR code and a link that re-checks the plan in the reader's browser, at `/passport`).
- **Try to break it** on the home page: type an attack and watch the shield stop it before any model sees it, with a
  count of attacks stopped.
- **WhatsApp**: in the team's group, a message that starts with "Tigada" (or a reply to it, or a voice note) gets the
  same answers as the website; typing dots while it works, never delaying the answer; a daily answer cap.
- **Tool API** behind a key: `GET /api/v1/tools`, `POST /api/v1/tools/:name` and `POST /api/v1/chat`.
- **Six background palettes** (Marigold, Peacock, Mehendi, Rangoli, Midnight, Paper), each in light, dark or the
  device's choice, from a Theme button in the header; the choice is remembered.

### Changed

- Models: Gemini on Vertex AI (gemini-3.5-flash, then gemini-3.1-flash-lite) on Google Cloud trial credit first, the
  Gemini API free tier (gemini-3.5-flash-lite) as failover. The free tier's daily count guard does not cap the Vertex
  models.
- Browser checks wait up to 90 s for an AI step (three models in turn, 25 s each, before the offline answer).
- The theme toggle became the Theme picker.

### Fixed

- The word reader reads "for 300" and "40 kids" as the guest count, sends "Will we stay in budget?" to the budget
  check, and asks for a plan first (or for a "yes" when the form is filled) instead of describing the product.
- Voice: a silent recording answers "I could not hear that" instead of an error, and a voice key that times out no
  longer stops the next key from being tried.
- The chat launcher's accessible name starts with the words it shows ("Tigada · Online"), so voice control finds it
  (WCAG 2.5.3).
- The browser checks scan one answer in both colour schemes instead of planning it twice, which kept the suite's own
  runs under the AI routes' 30 requests a minute; on a phone they expect the chat to close after it fills the form.

## [0.3.2] - 2026-12-09

### Fixed

- Messages that name the event type say "an office party", not "a office party" (the late-start rule, the two budget
  rules and the offline helper's plan).

## [0.3.1] - 2026-12-09

Small fixes from checking 0.3.0 on the live site.

### Added

- The About page ends with "Plan my event", which opens the home page on the planner's first field.
- Each page names its address on the main domain as the canonical one, so the mirror domain is not indexed twice.

### Changed

- The not-found page's way home is a full-size button (it was a 21 px high text link on a phone).
- The About page says what the badges show now: the whole wait, "saved answer", and why the offline helper answered.
- The Devil's Advocate leaves the size of the budget to the rules. On a live run with ₹5,000 for 200 guests it raised
  the small budget as its own high risk next to the rule's "Needs your decision" item, and that copy sent the plan
  back for a fix only the user can make.
- The source-size ceiling in the pre-publish check rose from 11,500 to 13,000 lines. 0.3.0 went over it (12,565):
  the new home page added about 1,060 lines (644 of them the hero drawing's and the sections' styles), "See what
  changed" 99, the 13th rule and its list 81, and keeping the plan across pages 57.

## [0.3.0] - 2026-12-09

A new home page, then every feature checked on the live site with real Gemini answers and fixed where it fell short.

### Added

- A home page that shows the idea before the form: an illustrated example run (the Devil's Advocate strikes a DJ
  night past 10 PM, the Workhorse fixes it, the plan is stamped approved), the three agents step by step, the 13 rules
  code checks on every plan, eight common questions and a closing call with the saying the name comes from. Its
  motion plays only when reduced motion is off, and printing gives only the plan.
- A 13th rule: an outdoor start time that leaves less room before 10 PM than the event usually runs is flagged for
  you, with the latest start that fits.
- "See what changed" on each Workhorse fix lists the real differences: schedule blocks moved, added or dropped; budget
  lines raised, cut, given a new note, added or dropped; tasks added, dropped or due on another day.
- The offline helper's badge says why it answered: no AI key on the server, today's free allowance used up, the AI
  did not answer, or the AI's answer broke a rule.
- The form refuses a start time (typed, or the usual one for the event) that has already passed when the event is
  today.

### Changed

- A plan with decisions left for you reads "Approved, with decisions for you" in the headline, the transcript, the
  copied and downloaded text and the share message, instead of "passed every check".
- After a fix, the AI's risks keep their own severity and are shown as advice; as before, only the rules can send a
  fixed plan back.
- The model is told not to invent names or guest groups, to fund every paid item in the schedule, to add a meal when
  the day runs through lunch or dinner, to judge weather only from the month (the city is not known) and to raise
  allergies or special diets only when the notes mention food needs.
- The share message carries the site link, the schedule with start and end times, the budget split and where the plan
  stands; the calendar entry lists every block's start and end.
- The samples are dated far enough ahead that they never trip the short-notice warning.
- Short notice is rated high when less than a third of the usual planning time is left; "the event is today",
  "1 day is left" and "1 guest" read correctly.
- Dates read "Wed, 30 Dec 2026"; the checklist groups are "Next 7 days", "In 8 to 21 days", "Later" and "On the day";
  a due date in another year shows the year.
- On a phone, the three agent cards shrink into one row once a run starts, so the progress line stays on screen, and
  the busy button shows a turning ring.
- The form, the transcript and the plan stay when you visit the About page and come back.
- A Gemini badge's time covers the whole wait, including a failover to the second model; an answer the server already
  had says "saved answer".
- The notes field says that phone numbers, emails and ID numbers are hidden before the AI sees them.

### Fixed

- A wrong address shows the app's own not-found page with a real 404 status instead of 200.
- An approval's notes open as "See the notes", not "See the problems".

## [0.2.2] - 2026-12-09

A second clean-up, one area at a time, again with no change to what you see or to what the model receives: the page
markup of 10 views, the computed styles of 50 view, size and theme combinations, and all 18 requests the three samples
send to the model were compared with 0.2.1.

### Changed

- Core: whole days between two dates and the clock maths (minutes of the day, 12-hour times, wrapping past midnight)
  live with the past-date rule in `src/core/dates.ts`; "which budget lines have no task yet" is written once
  (`uncoveredCategories`); the soft risks are named rules; every guard on a model's answer sits in `guards.ts`; one
  budget-amounts type; the event-type labels come from core, and the planner's tests are named after their modules.
- Server: `validate` reads the JSON body only; the package manifest is read in its own module; `middleware/` holds
  Express handlers and `http/` holds address helpers; one model attempt function at module level; the trio routes are
  mounted from the same `TRIO_ROUTES` table the browser calls.
- Planner screens: the checked plan, its actions and the team room's turn details share their repeated blocks; one
  helper says which agent fixes an issue; the verdict, issue-group and submit words live in `labels.ts`.
- Page shell and styles: one fieldset and legend reset; the header's styles in `header.css`; small type sizes, a
  hairline space and the toran heights are tokens; shared plan pieces in `plan.css`; the AI set-up words in
  `lib/ai-setup.ts`; the About page and focus handling in smaller parts.
- ESLint's layer rules are named together, and exports nothing else uses stay inside their module.

## [0.2.1] - 2026-12-09

A clean-up of the code with no change to what you see or to what the model receives: the page
markup of 10 views, the computed styles of 50 view, size and theme combinations, and all 18
requests the three samples send to the model were compared before and after, and are identical.

### Changed

- The Devil's Advocate's review records its outcome ("approved", "sent back", "stopped") as data;
  the team room's stamps read that field instead of matching words in the summary.
- The numbers in the prompts (the plan areas, 60-character labels, at most four risks, the quiet
  hours) come from the same constants the rules check; every prompt and JSON Schema sent to the
  model is unchanged, byte for byte.
- One past-date rule and message in `src/core/dates.ts`, shared by the server and the form.
- The planner's run loop returns early instead of throwing to stop, and new tests pin down every
  report, failure and stop.
- The server parses JSON with Express's own parser and the same 32 kB limit; the agents' jobs
  live in their own file beside the routes.
- The long style sheets are split by section (schedule, budget, checks, hero drawing, team status,
  empty state, issues) in the same cascade order, and raw colours became named tokens.
- `npm run check` runs the whole local gate: the Node version, a free port, verify, then the
  browser journeys and accessibility scans.

### Removed

- Code the planner never used: generic helpers and barrel files, an attachments path from the
  gateway to the job runner, unused schemas and limits, and a project-rename script.

### Fixed

- The smoke test calls a route that exists (`/api/trio/mastermind`) with a valid event and
  requires steps in the answer.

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
