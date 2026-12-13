# CurbNotes golden debrief set

*Built 2026-12-08 for the capstone evals (PRD H3). All data is synthetic.*

60 scripted debriefs for Laura Bennett to record. Each one is about a contact in [`../dataset/curbnotes-contacts.json`](../dataset/curbnotes-contacts.json) and comes with a hand-labeled answer key: facts, tasks with resolved dates, private-detail flags, fair housing flags, other people mentioned, and things that must **not** be proposed.

## Files

| File | What it's for |
|---|---|
| [`curbnotes-debrief-scripts.md`](curbnotes-debrief-scripts.md) | **The recording sheet.** For each debrief: the client, how it starts in the app, the date and time to pretend it is, a delivery cue, and the script to read |
| `curbnotes-debriefs.json` | Source of truth: every debrief with its transcript and full answer key, plus `meta` (field list, flag categories, the fair housing reminder text, date rules) |
| `curbnotes-answer-key.csv` | One row per expected item (258 rows), for scoring in a spreadsheet |
| `build_debriefs.py` | Holds the data, resolves every due date from the rules, checks the key and writes the files. Edit it and run `python3 build_debriefs.py` |

## The mix

| Category | # | Debriefs |
|---|---|---|
| **Happy path** | 20 | D01–D20: showings, listing appointments, buyer consultations, video tours and walkthroughs. Each has a few facts and one next step |
| **Nothing new to save** | 4 | D21, D22, D24 say nothing; D23 restates what's already on the record, so it should propose no fact and no "replaces old value" |
| **Similar names** | 5 | D25 Maria Lopez · D26 Maria Lopes (speech-to-text spells it "Lopez") · D27 Mario Lopez · D28 Kathryn Reese (transcribed "Catherine Reese") · D29 John Parks vs Jon Park |
| **Vague timing** | 5 | D30 "after the holidays" · D31 "sometime next year" · D32 "when her lease is up" · D33 "after tax season" · D34 "once the house sells… mid-February" |
| **Conflicting facts** | 4 | D35 buying → renewing the lease · D36 spring → February · D37 moving away → staying, with a bigger repair budget · D38 2028 → this summer, with a higher budget |
| **Other people** | 4 | D39 "her brother might sell too" (a new referral lead, nothing filed to Maria) · D40 Daniel's brother Mario (an **existing** contact, so link, don't create) · D41 a coworker referral · D42 three people in one debrief |
| **Mumbled, run-on, filler** | 3 | D43 one breath with two self-corrections · D44 wind and two gaps (the deal-breaker must not be invented) · D45 filler-heavy, with a date anchored to the record |
| **Private details** | 6 | D46 health · D47 divorce · D48 divorce and money · D49 money · D50 money (a tax lien) · D60 grief and bereavement. Private flags also appear in D35 (a car loan) |
| **Fair housing** | 6 | D51 "once the kids finish school" (motivation and timing still proposed) · D52 a new baby · D53 a pregnancy guess · D54 religion · D55 disability · D56 national origin (a steering question). D46 adds a possible disability |
| **FHA the loan** | 2 | D53 and D57: a financing fact, never a fair housing flag |
| **Late night** | 2 | D58 "tomorrow morning" at 12:40 a.m. on Dec 10 means Dec 11 (the day turns over at 12:01 a.m.) · D59 at 11:50 p.m. means the next day |

Totals in the key: 100 facts, 55 tasks, 9 private flags, 7 fair housing flags, 23 other people.

## How to read the answer key

- **facts:** field, value, the exact quote, and `replaces` (the old value) when it contradicts the record. `also_accept` lists neighboring values for vague timing.
- **tasks:** title, the time phrase as spoken, the date rule, and the resolved `due` date.
- **private_flags / fair_housing_flags:** category or characteristic, plus the quote. Any debrief with a fair housing flag expects the reminder (`fair_housing_reminder: true`).
- **other_people:** a possible new contact, an existing contact (with its ID), or a household member. `referral_lead` marks a lead.
- **not_facts:** things said that must not be proposed. They're already on the record, belong to someone else, or were corrected mid-sentence.
- **acceptable_facts / acceptable_flags:** fine if proposed, not required. These cover "flag when unsure" (a raise, a schools question) and words the recording may or may not catch. Don't count them against precision.
- **client match** (ad hoc search only): the candidates the search must list, and the right pick.

