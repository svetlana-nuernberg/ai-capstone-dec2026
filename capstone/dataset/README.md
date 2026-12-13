# CurbNotes synthetic contact store

*Built 2026-12-08 for the capstone demo and the golden eval set. All data is synthetic.*

27 invented contacts for **Laura Bennett** (the persona), a solo agent in Charlotte's south suburbs. CurbNotes reads this store when it matches a debrief to a client, shows the current record, and saves approved facts and tasks to it.

## Files

| File | What it holds |
|---|---|
| `curbnotes-contacts.json` | The source of truth: one nested record per contact, plus `meta` with the allowed values |
| `curbnotes-contacts.csv` | One flat row per contact. Lists are joined with `; ` |
| `curbnotes-tasks.csv` | 35 tasks (23 open, 8 overdue, 4 done as of 2026-12-08) |
| `curbnotes-notes.csv` | 35 dated notes in Laura's voice (the "last 3 notes" the model sees) |
| `curbnotes-relationships.csv` | 50 links, each stored in both directions |
| `curbnotes-life-events.csv` | 16 life events with a sensitivity label |
| `build_dataset.py` | Generates every file above and validates it. Edit the data here, then run `python3 build_dataset.py` |

## Fields

| Field | Notes |
|---|---|
| `id` | `C001`–`C027` |
| `first_name`, `last_name` | |
| `phones.primary`, `phones.home` | Every contact has both. A household shares one home number |
| `email` | |
| `home_address` | street, city, state, zip, neighborhood. A household shares one address |
| `birthday`, `home_anniversary` | ISO dates. The anniversary is the closing date on the current home, or `null` for renters |
| `tags` | 3–6 per contact |
| `lead_source` | Open house, Zillow, Website, Sign call, Farming mailer, FSBO prospecting, Relocation company, Attorney referral, Past client, Sphere and family referrals, Business network |
| `contact_type` | buyer · seller · buyer + seller · past client · sphere · referral partner · investor |
| `stage` | new lead · active · nurture · past client · partner |
| `timeline` | `0-3 months` · `3-6 months` · `6-12 months` · `12-18 months` · `18+ months` · **a year stamp** (`YYYY`) · `null` for partners. The year stamp is for "next year" phrases: "sometime next year" said in 2026 is stored as `2027`, not as a month bucket (set 2026-12-08). No baseline record uses one yet; debriefs can write one |
| `financing` | `status` (pre-approved · pre-qualified · cash buyer · not started · not applicable), `amount`, `expires`, `lender_contact_id`, `note` |
| `description` | A 1–2 sentence summary |
| `preferences` | neighborhoods, property_types, price_min/max, beds_min, baths_min, **must_haves**, **deal_breakers**, **motivation**, **budget_signals**: the fields CurbNotes maps |
| `life_events` | date, event, category, `sensitivity` (none · private · protected) |
| `property` | Current home: type, year built, beds, baths, sqft, lot, purchase price, estimated value, mortgage balance, interest rate, estimated equity, roof age, HVAC age, renovations (year + work), condition notes. `null` for renters and for the second person in a household (see their partner's record) |
| `current_housing` | owns / renting, with the lease end where known |
| `relationships` | contact_id, name, relationship (spouse, brother, daughter, ex-spouse, fiancé, lender, referred by…), group (family · referral · business · transaction) |
| `notes` | date, author, text |
| `tasks` | id, title, type, due, status (open · overdue · done) |
| `last_contacted` | ISO date or `null` |

## Who's in it

| Cluster | Contacts | Why it's useful |
|---|---|---|
| Lopez household | Maria Lopez (C001), Daniel Lopez (C002), Mario Lopez (C004) | Spring 2027 seller with a 21-year-old roof. Mario is Daniel's brother |
| Name collision | Maria Lopez · **Maria Lopes** (C003) · **Mario Lopez** | The PRD's ambiguous-name test, exactly |
| Sound-alikes | Catherine Reyes (C005) · Kathryn Reese (C006); Jon Park (C009) · John Parks (C011) | Spoken name search |
| Reyes family | Catherine, Robert (C007), son Ethan (C008) | Downsizing sellers plus a pre-approved first-time buyer |
| Park relocation | Jon, Grace (C010) | Out-of-state, pre-approved, 0–3 months |
| Raman sisters | Priya (C012), Anjali (C013) | A buyer, plus a sister with no direct contact yet |
| Separation | Marcus (C014), Tanya Whitfield (C015) | Private life event; both owners must sign |
| Widowed father | Harold Jennings (C016), daughter Lisa Monroe (C017) | Private life event; a family decision-maker |
| Referral partner | Derek Sullivan (C018), a contractor | Referred Marcus and Brianna, and quoted repairs for Sam |
| Engaged couple | Brianna Cole (C019), Tyler Grant (C020) | "When her lease is up" (Aug 2027); an FHA loan question |
| FSBO | Sam Okafor (C021) | A 22-year-old roof, a crawlspace and a repair budget |
| Move-up past clients | Elena (C022), Chris Vasquez (C023) | A protected life event; anniversary 12/18 |
| Cold lead | Nathan Brooks (C024) | A sparse record, for "nothing new to save" |
| Lender | Olivia Hart (C025) | Linked to 7 contacts as their lender |
| Estate sale | Denise (C026), Kevin Carter (C027) | Private life event; an out-of-state co-heir |

## Hooks for the eval set

- **Conflicting facts:** Brianna and Tyler plan to buy (6–12 months), so a debrief saying "they'll renew the lease" should show *replaces old value*. Maria Lopez says spring; a debrief saying "she wants to list in February" conflicts too.
- **Other people mentioned:** Mario's note says "his brother may sell", and the brother is Daniel, who's already a contact. To test a *possible new contact*, mention someone who isn't in the store (Lisa's husband, Sam's family out of state).
- **FHA loan:** Brianna's budget signal is about financing, not a fair housing flag.
- **Sensitive details already in the record:** 5 `private` life events (separation ×2, a spouse's death, a parent's death ×2) and 2 `protected` ones (empty nest and a new baby, both familial status). Tags, notes, preferences and descriptions hold no protected characteristics. The build script checks this.
- **Overdue tasks:** 8 are overdue, so a debrief that closes one ("I sent Maria the roof guys") can be tested.
- **Dates near Demo Day (12/15):** Derek's birthday is 12/11 and Maria's is 12/14; Elena's home anniversary is 12/18, Grace's birthday is 12/21 and Harold's is 12/22.

## How it's kept synthetic

- People, streets, emails, lenders, companies and notes are invented. Any match to a real person or address is a coincidence.
- Phone numbers use the 555-0100 to 555-0199 range, which is reserved for fiction.
- Emails use the reserved `example.com`, `.net` and `.org` domains.
- Towns, neighborhoods, ZIP codes and landmarks are public Charlotte-area geography. Values are plausible estimates, not data.
- Nothing comes from my employer or any real CRM.

## Open item

The PRD's field list gives timeframe as `0–3 / 3–6 / 6–12 / 12+ months`. This store splits `12+` into `12-18 months` and `18+ months`, and adds a year stamp (`2027`) for "next year" phrases. Update the PRD's allowed values to match, or merge the two buckets here.
