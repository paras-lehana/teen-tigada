# Feedback loop: making Trishund understand what people really type

This folder holds the work on how well the assistant understands real messages: new test sentences, what it misread
and why, and ideas for the prompts and the product. The live site is trishund.in; the same assistant answers in the
chat, by voice and in the WhatsApp group, so one fix there fixes every door.

## The loop

1. **Observe a real answer.** Start from something a person really typed (a tester's message, a WhatsApp question, a
   voice note) and the answer it got.
2. **Write the expected answer first.** Before anything is changed, write down what a person would expect: the guests
   and budget after the change, or which Plan B should run, with its minutes or vendor. Writing it first stops the
   expectation from drifting toward whatever the code does.
3. **Run the real model on many sentences.** Not just the one that failed: its neighbours too (the same idea in
   Hinglish, with a typo, with "to" or "by", with the old figure named). The runner sends each sentence to a second
   copy of the app with the same model and the same plan (40 guests, ₹25,000, an indoor birthday party) and saves
   nothing.
4. **Compare.** Each answer is marked as expected or not. The wrong ones are grouped by cause, not by sentence.
5. **Fix the prompt or the code.** Most causes so far were in code (how a sentence is split and read), a few in the
   prompt (what the model is told to copy or not to say).
6. **Run again.** The whole set, not only the failures, so a fix in one place does not break another.
7. **Held-back set.** A second set of sentences is written after the first fix and is never shown to whoever is
   fixing. It runs only at the end, as the honest score.

## Results so far

### Round 1: changes to the budget and guests, and Plan B words (16 Dec, 0.9.2 → 0.9.3)

| Set                                     | Sentences | 0.9.2 | 0.9.3 |
| --------------------------------------- | --------- | ----- | ----- |
| Testers' sentences and their neighbours | 26        | 15    | 26    |
| Held-back set                           | 30        | 19    | 30    |
| Total                                   | 56        | 34    | 56    |

The held-back set found four more gaps after the first fix ("18k tak", "remove 5k", "25k se ghata ke 18k", "in 18k
with 60 people"); each was fixed and both sets were run again. Details of what was misread are in `observations.md`.

### Round 2: Plan B for the situation typed, real weather and season sense (16 Dec, baseline on 0.9.3)

| Set                    | Sentences | 0.9.3 (before) | 0.10.0  |
| ---------------------- | --------- | -------------- | ------- |
| Testers' own sentences | 6         | 2              | pending |
| Held-back set          | 18        | 1              | pending |

What round 2 checks: the guest of honour being late (birthday person, bride, groom, couple, chief guest), a Plan B for
a situation that has no preset, a weather question with °C in the answer (English and Hinglish), cold food on a winter
night, electronics in the open, midday heat and monsoon cover, and replies that never claim a change that did not
happen.

## Adding a case to `cases.json`

Each case is one sentence on the base event (40 guests, ₹25,000, an indoor birthday party) and the answer a person
expects.

```json
{
  "id": "FL-31",
  "status": "proposed",
  "said": "budget 22k kar do",
  "expect": { "guests": 40, "budget": 22000 },
  "why": "Hinglish, the new figure named with kar do"
}
```

- `id`: `FL-` and the next number. Never reuse an ID.
- `status`: `proposed` for a new case. The lead changes it to `accepted` after checking it, or to `known-gap` when the
  assistant is known to miss it for now.
- `said`: the exact words, typos included, at most 300 characters. No phone numbers, emails or real names.
- `expect`, one of two shapes:
  - a change: `{ "guests": N, "budget": N }`, the figures after the change (whole rupees, no commas);
  - a Plan B: `{ "drill": "<name>" }`, optionally with `delayMinutes` (5 to 240), `vendor` (`food`, `decor`,
    `entertainment` or `logistics`, only for `vendor_no_show`) or `extraGuests` (only for `guest_surge`).
- Drill names: `speaker_late`, `guests_late`, `heavy_rain`, `power_cut`, `vendor_no_show`, `projector_down`,
  `guest_surge`, `food_short`, `drinks_short`, `guest_of_honour_late`.
- `why`: one line on what the sentence tests.

Check the file before committing:

```text
python contrib/feedback-loop/tools/check_cases.py
```

It prints the counts by status and kind, and exits with an error if any case breaks the rules above.
