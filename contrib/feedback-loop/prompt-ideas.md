# Prompt ideas and feature ideas

Proposals that follow from `observations.md`. Each one says what to change, an example, and how to check it with the
loop. These are proposals and the lead decides what goes in. P1, P3 and P4 overlap with the 0.10.0 work on honest
replies and weather, so check them against that build first.

## Prompt and guide changes

### P1. The opening line never states a result

- **Change:** the router's guide says: "Your first line says what you will do, in under 12 words. Never write 'I have
  updated', 'I am updating your plan' or 'Done'. The page or the code says what changed."
- **Example:** "Sound & truss vendor quoted Rs 42,000 + …" → "Let me see what this changes in your budget." instead of
  "I am updating your budget to include the sound, truss, and generator costs".
- **Check:** in every run, flag any reply that contains "updated", "updating", "added" or "changed" when no change was
  applied (observation 9).

### P2. A problem before a change

- **Change:** add to the guide: "If the message describes something going wrong on the day (late, stuck, cancelled,
  ran out, hungry, raining), pick Plan B, even when the message also asks for a change. Offer the change as a next
  step."
- **Example:** "guests are hungry, move dinner to 7" → Plan B for hungry guests, with "Move dinner to 7 PM?" as a
  "Try next" choice.
- **Check:** add three mixed problem-and-change sentences to `cases.json` and run them.

### P3. Weather and season words in Hindi and Hinglish

- **Change:** add examples to the router guide that send these to the Reality check with weather: "mausam", "barish
  hogi?", "thand", "garmi", "dhoop", "kohra" (fog), "us din thand hogi kya?".
- **Example:** "us din barish hogi kya?" → the Reality check with °C and the chance of rain, answered in Hinglish.
- **Check:** five Hinglish weather questions, each must show °C.

### P4. Repeat the people and the money in the reply

- **Change:** when a change touches guests or budget, the reply's last line is written by code: "Now: 70 guests,
  ₹18,000." The model does not write the figures.
- **Example:** "cut the budget to 18k and 30 more guests are coming" → "Now: 70 guests, ₹18,000. Undo is above the
  toolkit."
- **Check:** the figures in that line always match the plan on the page (the runner compares them).

### P5. Season line for menus

- **Change:** when a menu answer mentions ice cream, kulfi, shakes or cold drinks and the event is in December to
  February in the evening, add one line from the season check: "Winter evening: add a hot counter (chai, coffee or
  soup)."
- **Example:** the January dinner menu keeps its kulfi, plus the hot counter line.
- **Check:** the same menu question on a winter date and on a May date; only the winter one gets the line.

## Feature ideas

### F1. "I read:" before several changes on WhatsApp

On WhatsApp there is no page with Undo in view. When one message holds two or more changes, Trishund first answers:
"I read: budget ₹18,000, guests 70. Reply YES to apply, or tell me what is wrong." A single change is applied at once,
as now, with "undo" available. This turns a misread into a one-word correction instead of a wrong plan.

### F2. "Why this Plan B"

Every Plan B card ends with one line that shows which words chose it: "Read as: the birthday person is 45 minutes late
(from 'Birthday person … 45 mins late')." When the words did not match a preset, it says so: "No standard Plan B fits;
this one was written for your words, and every time and amount was checked." A person can see a misread at once, and
every screenshot from a tester shows the cause.

### F3. "What did you mean?" after a thumbs-down

When someone presses 👎 Not helpful under a reply, ask one short question: "What did you mean?" with a box. The
sentence, the answer and the correction are saved (with phone numbers, emails and names removed) as a proposed case for
`cases.json`. Real misreads then reach the loop without anyone copying them by hand.
