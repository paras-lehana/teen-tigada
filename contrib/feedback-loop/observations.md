# Observations: what the assistant misread, and why

Notes from the real-model runs on 16 Dec (base event: 40 guests, ₹25,000, an indoor birthday party unless noted).
Each observation names the pattern, real sentences that showed it, the cause, and the fix idea or the fix that shipped.

## 1. One direction for the whole message instead of one per clause

- **Seen:** "cut the budget to 18k and 30 more guests are coming" → budget ₹43,000, guests 40. The same for "overall
  budget is now 18k and 50 more guests are comming" and "what if the budget becomes 18k and 30 more people join?".
- **Cause:** the reader looked at the whole sentence for a direction word. The "more" that belongs to the guests turned
  "to 18k" into a step of +18k.
- **Fix (0.9.3):** split the message into clauses ("and", "aur", commas, "with") and give each clause its own
  direction. "to 18k", "is now 18k", "18k kar do" and "18k tak" name the new figure; "by 5k", "5k more", "5k kam" and
  "remove 5k" are steps.

## 2. One change per message

- **Seen:** "budget is 18k, guests are 70" → only the budget changed. "50 more guests and budget up by 10k" → only
  the budget changed. "total guests now 55 and budget 30000" → only the budget changed.
- **Cause:** the reader stopped at the first change it found.
- **Fix (0.9.3):** read every clause and apply all the changes together with one Undo.
- **Still worth doing:** on WhatsApp, where there is no page to look at, repeat what was read before applying several
  changes (see `prompt-ideas.md`).

## 3. A count that leaves read as the new total

- **Seen:** "10 guests won't come" → 10 guests (expected 30). "15 people cancelled" → 15 guests (expected 25).
- **Cause:** a number next to "guests" was taken as the new head count unless a "more" or "less" word was found.
- **Fix (0.9.3):** words like "won't come", "cancelled", "kam aayenge" make the number a step down.

## 4. The old figure named in the sentence

- **Seen:** "guests 40 se 60 ho gaye" → 40 guests (the old figure was taken as the new one). "budget 25k se ghata ke
  18k" needed the same rule.
- **Cause:** the first number in the clause won.
- **Fix (0.9.3):** when the old figure is named ("from 25k", "40 se", "25k se ghata ke"), the other figure is the new one.

## 5. The router rewording the numbers

- **Seen:** the replies restate the figures in other words ("I am adjusting your budget by reducing it by 5,000" for
  "budget 5k kam karo"), and in 0.9.2 the code read the model's restated change before the person's own words.
- **Why it matters:** one changed word ("to" becoming "by") flips the result, and the reply and the plan can then
  disagree. "add 10 guests, remove 5k from budget" → the reply said the budget was being reduced, while the plan kept
  ₹25,000.
- **Fix (0.9.3):** the person's own words are read first; the model is told to copy the change word for word, never to
  compute or convert a figure.

## 6. The nearest preset instead of the situation typed

- **Seen (0.9.3 baseline):**
  - "Birthday person is stuck in traffic-arriving 45 mins late, and 25 guests are already hungry at the venue." →
    "Plan B: guests are 45 minutes late", with dinner pushed 45 minutes later.
  - On a family function, a bride, a groom or a couple running late → "the priest is late" or "guests are late".
  - A chief guest running late at a college fest → "the host is 60 minutes late".
  - A dropped cake, a guest who fainted, a double-booked hall, or hungry children with dinner an hour away → "Which
    problem should we rehearse?" with the preset list.
- **Cause:** Plan B matches keywords across the whole sentence to one of nine presets. "guests" came from the second
  clause while "late" belonged to the birthday person in the first, and the late person's name was taken from the
  schedule block's owner, not from the words typed. Nothing read "hungry" or "already at the venue".
- **Fix (0.10.0):** a new preset for the guest of honour (birthday person, bride, groom, couple, chief guest), named as
  typed; for anything else, a Plan B written by the AI for those exact words with every time and rupee checked by code,
  or an honest "closest standard Plan B" line.
- **Score:** round 2 baseline on 0.9.3 was 2 of 6 for the testers' sentences and 1 of 18 for the held-back set.

## 7. Season blindness

- **Seen:**
  - A January dinner menu: "a refreshing Kulfi or Vanilla ice cream", no winter note.
  - A drinks Plan B on 31 Dec: "In hot weather children and elders can feel unwell first."
  - "serve only chilled shakes and ice-cream 9:00 PM" for an outdoor night on 1 Jan: nothing about the cold.
  - "LED wall … in the open lawn with no canopy": no advice to cover the electronics.
- **Cause:** no tool knew the weather or the season. The Plan B texts are fixed, and the menu answer came from the
  model with no date or place in front of it.
- **Fix (0.10.0):** real weather for the date and city (live forecast within 15 days, otherwise the same week in past
  years, offline regional averages as a fallback), and a season check: cold food on a winter night suggests a hot
  counter, electronics in the open at night need a canopy, plus heat and monsoon cautions.

## 8. Promising a result no tool produced

- **Seen:** "what will the weather be on the day?" → "I will check the weather forecast…" and then a Reality check card
  with no weather in it. The same question in Hinglish got the same kind of answer.
- **Cause:** the router's opening line is written before the tool runs, and no tool had weather.
- **Fix (0.10.0):** the Reality check now carries °C, the chance of rain and advice; the chat, voice and WhatsApp show it.

## 9. Over-claiming replies

- **Seen:**
  - "budget is 18k, guests are 70" (0.9.2) → reply "I have updated your birthday party plan to accommodate 70 guests"
    while the guests stayed at 40.
  - "Sound & truss vendor quoted Rs 42,000 + Rs 6,000 generator diesel + 18% GST = 56,640" → "I am updating your budget
    to include the sound, truss, and generator costs", while the only change was a date from 1 Jan to 1 Jan, marked
    "Done: I changed your plan."
  - A request to put the DJ console in the garden on an indoor plan → "I am updating your plan to move the DJ console
    to the garden area", and the whole plan was switched to outdoors.
- **Cause:** the model writes its reply from what was asked, not from what the code applied. A change that does
  nothing (the same date) still counted as a change.
- **Fix (0.10.0):** the line about what changed is written by code from what was really applied; a change that does
  nothing is dropped and the reply says nothing was changed.

## Patterns to keep testing

- Hinglish verbs that carry the direction: "kar do", "ghata ke", "badha do", "kam", "tak", "se".
- Typos in the key nouns: "bugdet", "gusets", "cancled", "comming".
- Numbers written with commas, "₹", "rs", "k", "hazaar", "lakh", and as percentages.
- A problem and a change in one message ("guests are hungry, move dinner to 7").
- The person who is late: guests, a performer, a supplier, or the guest of honour.
- The date and place: winter nights, summer afternoons, monsoon weeks, New Year's Eve.