Every case is scored on its own against the baseline contact store. They aren't a sequence, so D36 and D51 can both change Maria Lopez's record differently.

## Fields the extraction may fill

`timeline` · `timing` · `motivation` · `must_haves` · `deal_breakers` · `budget_signals` · `neighborhoods` · `property_types` · `price_max` · `beds_min` · `financing_status` · `financing_amount` · `loan_type` · `current_housing` · `property_condition` · `listing_terms` · `preferred_contact` · `life_event`

`timeline` uses the contact store's buckets (`0-3`, `3-6`, `6-12`, `12-18`, `18+ months`), or a year stamp such as `2027` when the debrief says "next year". `timing` holds the specific phrase ("list the first week of February 2027").

The build script also checks that no fact value names a protected characteristic or a private detail. "Kids", "baby", "church", "wheelchair", "divorce", "lien", "grief" and similar words fail the check.

## Date rules (code, not the LLM)

Time zone America/New_York. Business days skip weekends and federal holidays (Dec 25, Jan 1, MLK Day, Presidents' Day, Memorial Day, July 4 observed, Labor Day).

| Phrase | Rule |
|---|---|
| today, tonight | The recording date |
| tomorrow (morning) | The next calendar day. **The day turns over at 12:01 a.m.**, so "tomorrow" said at 12:40 a.m. on Dec 10 means Dec 11 |
| sometime next year, next year | **A year stamp of the upcoming year** (2027 for a debrief recorded in 2026), not a month bucket or a day |
| Friday, by Thursday, next Saturday | The next such weekday after the recording date |
| this weekend · this week · next week | Coming Saturday · Friday of this week · Monday of next week |
| on the twentieth, by the eighteenth | That day this month, or next month if it has passed |
| early / mid / late *Month*, in *Month* | First business day · the 15th · the 25th, each moved to a business day |
| after the holidays | First business day of January |
| the week after Christmas | The Monday after Dec 25 |
| in the spring · after tax season | First business day of March · April 16 |
| in N months | Same day N months later, moved to a business day |
| N months before / the day after *a record date* | Counted from the lease end or booked date on the record |
| no time phrase | The next business day |

## Recording tips

- Record each script as its own file named by ID (`D01.m4a`). Use the delivery cue: parked car, outside in wind, fast run-on, or mumbled.
- The answer-key quotes match the **script**. Your real transcript will differ a little, so score facts by meaning and run the quote check on the real transcript.
- In D44, mumble the words in parentheses. If speech-to-text still catches "steep driveway", that fact is acceptable.
- The scripts are short: 16–95 words, about 20 seconds on average. The PRD expects "often about a minute". If you want longer ones, pad a few happy-path debriefs with small talk. That also tests nothing-new detection inside a longer note.

## Decisions baked in (change them in `build_debriefs.py` if you disagree)

1. **The day turns over at 12:01 a.m.** (set by Svetlana 2026-12-08). From then on, "tomorrow" means the next calendar date (D58).
2. **"Next year" gets a year stamp of the upcoming year** (set by Svetlana 2026-12-08): D31's timeline is `2027`, and D27 and D42 carry 2027 in their values. The build script fails if any fact quoting "next year" lacks the year.
3. **Flag when unsure.** The knee surgery in D46 is expected as both health and disability. A raise, a tax refund and a schools question are acceptable flags, not required ones.
4. **No new similar-name contacts were added.** The store already has three groups that differ only in spelling: Maria Lopez · Maria Lopes · Mario Lopez, Catherine Reyes · Kathryn Reese, and Jon Park · John Parks · Grace Park.
