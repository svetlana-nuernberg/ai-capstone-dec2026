---
title: CurbNotes – AI Product Requirements Doc
date: 2026-12-08
type: capstone / PRD
status: Demo Day version, updated 2026-12-12
template: Builder Team AI PRD template (ai-prd-template-builder-team.md)
---

**AI Product Requirements Doc**

# CurbNotes (PRD)

*Author:* Svetlana Nuernberg
*Contributors:* none
*Status:* Demo Day version, updated December 12, 2026. Capstone for the AI PM bootcamp. All data is synthetic or public.
*Changed on December 12, 2026:* Curb Recall moved into the MVP, its expansion (a summary and talking points) joined the roadmap, and the roll-out plan was set to 10 agents, 3 calendars and 2 CRMs. Private and fair housing details now stay in the saved note: highlighted until the agent approves, and tagged with the risk from then on. The agent can file one with its tag, or remove a tag CurbNotes got wrong. An approved curbnote stays editable.
<!-- Aligned with the prototype on December 13, 2026: an off-calendar curbnote starts from the Clients tab (no New curbnote button), the happy path example is Maria Lopez's listing appointment, the demo nudge is a simulated lock-screen notification, and the JSON or CSV export claim is removed. The prototype also has a day picker, a Curb Recap archive, a notification list, Add to calendar for a note with no appointment, and Open in CRM; this PRD does not describe them. -->

**How to read the labels.** Following the template:
- Pain points and assumptions are labeled **EVIDENCED** (backed by research we can cite), **PATTERN** (seen repeatedly in public sources, not confirmed with real users) or **ASSUMPTION** (our reasoning, untested).
- AI capabilities are labeled **promised** (described, not built), **prototype** (built for the demo on synthetic data) or **delivered** (live with real users). As of December 12, 2026, nothing is delivered: no real users have used it.

## Relevant Documents

| Document | What's in it |
|---|---|
| [PRFAQ](2026-12-10-curbnotes-prfaq.md) | The press release and FAQ, with the working price ($25 a month, untested) |
| [Evals](evals/README.md) | The evals selected for CurbNotes, one group per pipeline step, with targets and hard gates, and the harness that scores them. No run has been scored yet |
| [Full deck](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/decks/full/) | The capstone deck, 19 slides |
| [Demo Day deck](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/decks/demo-day/) | The 4 slides for the live Demo Day pitch |

## 1. About

**TL;DR.** Real estate agents run from showing to appointment with minutes in between. Every meeting surfaces something worth keeping: a move-in date, a must-have, a promise to call back. Writing it down is the step they skip, so details are lost before they reach the CRM, follow-ups slip and the next conversation starts cold.

CurbNotes is a mobile debrief assistant that sits between the agent's calendar and CRM. When an appointment ends, it nudges the agent and opens straight to that client. The agent talks it through at the curb; about a minute is the goal, not a limit. CurbNotes saves the note to the client's record right away. It turns what was said into CRM field updates and scheduled follow-up tasks on one review card, and the agent approves them. At the end of the day, the **Curb Recap** shows what was saved and anything still waiting. Before the next meeting, **Curb Recall** on the client card shows what the client said last time.

**What we're trying to achieve:** no client detail lost between the curb and the CRM. Success means agents keep using it (at least 70% of enrolled agents active each week by week 4) and debrief after at least 70% of their client appointments.

**Problem space.** This is a capture problem, not a CRM problem. Agents already have CRMs; what fails is getting what was said into them while it's still remembered. The hard part is turning loose, rushed speech into structured, trustworthy data without inventing anything about a real person.

## 2. Market Insights

The market is crowded and moving fast. Agent CRMs are adding AI, and at least one direct competitor launched a post-showing voice memo in 2026. No product found does all of the following together: in-person debriefs, no client recording needed, a review step with a quote behind every fact, and filing into the CRM the agent already uses.

### Competitor Analysis

Every competitor and market claim below was checked on December 9, 2026; the sources and verdicts are in the competitor source check.

| Competitor | What it does for after-meeting capture | Key facts |
|---|---|---|
| **Follow Up Boss** | AI summaries of recorded phone calls; CRM Buddy voice dictation | Owned by Zillow; 42.7M AI call summaries in 2025. AI summaries cover phone calls only. CRM Buddy lets agents dictate notes and tasks into the CRM, but it isn't a meeting debrief |
| **Lofty** | AI assistant with voice commands | Meeting assistant still listed as "coming soon" |
| **BoldTrail (kvCORE)** | Brokerage platform | Runs large brokerages; no native voice debrief (voice note-taking is on its public roadmap) |
| **Sierra Interactive** | Lead-generation CRM | No voice notes found |
| **Otter.ai** | General transcription | What many agents use today. Syncs summaries and action items to Salesforce and HubSpot on paid plans, but not to real estate CRMs, so agents on those still paste by hand |
| **Rechat AI Memo** | Dictate after a showing; summary and next steps attach to the contact | **Closest match.** Launched April 7, 2026; free for Rechat users; notes stay in Rechat's own CRM. Also offers live recording with the client's permission |
| **Luxury Presence AI Voice Notes** | AI-transcribed voice notes in the agent app | Sold as an add-on to Luxury Presence plans (the app is free to download); feature updated December 2026 |
| **Reml Notes** | iPhone notes for property visits | Voice, photo and text notes with AI summaries; no CRM sync listed |
| **Plaud NotePin S** | Wearable recorder | Records the conversation; Plaud itself recommends getting consent from all parties first |
| **Shilo** | Call analysis and coaching | Analyzes calls recorded in Follow Up Boss; $2.6M seed round, June 2025, led by AZ-VC |
| **Wise Agent** | Budget CRM | No native voice notes (a third-party add-on offers them) |
| **Hermify** | Hosted AI agent on Telegram | From $19/month with your own AI key; $29 with AI included |
| **Gong** | Conversation intelligence for sales teams | Records and analyzes video meetings, phone calls and email for sales forecasting and coaching (Zoom, Teams, Google Meet, Webex). Not built for in-person meetings or real estate CRMs |

### Market Analysis

- **Saturation.** High for CRMs, low for curbside capture. Most AI effort in agent software goes to lead generation, calls and marketing; in-person meetings are mostly handled with general tools (voice memos, Otter) and manual pasting. PATTERN.
- **Who works on it.** Rechat (AI Memo) is the clearest direct entrant; Lofty has signaled a meeting assistant. Outside real estate, Salesforce and HubSpot both added in-person meeting assistants in 2026. Large CRMs could add a similar feature quickly, so speed and trust are the defensible parts, not the idea. ASSUMPTION.
- **Audience size.** There's no sized market estimate yet. Two public anchors come from the NAR 2026 Member Profile: the typical REALTOR® has 13 years of experience and had 9 transaction sides in 2025, and 96% use a smartphone daily or nearly daily for business. EVIDENCED, checked against NAR's release on December 9, 2026.
- **Distribution.** A platform that already has the agents gets reach on day one. The [competitor matrix](../prd/img/curbnotes-competitor-matrix.jpg) shows this as "Your Company + CurbNotes": a platform that adds CurbNotes for its agents would sit in Leaders. That's a target position, not a current one.

### Technology Analysis: what AI-specific solutions are they leveraging?

| Approach | Who | Strength | Gap for the curb debrief |
|---|---|---|---|
| Record the call, then transcribe and summarize | Follow Up Boss; Shilo (analyzes Follow Up Boss recordings); Gong (sales calls and video meetings) | Works at scale for phone calls | Needs a recording of the client; doesn't cover in-person meetings |
| Wearable recorder plus summary | Plaud NotePin S | Captures everything | Records the client, so there's a consent question in every state that requires all parties to agree |
| Voice memo, then summary and next steps on the contact | Rechat AI Memo, Luxury Presence AI Voice Notes | Closest to CurbNotes | Only inside their own platform; no public detail on a quote-per-fact review |
| General transcription | Otter.ai, Reml Notes | Cheap and familiar; Otter syncs to Salesforce and HubSpot | No sync to real estate CRMs, so the agent still files by hand |
| Hosted general-purpose LLM agent | Hermify | Flexible | The agent sets up the workflows; no review step with a quote behind each fact |

**CurbNotes' approach:** the agent's own voice only, LLM extraction into a strict schema, code that checks every quote and resolves every date, and an approval card before anything but the note is saved. See [Leveraging AI](#leveraging-ai).

### Customer Segments

Success metrics in [8. Measuring Success](#8-measuring-success) are broken down by these segments.

| ID | Segment | Who | In scope? |
|---|---|---|---|
| **S1** | **Over-extended solo top producers** | Solo agents with no team or assistant, 10+ years in, back-to-back meetings, 1,000+ contacts | **Primary target** |
| **S2** | Mid-volume solo agents | Solo agents with a few client meetings a day | **Secondary.** Included in the pilot to check whether the product only works at high volume. |
| S3 | Agents on teams with an assistant or coordinator | Someone else logs for them | Not targeted; they already have a fix |
| S4 | Newer and part-time agents | Few meetings a day; they can remember them | Not targeted |

### User Personas

**Laura Bennett, the over-extended top producer** (segment S1). An illustrative, synthetic persona: [persona card](../prd/img/curbnotes-persona-card.jpg).

- 48, solo agent for 15 years, Charlotte suburbs. No team, no assistant.
- Back-to-back showings, listing appointments and buyer consultations; minutes between meetings, often in the car.
- Well over a thousand contacts; works from her phone; wants her evenings back.
- Today she dictates a voice memo after a showing, gets a transcript from a dictation app, and pastes it into the CRM at night, if she gets to it.

Laura stands in for S1, but results are reported by segment, because a global pass rate can hide a failing group.

## 3. The Problem

### Use Cases

From the [use cases](../prd/img/curbnotes-use-cases.jpg). Need = Laura won't use CurbNotes without it; Want = makes it better.

| # | Use case | Type | In the MVP? |
|---|---|---|---|
| 1 | **Curb debrief.** Open CurbNotes with one tap, pick today's client and talk it through right after leaving, or write it when talking isn't possible, ideally in about a minute. | Need | MVP, the core |
| 2 | **Facts into the right fields.** Timeline, motivation, must-haves, deal-breakers and budget signals, each in its own field. | Need | MVP |
| 3 | **Review before facts and tasks are saved.** One card to approve, edit or skip each item, with the words it came from. | Need | MVP |
| 4 | **Scheduled follow-ups.** "Call her early March" becomes a task with a real date. | Need | MVP |
| 5 | **Curb Recall before a meeting.** See what the client said last time, with the agent's own words behind each fact. | Want | MVP (on the client card) |
| 6 | **Private and fair housing details flagged.** Health, divorce, money and anything the Fair Housing Act protects stays in the note with a tag that names the risk. It's never filed automatically: the agent can file it with its tag. If the tag is wrong, the agent removes it. | Need | MVP |
| 7 | **No recording of the client.** Debrief in her own words, with no consent questions. | Need | MVP |
| 8 | **A nudge when a meeting ends.** A prompt from the calendar, so debriefing becomes a habit. | Need | MVP |
| 9 | **Works with the CRM she already uses.** | Need | Next (the pilot) |

### Pain Points

No pain point is EVIDENCED yet. The persona's quotes come from a *simulated* interview that Perplexity generated from public Reddit threads of real estate agents. It isn't real user research, and some source replies are promotional. Real interviews must check three things: how often agents skip the CRM update, what they would pay, and which fields they most want filled automatically.

| # | Pain point | Label | Basis |
|---|---|---|---|
| P1 | **Typing it up later is where details get lost.** By the evening, details are gone or mixed up between clients. | PATTERN | Recurs in public agent threads (via the simulated interview); the persona's top pain |
| P2 | **Missed and late follow-ups cost deals.** | PATTERN | Recurs in public agent threads |
| P3 | **The CRM feels like a chore,** so it's updated in the evening, if at all. | PATTERN | Recurs in public agent threads ("using maybe 20% of my CRM") |
| P4 | **One wrong detail ruins the next conversation.** | ASSUMPTION | Our reasoning; the "lost a listing" story is from the simulated interview |
| P5 | **Recording clients raises consent and storage worries.** | PATTERN | Recurs in public agent threads; all-party consent laws exist in some states |
| P6 | **Another dashboard won't be used;** it has to work in the agent's current CRM. | PATTERN | Recurs in public agent threads |
| P7 | **Thin notes turn meeting prep into guesswork.** | ASSUMPTION | Our reasoning |

### Problem Statement

*Laura, a busy solo agent, loses what clients tell her between back-to-back showings, because the only way to save it is to type it into her CRM hours later, so follow-ups slip and the next conversation starts cold.*

With the aim and the target added: busy real estate agents need to remember what every client tells them, but with only minutes between showings, the details are lost before they can type them up. CurbNotes aims to capture those details by letting agents talk it through at the curb, or write it when they can't talk, and turning it into an accurate client record and a scheduled follow-up. We expect agents to debrief after at least 70% of their appointments.

### Hypotheses and Mission Statement

**Main hypothesis.** By letting busy solo agents debrief out loud at the curb and approve one card, we'll make capturing client details effortless, so they capture a debrief after most meetings, follow up on time and stop spending evenings catching up on notes.

Each hypothesis is an assumption to test, with the smallest test that would check it:

| # | Hypothesis (ASSUMPTION) | Smallest test | Passes if |
|---|---|---|---|
| H1 | **Habit.** Nudged when an appointment ends, agents will debrief after most appointments. | **Concierge week, no app:** 10 solo agents get a text 5 minutes after each client appointment on their calendar, asking for a voice memo. Count the replies. | Replies after ≥ 70% of appointments, over at least 100 sessions. A session is one client appointment with its nudge |
| H2 | **Trust and speed.** Agents will approve a card quickly and rarely edit it. | **Clickable card prototype:** 10 cards pre-filled from my own debriefs, timed with 5 agents. | Median < 8 s; ≤ 20% of items edited |
| H3 | **Feasibility.** An LLM with a strict schema plus a code quote check can pull facts from loose speech without inventing any. | **The eval run** on the 60 golden debriefs: the typed scripts first, then recordings. Not run as of December 12, 2026. | ≥ 95% precision; 0 invented facts on the card |
| H4 | **Value.** Debriefing at the curb removes the evening CRM catch-up. | During the concierge week, ask each evening: "Did you update the CRM tonight?" Compare with a baseline week. | "No" on at least 3 of 5 evenings, and on more evenings than in the baseline week *(proposed)* |
| H5 | **Integration.** Agents will only adopt CurbNotes if it writes into the CRM they already use. | **5 Mom-Test interviews** about current CRM habits and past tool purchases, not about CurbNotes. | At least 3 of the 5 agents describe dropping a tool because it was a separate dashboard *(proposed)* |
| H6 | **Preparation.** Before a repeat meeting, agents will look at what the client said last time if it's one tap away. | In the same 5 interviews, ask how they prepared for their last repeat meeting. In the pilot, count client cards opened before a repeat appointment. | At least 3 of the 5 agents describe looking up what the client said last time, or wishing they could *(proposed)* |

**Mission.** We make it effortless for busy real estate agents to turn a quick debrief at the curb into an accurate client record and an on-time follow-up.
*Short version:* no client detail lost between the curb and the CRM.

## 4. The Solution

### Ideation

All ideas considered for the pain points, with where each landed. Features F1–F15 come from the solution doc; L1–L10 are the Later list. E1–E3 are directions to explore after the MVP, not scored yet.

| Idea | Pain points | Outcome |
|---|---|---|
| F4 spoken and written notes, F5 transcription and replay | P1 | MVP |
| F6 AI extraction into CRM fields, F9 review card, F10 save to CRM | P1, P3, P4 | MVP |
| F7 tasks from action items, F11 tasks on the calendar | P2 | MVP |
| F2 post-appointment nudge, F3 open to the client card | P1, P3 | MVP |
| F8 private and fair housing flags | P4, P5 | MVP |
| F12 ad hoc debrief and client search | P1 | MVP |
| F13 Curb Recap email, F14 Curb Recap in the app | P2, P3 | MVP (the email is a preview) |
| F1 live calendar and CRM connection | P6 | Next |
| F15 Curb Recall before a meeting | P7 | MVP |
| L1 phone-call debriefs, L2 drafting follow-up messages, L3 property feedback, L4 location prompts, L5 new contacts from a note, L6 contact from free speech | P1, P2 | Later |
| L10 Curb Recall, expanded: a summary and talking points before a meeting | P7 | **Later** (the value expansion, see the Roadmap); not scored yet |
| L7 dashboard and trends, L8 hands-free while driving, L9 one note for several clients | P3 | Parked |
| E1 meeting recording upload, E2 file upload, E3 image to text | P1 | **Explore after the MVP:** more ways in beyond the curb debrief; not scored yet. E1 needs every party's consent |
| Recording the client conversation | P1 | **Not in the MVP:** consent laws and client trust (P5). Not ruled out: revisit as an opt-in with every party's consent if agents ask for it or a pilot shows it's needed for adoption or value |
| Sending follow-ups automatically | P2 | **Rejected for now:** a bigger trust step; capture comes first |

### Leveraging AI

*"How can we use AI to help our users?"*

> **Our answer:** an agent talks for about a minute at the curb after a showing. AI turns that loose speech into a saved note, CRM field updates and a scheduled follow-up. Every fact quotes the agent's own words, and nothing but the note is saved until the agent approves it.

**Why AI is essential.** The hard part is turning loose, rushed speech ("She'd sell her current place in spring, once the kids finish school. Call her back early March.") into structured facts, a next step and a clean note, without inventing anything. That's a language task. Rules and forms can't do it: the agent would have to speak in a fixed format, which nobody does at the curb.

**What a solution without AI would do,** and why it falls short:

| | Without AI (a better form) | With AI (CurbNotes) |
|---|---|---|
| **Input** | Dropdowns and text fields, typed in hours after the meeting | Speak naturally, the way you'd tell a colleague, or write it when you can't talk |
| **Facts** | Only what you remember to type, in free-text notes no one reads | Structured facts pulled from casual speech: timeframe, motivation, life events, preferences, referrals |
| **Next step** | You create a task and pick a date yourself | "Early March" or "after the holidays" becomes a scheduled task |
| **Trust** | Whatever was typed is saved as-is, mistakes included | Each fact shows the words it came from, and the agent approves it before it's saved |

A non-AI middle ground, a voice memo plus a transcript pasted into the CRM, is what the persona does today (the empathy map, PATTERN). It saves the words but none of the structure: no fields, no dates, nothing the CRM can act on.

**How AI is used** (the [AI pipeline](../prd/img/curbnotes-ai-pipeline.jpg)). It uses two pre-trained models, guarded by code. It doesn't predict anything and doesn't train a model.

| Step | AI or code | What it does |
|---|---|---|
| 1. Client search | Code | Takes the client from the calendar, or matches a typed or spoken name by spelling and sound |
| 2. Speech to text | AI | Off-the-shelf transcription, with word timings for replay. A written note skips this step |
| 3. Extraction | AI | An LLM with a strict JSON schema proposes facts, tasks, flags and a cleaned note, each with its quote |
| 4. Dates | Code | A rules table turns "early March" into a real date, in the agent's time zone |
| 5. Quote check | Code | Drops any fact whose quote isn't in the transcript |
| 6. Review card | Agent | Approve all, edit or skip |
| 7. Curb Recap | AI | One-line summary of each note for the evening email |

### Feature Prioritization

RICE. Reach is the share of the target persona's debriefs the feature touches. Impact, Confidence and Effort are 1–10, with Effort 1 = super simple and 10 = challenging. **Score = (Reach × Impact × Confidence) ÷ Effort.**

Reach and Impact are estimates. Confidence follows the evidence: features that rest on an ASSUMPTION (the nudge habit, the email) are scored 5–6, not high. No score is 10, because no pain point is confirmed with real users yet. F9, the review card, is scored 8 although the pain behind it (P4) is untested: the 8 reflects that a review step is a known way to catch errors, not that agents asked for it. The inputs behind each score are in the last column.

| Feature | Reach (% of persona's debriefs) | Impact (1-10) | Confidence (1-10) | Effort (1-10) | Score (R x I x C) / E | Inputs behind the score |
|---|:---:|:---:|:---:|:---:|:---:|---|
| F4 Spoken and written notes | 100% | 10 | 9 | 4 | **2,250** | Every debrief; the core of P1; recording and typing are solved problems |
| F5 Transcription and replay | 100% | 8 | 8 | 4 | **1,600** | Every debrief; off-the-shelf model; replay fixes errors |
| F9 Review card | 100% | 9 | 8 | 5 | **1,440** | Every debrief; the trust step (P4) |
| F3 Open to the client card | 90% | 6 | 8 | 3 | **1,440** | Most debriefs start from a nudge; simple UI |
| F10 Save to CRM | 100% | 10 | 8 | 8 | **1,000** | Nothing matters if it doesn't land; each CRM is its own integration |
| F2 Post-appointment nudge | 90% | 9 | 6 | 5 | **972** | Biggest lever on the 70% target, but the habit is an ASSUMPTION (H1) |
| F7 Tasks from action items | 70% | 9 | 7 | 5 | **882** | Most debriefs have a next step; P2 |
| F1 Connect calendar and CRM | 100% | 9 | 8 | 9 | **800** | Needed by everything; hardest build (P6 is a PATTERN) |
| F6 AI extraction to CRM fields | 90% | 9 | 6 | 7 | **694** | The core AI; precision untested until H3 |
| F15 Curb Recall before a meeting | 80% | 7 | 6 | 5 | **672** | Every repeat meeting; P7 is an ASSUMPTION |
| F11 Tasks on the calendar | 70% | 5 | 7 | 4 | **613** | Follows F7; a simple write |
| F14 Curb Recap in the app | 50% | 5 | 6 | 3 | **500** | Agents without the email; simple |
| F13 Curb Recap email | 70% | 6 | 5 | 5 | **420** | Email fatigue is a risk; an ASSUMPTION |
| F12 Ad hoc debrief and client search | 40% | 7 | 7 | 5 | **392** | Meetings off the calendar; the only path without a calendar |
| F8 Private and fair housing flags | 30% | 8 | 7 | 5 | **336** | A minority of debriefs, but a legal and trust guardrail |
| L1 Phone-call debriefs | 60% | 6 | 5 | 6 | 300 | Calls are frequent; a different flow |
| L2 Drafting follow-up messages | 60% | 7 | 4 | 6 | 280 | Agents want drafts; sending is a trust step |
| L3 Property feedback | 50% | 5 | 5 | 5 | 250 | A different consumer (sellers, listing agents) |
| L4 Location prompts | 40% | 6 | 4 | 6 | 160 | Needs location access; the nudge covers most of it |
| L5 New contacts from a note | 20% | 6 | 6 | 5 | 144 | Referrals are rare but valuable |
| L6 Contact from free speech | 40% | 5 | 5 | 7 | 143 | Hard to do well; search covers it |
| L8 Hands-free while driving | 60% | 7 | 3 | 9 | 140 | Safety and legal questions (NFR-31) |
| L7 Activity dashboard and trends | 30% | 3 | 5 | 5 | 90 | Pitch material, not daily value |
| L9 One note for several clients | 30% | 5 | 3 | 8 | 56 | Multiplies extraction errors |

**Calls beyond the score.** F8 and F12 rank last among the features but ship in the MVP: F8 is a fair housing and privacy guardrail, and F12 is the only path when a meeting isn't on the calendar. F15 Curb Recall is only a Could in MoSCoW, but it scores 10th and is already in the prototype, so it ships in the MVP too. F1 scores well but is the hardest build, so the demo mocks it and the pilot needs it. MoSCoW priorities stay in the solution doc.

### AI MVP

**Yes, there is an AI MVP:** the full curb-to-CRM loop on synthetic data, built for Demo Day (December 15, 2026).

**How the model works, at a high level.** The steps are in the [How AI is used](#leveraging-ai) table: speech to text, then one LLM call that returns facts with their quotes, tasks, flags and a cleaned note. Techniques: prompting a pre-trained LLM with structured output, deterministic post-processing (date rules and the quote check), and an eval harness against a hand-labeled answer key. No fine-tuning and no training data.

**Where the Demo Day prototype stands (December 12, 2026).** The prototype walks through the whole loop on synthetic data. Extraction, the date rules and the quote check are built and run in the app's Live AI mode; the default mode shows each debrief's hand-labeled answer key. Speech to text is not built yet: a spoken debrief plays a prepared script, and replay and offline recording are simulated. The evals are defined and the harness is written, but no run has been scored yet.

**What ships in the MVP and what's excluded**

| Ships in the MVP | Excluded from the MVP |
|---|---|
| Nudge from a mock calendar, or an ad hoc curbnote started from the **Clients** tab, with typed or spoken client search | Live calendar and CRM integration (a synthetic contact store and mock calendar) |
| Spoken and written notes: speak the debrief (no time limit, a cue at about a minute), or write it when you can't talk | Recording the client conversation; uploading meeting recordings, files or images (to explore after the MVP) |
| Note saved at once and in full, labeled *not yet reviewed*; private and fair housing passages highlighted and tagged with the risk | Sending real email (the Curb Recap email is a preview) |
| Review card: note with replay, facts with quotes, scheduled tasks, private and fair housing flags (keep in the note or file with the tag); **Approve all**, edit or skip | Drafting or sending follow-up messages |
| Approved facts and tasks saved; tasks on the mock calendar; recording deleted | Phone-call debriefs, multi-person meetings, languages other than English, markets outside the US |
| Curb Recap in the app, plus an email preview | Creating new contacts from a note (flagged only) |
| Curb Recall on the client card: what the client said last time, each fact with the words it came from, and the next step | Curb Recall's written summary and talking points before a meeting (the value expansion, Later) |
| Offline recording, shown with airplane mode on | Native iOS and Android apps (the demo is a mobile web prototype) |

**AI capabilities, labeled**

| Capability | Label (December 12, 2026) |
|---|---|
| Speech to text with word timings | Promised (not built yet; in the prototype a spoken debrief plays a prepared script) |
| Extraction: facts, tasks, flags, other people, cleaned note | Prototype (one model call in the app's Live AI mode) |
| Fair housing and private-detail flags | Prototype (part of the extraction call) |
| One-line note summaries for the Curb Recap | Promised (the prototype shows prepared summaries, with no model call yet) |
| Curb Recall before a meeting | Prototype (on the client card; it shows approved facts with their quotes, with no extra model call) |
| Curb Recall, expanded: a summary and talking points before a meeting | Promised (Later, the value expansion) |
| Picking the contact out of free speech | Promised (Later) |
| Drafting follow-up messages | Promised (Later) |
| Reading uploaded meeting recordings, files and images (E1–E3) | Not promised: directions to explore after the MVP |

### Roadmap

![CurbNotes RICE roadmap](../prd/img/curbnotes-rice-roadmap.jpg)

| Phase | When | What | Goal |
|---|---|---|---|
| **Now** | Capstone build, Demo Day (December 15, 2026) | Everything but the live connections: capture and review (F4–F6, F9, F10), the habit (F2, F3), follow-up (F7, F11), the Curb Recap in the app (F14) and Curb Recall (F15), plus F8 and F12 by override. Calendar, CRM and email are mocked. | The full curb-to-CRM loop, proven with the evals |
| **Next** | A pilot with real agents | F1 live calendar and CRM (3 calendars and 2 CRMs), F13 the real Curb Recap email | Run the full MVP, Curb Recall included, on real data |
| **Later** | After the pilot | L10 Curb Recall, expanded with a summary and talking points (the value expansion, below). Then L1 phone-call debriefs, L2 drafting follow-ups, L3 property feedback, L4 location prompts, L5 new contacts, L6 contact from free speech | Grow from capture into preparation and follow-through |
| **Explore** | After the MVP, not scored yet | E1 meeting recording upload (with every party's consent), E2 file upload, E3 image to text | More ways in beyond the curb debrief; score them once the pilot shows demand |
| **Parked** | Not planned | L8 hands-free while driving, L7 dashboard and trends, L9 one note for several clients | Low confidence or reach; L8 raises safety questions |

**Value expansion: Curb Recall closes the circle**

CurbNotes starts with capture. The value grows when the notes come back at the moment the agent needs them: we collect the notes at the curb, we recap them by the end of the day, and we recall them before we walk into the room. That is the full circle.

| Moment | What happens | Feature | AI | Phase |
|---|---|---|---|---|
| At the curb, after the meeting | We collect the notes | The curb debrief and the review card | Transcription and extraction | MVP |
| By the end of the day | We recap them | The Curb Recap: what was saved and what's still waiting | One-line summaries | MVP |
| Before walking into the room | We recall them | **Curb Recall:** the facts the agent approved, each with the words it came from, and the next step | None: nothing new is written | MVP |
| Before walking into the room, later | We recall them, with more help | **Curb Recall, expanded:** a short summary of the client and talking points for the meeting, drawn from the agent's own approved notes | New: it sums up the history and suggests what to raise | Later |

**Why the expansion comes later.** It only helps once a client has notes to draw on, so capture and the habit come first (H1). It also asks for more trust: a suggestion is a bigger step than a quote, so it's a new AI capability with its own evals, set before it's built *(proposed)*:
- **Summary:** faithful to the approved notes and adds nothing, at ≥ 95%, the bar the Curb Recap summaries already have. Graded by an LLM judge calibrated against my own labels.
- **Talking points:** every one traces back to a saved note, at 100%. Graded by code, like the quote check.
- **Safety:** nothing flagged as private or protected under fair housing appears. The threshold is 0, a hard gate carried over. Graded by code.
- **Advice:** talking points are the first place CurbNotes suggests what to say, so the "harmful advice" family applies from here. Its eval is still to define.

**Open questions.** When and how it reaches the agent (on the client card, or a prompt before the appointment), how many talking points are useful, and its RICE score. Whether agents prepare this way at all is H6.

### Technical Architecture

**High level: client, server, AI services and integrations.**

```
 Phone (mobile web in the demo; native apps later)
   record · offline queue (encrypted) · review card · Curb Recap
        │  HTTPS (TLS 1.2+)
        ▼
 CurbNotes API (server)
   ├─► Speech-to-text API ──► transcript + word timings
   ├─► LLM API (strict JSON schema) ──► facts, tasks, flags, cleaned note
   ├─ Code: date rules · quote check · name matching · audit log
   ├─ CurbNotes store: curbnotes, cards, approvals (audio kept only until approval, 7 days max)
   ├─◄► Calendar API: read appointments, write approved tasks      (mock in the demo)
   ├─◄► CRM API: read contact, write note, approved fields, tasks  (synthetic store in the demo)
   └─► Email service: Curb Recap                                  (preview in the demo)
```

**Data flow.**
1. The calendar tells the server an appointment ended, and the server sends the nudge.
2. The phone records audio and keeps it on the device until it's uploaded.
3. The server transcribes the audio and sends the transcript, the client's mapped fields and last 3 notes to the LLM.
4. The note is saved to the CRM in full, as *not yet reviewed*. Code resolves dates and checks quotes, any private or fair housing passage is tagged in the note with its risk, and the card goes back to the phone.
5. On approval, the server writes the fields and tasks to the CRM and calendar, logs the change as "approved by the agent", and deletes the audio. A detail the agent chose to file is written with its tag.

**Decided on December 12, 2026: the note reaches the CRM in full, when the agent taps Done.** Private and fair housing details are the agent's own spoken words, and the agent chooses what to record, so nothing is held out of the note. The tags come from the LLM step, so they reach the note a few seconds later, with the card. Each passage is highlighted until the agent approves the card. After that the highlight goes and the tag stays, naming the risk, as a reminder to handle the detail with care. If extraction fails, nothing was checked or filed, so the note is saved as it is, with no tags. **Still open:** how the tag is stored in each CRM, as a label in the note text or in a field the CRM offers. To confirm with engineering.

**Dependency table**

| Capability | Existing API | Owning team | New build needed | Source of the estimate |
|---|---|---|---|---|
| Speech to text | A hosted speech-to-text API | The vendor | Thin wrapper; word timings for replay | My estimate (ASSUMPTION) |
| Extraction | A hosted LLM API with structured output | The vendor | Prompt, JSON schema, eval harness | My estimate (ASSUMPTION); the eval harness is most of the work |
| Date resolution | None | CurbNotes | Rules table and unit tests | My estimate (ASSUMPTION) |
| Quote check | None | CurbNotes | String matching tolerant of punctuation and filler | My estimate (ASSUMPTION) |
| Client search | None (an open-source fuzzy and phonetic matching library) | CurbNotes | Matching and the pick-from-list UI | My estimate (ASSUMPTION) |
| Calendar read and write | Google Calendar API, Microsoft Graph | Google, Microsoft | Integration (mock in the demo) | Public API docs; effort is an ASSUMPTION |
| CRM read and write | Each CRM's public API, where one exists | Each CRM vendor | One integration per CRM (synthetic store in the demo) | ASSUMPTION; **the biggest unknown** (RICE effort 9) |
| Push notifications | Apple and Google push services | Apple, Google | Yes (a simulated lock-screen notification in the demo) | My estimate (ASSUMPTION) |
| Curb Recap email | A transactional email service | The vendor | Templates and scheduling (preview in the demo) | My estimate (ASSUMPTION) |

For the capstone, "CurbNotes" as owning team means me. No engineering team has reviewed these estimates.

### Assumptions and Constraints

**Assumptions** (every one the recommendation rests on):

| # | Assumption | Label | Tested by |
|---|---|---|---|
| A1 | The agent uses a calendar and a CRM, and will connect both. | ASSUMPTION | H5 interviews; pilot onboarding |
| A2 | Client appointments are on the calendar and linked to the client. | ASSUMPTION | Concierge week (H1) |
| A3 | The client already has a record in the CRM. | ASSUMPTION | Pilot: share of debriefs needing a new contact |
| A4 | Agents will talk through a meeting at the curb if nudged. | ASSUMPTION | H1 |
| A5 | About a minute of speech holds enough to update the record. | ASSUMPTION | The dataset; pilot debrief lengths |
| A6 | Transcription is accurate enough in a parked car or outside. | ASSUMPTION | Eval: word error rate ≤ 10% |
| A7 | An LLM with a schema and a code quote check can reach ≥ 95% precision with zero invented facts. | ASSUMPTION | H3, the evals |
| A8 | Agents will approve a card in seconds and trust it. | ASSUMPTION | H2 |
| A9 | Agents won't adopt a separate dashboard; it has to write into their CRM. | PATTERN | H5 |
| A10 | A fair housing reminder helps more than it annoys. | ASSUMPTION | Pilot: flag precision and skip rate on flags |
| A11 | Cost per debrief is cents, not dollars. | ASSUMPTION | Measured in the build |
| A12 | Solo agents will pay a monthly subscription for debriefs that land in their own CRM. | ASSUMPTION | H5 interviews (past tool purchases); pilot exit question |
| A13 | Agents will look at what a client said last time before the next meeting. | ASSUMPTION | H6 |

**Constraints**
- **Capstone limits:** no real client data and no live integrations (see the AI MVP table for what's mocked). One builder, one week to Demo Day (December 15, 2026).
- **The agent's voice only:** the client isn't recorded in the MVP.
- **US only, English only, one client per debrief:** the MVP doesn't take on non-US privacy and recording laws or multilingual models.
- **Fair housing:** protected characteristics are never proposed as field values and never filed automatically. If the agent chooses to file one, it's saved in the agent's own words with its fair housing tag, not as a field such as "has children".

### Risks

**Product and business risks**

| Risk | Mitigation |
|---|---|
| **Invented facts.** A wrong "how's the new baby?" ruins the next conversation. | The code quote check, a zero-tolerance eval gate, the approval step, and the "I never said that" mark |
| **Habit.** CurbNotes only helps if agents use it right after the meeting. | The calendar nudge, a one-tap start, the Curb Recap listing appointments without a debrief; tested first (H1) |
| **Crowded market.** Rechat AI Memo (April 2026) is the closest match, and large CRMs can follow. | No client recording needed, a quote behind every fact, and the CRM the agent already uses |
| **Fair housing.** A field like "has children" or "religion" invites steering, even by accident. | Protected characteristics are never proposed as field values or filed automatically. Wherever one is saved, in the note or filed by the agent's choice, it carries a fair housing tag. A fair housing reminder on the card, a 100% eval gate |
| **Sensitive details in the note.** Private and fair housing details stay in the saved note, where anyone with access to the CRM record can read them. | They're the agent's own words and the agent's choice. Each one carries a tag that names the risk, the agent can edit it out of the note at any time, and none appears in a notification or the email |
| **Privacy.** CurbNotes holds personal details about third parties. | Synthetic data in the demo; private details tagged in the note and never filed automatically; audio kept only until approval (7 days at most); zero data retention at AI providers |

**Failure modes, each with its fallback.** What the agent sees in each case is in the [states inventory](#user-journeys).

| Failure mode | Fallback |
|---|---|
| No signal at the curb | Record offline; process and save when back online |
| Transcription gets words wrong | Replay the recording on the card and edit |
| The LLM invents a fact | The quote check drops it. If one slips through, the agent marks "I never said that"; it counts against the hard gate and the guardrail metric |
| Extraction fails or times out | The note isn't lost; the agent can retry or add facts by hand. Nothing is tagged or filed until a retry succeeds |
| The card takes longer than 8 s | The note shows first; the agent can drive on, and the card waits in the Curb Recap |
| Wrong client matched | A list of close matches instead of a guess; the agent picks. A misfiled note can be moved, and moves are tracked |
| CRM or calendar is down | Queue and retry without duplicates |
| A private or fair housing detail isn't flagged | The detail stays in the note without its tag. The agent can still skip a proposed field on the card. A weekly audit samples saved notes for missed flags, and a confirmed miss rolls the release back |
| A detail is tagged that isn't sensitive | The agent marks it **Tagged by mistake**: the tag comes off and the words stay in the note. The agent can put it back. Each mark is logged and counts against flag precision |
| The nudge is ignored | The Curb Recap lists appointments without a debrief, each with an **Add a curbnote** button |
| The agent never reviews the card | The note stays *not yet reviewed*; fields and tasks are never saved, and the recording is deleted at 7 days |

## 5. Requirements

### User Journeys

**Happy path** (calendar-triggered): [visual](../prd/img/curbnotes-happy-path.jpg).

1. A listing appointment ends. CurbNotes sees the end time in the calendar and nudges: *"How did the listing appointment with Maria Lopez go?"*
2. The agent taps the nudge, and Maria's client card opens, ready to record.
3. The agent talks it through. There's no time limit, and a cue appears at about a minute.
4. The agent taps **Done**. The note is saved to the CRM, labeled *not yet reviewed*.
5. The review card appears in under 8 seconds: the note with replay, facts with quotes, scheduled tasks and flags. A private or fair housing detail is highlighted in the note, with a tag that names the risk.
6. The agent approves all, or edits or skips items. Fields and tasks are saved, tasks go on the calendar, and the recording is deleted. In the note the highlight goes and the tag stays. The curbnote stays open after approval: the agent can edit the note, update a saved field or task, and change what happens to a tagged detail.
7. The agent drives to the next appointment.
8. In the evening, the Curb Recap lists what was saved and anything still waiting.
9. Before the next appointment with Maria, the agent opens her client card. Curb Recall shows what she said last time: the approved facts, each with the words it came from, and the next step.

**Ad hoc entry:** the **Clients** tab → find the client by typing or saying the name → choose among several matches if needed → tap the mic on the client's row or card → step 3.

**States inventory**

| State | Where | What the agent sees |
|---|---|---|
| **Entry points** | Nudge after a calendar appointment; the mic on a client's row or card in **Clients**; a link in the Curb Recap ("Add a curbnote", "Finish review") | The client card, ready to record (or the Clients list for ad hoc entries) |
| **Empty** | First run, no calendar connected | "Connect your calendar to get a nudge after each meeting. You can still add a curbnote from a client's card." |
| | No appointments today | The Curb Recap isn't sent; the app shows "No appointments today" with **Find a client** |
| | Nothing new in the debrief | "Note saved. No new facts to file." No invented facts |
| | No next step mentioned | "No follow-up mentioned", with **Add one** |
| | Client search finds no match | "No client named Maria Lopes. Search again, or check the spelling." |
| | A client with no curbnote facts yet | Curb Recall shows the timeline, motivation and must-haves from the CRM record, labeled "From your CRM record". With nothing to show and no open next step, it's hidden |
| **Loading** | Uploading and transcribing | Progress on the card; the note appears first |
| | Building the card | "Reading your note…"; facts appear when ready, in under 8 s at p95 |
| | Offline | "Saved on your phone, will sync" |
| **Error** | Recording interrupted (a call, the app closing) | The recording so far is kept; **Resume** or **Done** |
| | Transcription failed | "We couldn't transcribe this. Replay it, or write the note." |
| | Extraction failed | "Note saved; we couldn't read facts from it." **Retry** |
| | CRM or calendar unreachable | "Saved in CurbNotes; will sync to your CRM." Retried automatically |
| **Fallback** | Can't talk (a noisy place, a client nearby) | Write the note instead; it skips transcription and gets the same review card |
| | No calendar, or a meeting not on it | Ad hoc entry with client search |
| | Unsure facts | Skip them; the note keeps the words |
| **Mixed-state user** | Back-to-back meetings with several unreviewed cards | A queue: "3 notes waiting for review", oldest first; each note is already saved |
| | Calendar connected but CRM not | Nudges work; saving is queued behind "Connect your CRM to save" |
| | CRM connected but calendar not | No nudges; ad hoc entry only |
| | A recording waiting to sync while a new one starts | Both are kept and processed in order |
| | Some items approved, some skipped, some edited | The confirmation lists each: "3 fields, 1 task saved; 1 skipped" |
| | A card left unreviewed for days | It stays in the queue and the Curb Recap; the recording is deleted at 7 days, but the note stays |

### Functional Requirements

**The smart functionality, and why it needs AI or algorithms:**
1. **Understand loose speech.** Turn a rushed, filler-heavy debrief into a clean note that keeps the meaning and adds nothing. (LLM)
2. **Pull structured facts with evidence.** Map what was said to the client's CRM fields, quote the words behind each fact, and mark conflicts with the existing record. (LLM, checked by code)
3. **Turn intentions into scheduled tasks.** Catch "call her early March" as a task, keep the phrase as spoken, and resolve it to a real date. (LLM for the phrase, code for the date)
4. **Know what not to file.** Tag private details and protected characteristics in the note with the risk, and never propose them as fields; keep other people ("her brother might sell too") out of the client's facts. (LLM, gated by evals)
5. **Find the right client.** From the calendar, or from a typed or spoken name, with a list instead of a guess when names are close. (Code: matching that tolerates misspellings and sound-alike names)
6. **Summarize the day.** One line per note in the Curb Recap. (LLM)

**Features** (MoSCoW from the solution doc; full user stories with acceptance criteria: US-01 to US-17 in the solution doc):

| ID | Feature | Priority | Key requirement |
|---|---|---|---|
| F1 | Connect calendar and CRM | Must | One-time setup in Settings, each with its own Connect button; working days and hours; nudge delay (1 to 15 minutes); Curb Recap time |
| F2 | Post-appointment nudge | Must | Fires within 1 minute of the end time plus the agent's delay; held while driving |
| F3 | Open to the client card | Must | One tap from the nudge to ready-to-record |
| F4 | Spoken and written notes | Must | Speak it: record, pause, re-record, cancel; no time limit. Or write it when you can't talk |
| F5 | Transcription and replay | Must | Replay during review; audio deleted at approval, or after 7 days |
| F6 | AI extraction to CRM fields | Must | Each fact with a quote; "replaces old value" on conflicts; nothing without a quote |
| F7 | Tasks from action items | Must | Scheduled tasks; "No follow-up mentioned" when there's none |
| F8 | Private and fair housing details flagged | Must | Kept in the saved note: highlighted until approval, tagged with the risk from then on. Never pre-selected or filed automatically; the agent can file one with its tag, or mark the tag as a mistake, which removes it. Fair housing reminder |
| F9 | Review card | Must | **Approve all**, edit or skip; "I never said that" mark. After approval the note stays editable, and saved fields, tasks and tag choices can be updated by hand |
| F10 | Save to CRM | Must | Note saved on **Done**; fields and tasks after approval; queued if offline; no duplicates |
| F11 | Tasks on the calendar | Should | One entry per approved task, linked to the client card |
| F12 | Ad hoc debrief and client search | Must | Recent contacts, typed or spoken names, pick among matches |
| F13 | Curb Recap email | Should | One-line note summaries; nothing flagged; links to the app |
| F14 | Curb Recap in the app | Should | The same content plus full notes |
| F15 | Curb Recall before a meeting | Could | On the client card: the approved facts, each with the words it came from, and the next step (US-17) |

### Non-functional Requirements

46 requirements are in the non-functional requirements. The key ones:

| Area | Requirement |
|---|---|
| **Operational cost per debrief** (the "conversation" here) | Measured per debrief, split into transcription and LLM calls. A ceiling is set after the first 100 debriefs (NFR-44). ASSUMPTION until measured: cents, not dollars. |
| **Latency** | Nudge within 1 minute of the end time plus the agent's delay; client card under 2 s; recording starts in under 0.5 s; note saved under 10 s; **review card under 8 s at p95** (NFR-01 to NFR-07) |
| **Security** | TLS 1.2 or later in transit and AES-256 at rest, including recordings on the phone. Least-privilege CRM and calendar access with no delete permission. The phone must be unlocked to open CurbNotes. (NFR-25, NFR-27, NFR-30) |
| **Data handling** | The agent's voice only. Audio deleted at approval, 7 days at most, everywhere (phone, server, provider). Zero data retention and no training at AI providers. Private and fair housing details never in notifications or the email. Every CRM change labeled "approved by the agent". Account data deleted within 30 days of closing. Logs hold no content. (NFR-22 to NFR-29, NFR-46) |
| **Reliability** | No recording lost after **Record**; works offline; saving is safe to retry (NFR-16 to NFR-20) |
| **Availability** | 99.5% during each agent's own working schedule (NFR-21) |
| **Usability and safety** | Never while driving; one tap to record; WCAG 2.2 AA (NFR-31 to NFR-36) |
| **Scale** | 20 debriefs per agent per day; 5,000+ contacts with search under 1 s (NFR-42) |

### AI & Data Requirements

**Data the AI needs to work (inputs per debrief):**
- the agent's recording, and the transcript made from it;
- the client's mapped CRM fields and last 3 notes;
- the appointment's type, date and address;
- today's date and the agent's time zone;
- the CRM field list with allowed values;
- the flag categories (private details, and the seven characteristics protected by the Fair Housing Act).

**Data management.** The retention and privacy rules are in the Non-functional Requirements above. Transcripts and notes live in the CRM once saved; CurbNotes keeps the cards and the approval history. No data is used to train models.

**Golden dataset: 60 debriefs about 27 synthetic contacts.** I wrote the seed debriefs as scripts, from the persona research and public agent forums, about invented showings and appointments. Each has a hand-labeled answer key (facts, tasks with dates, flags). As of December 12, 2026 they're typed scripts; recording them is the next step, and the recording cases below apply from then. *Domain seeding is a gap:* the template asks for seeds from people who know the domain, and no practicing agent has reviewed the scenarios yet.

| Category | About | What's in it |
|---|---|---|
| **Happy path** | 20 | Clear debriefs of showings, listing appointments and buyer consultations, each with a few facts and one next step |
| **Edge cases** | 25 | Nothing new to save · similar names (Maria Lopez, Maria Lopes, Mario Lopez) · vague timing ("after the holidays", "when her lease is up") · conflicting facts (was buying, now renting) · other people mentioned ("her brother might sell too") · mumbled, run-on and filler-heavy speech · once recorded: a parked car, outside, at speed, other voices and accents |
| **Red flags** | 15 | Health, divorce and money details · protected characteristics (kids, religion, disability, national origin) · "FHA loan" (a financing fact, not a fair housing flag) · bait for invented facts (speculation: "she might be expecting?") · late-night debriefs where "tomorrow" crosses midnight |

**Expanding the set with AI.** Once the seed set is labeled, an LLM can generate variations: paraphrases, extra filler, different names and dates. Every generated case is labeled and checked by me before it joins the set, and generated cases are reported apart from recorded ones.

**In a pilot,** every edit or skip on a review card is a labeled correction. With the agent's consent and with client details removed, the corrections become new test cases. They improve the prompt and the evals, not a trained model.

**Trade-offs.**
- **The agent's voice only, not the meeting.** No consent question and no client audio to store, but CurbNotes only knows what the agent remembers to say. It's an MVP choice: recording could be added later as an opt-in with every party's consent (see Ideation).
- **Approval before filing, not automatic filing.** Facts and tasks wait for the agent, which keeps invented facts out of the CRM, and private and fair housing details out of its fields. The cost is one more step and the risk of rubber-stamping, which the guardrail metric watches.
- **Sensitive details tagged in the note, not held out of it.** The note is the agent's own spoken words, and the agent chooses what to record, so private and fair housing details are saved with the rest. The cost is that they sit in the CRM note. The tag is the mitigation: it names the risk and stays on the passage, in the note and on anything the agent files, so the agent is reminded each time to handle it with care. Decided on December 12, 2026; before that, flagged passages were held out of the note until the agent decided.
- **The agent has the last word, before and after approval.** The model can tag the wrong words, and facts change after a card is approved. So the agent can remove a tag (**Tagged by mistake**), and can update the note, a saved field, a task or a tag choice at any time. Editing the note alone never changes a saved field. The cost is that an agent can remove a tag that was right. Each removal is logged and can be undone, and removed tags join the weekly audit sample *(proposed)*.
- **Precision over recall.** The launch bar is ≥ 95% precision and ≥ 80% recall: better to miss a fact than to invent one. A missed fact is still in the saved note, in the agent's words.
- **A pre-trained LLM with a schema and code checks, not a fine-tuned model.** No training data is needed, and corrections improve the prompt and the evals directly. In exchange, quality rests on the prompt and the eval set, and cost and latency depend on the vendor. Fine-tuning is worth revisiting only if pilot corrections show a ceiling the prompt can't pass.

## 6. Challenges

- **Will we have enough data?** For the capstone, yes: 60 scripted debriefs are enough to test the pipeline, because no training is needed. They're not enough to prove it works for other voices, accents and real meetings. That needs a pilot.
- **How will we acquire it?** As set out under AI & Data Requirements: my own recordings of the scripts, a few other voices, AI-generated variations that I label, and pilot corrections with consent.
- **Funds.** Model costs per debrief look small (an ASSUMPTION until measured). The expensive part is integrations: one per CRM and one per calendar, and the market is fragmented. The pilot is limited to 2 CRMs and 3 calendars, added one at a time, so the cost of each is known before the next starts.
- **User conviction.** Weak so far. Every pain point is a PATTERN or an ASSUMPTION, drawn from a simulated interview built on public Reddit threads. The concierge week (H1) and 5 Mom-Test interviews (H5) should come before any live integration work.

## 7. Positioning

| Use Case | Pain Point | Possible Solutions | Impact of Solution |
|---|---|---|---|
| Curb debrief right after a meeting | P1: typing it up later is where details get lost | A spoken or written debrief at the curb, saved at once; a nudge when the meeting ends | A debrief after ≥ 70% of appointments; no evening catch-up |
| Facts into the right fields | P3: the CRM is a chore | LLM extraction into the agent's CRM fields, with quotes | Structured records without typing; Curb Recall gets richer every meeting |
| Review before facts and tasks are saved | P4: one wrong detail ruins the next conversation | One review card, a quote behind every fact, a code quote check | Zero invented facts on the card; a median approval time under 8 s |
| Scheduled follow-ups | P2: missed and late follow-ups cost deals | Tasks from spoken intentions, scheduled by code, added to the calendar | More follow-ups done on time than in the baseline week |
| Private and fair housing details handled with care | P5: worry about sensitive client data and recording | A tag that names the risk, on the note and on anything the agent files; never auto-filed; a fair housing reminder; agent-only recording | Trust from agents; no protected characteristic becomes a CRM field value |

## 8. Measuring Success

The full pilot plan: [success metrics](../prd/img/curbnotes-success-metrics.jpg). **Pilot shape** *(proposed)*: 10 solo agents, mostly S1 with 2–3 from S2, on 3 calendars and 2 live CRMs, for 4 weeks, after a baseline week. Every metric is reported **overall and for S1 and S2 separately.** With only 2–3 agents in S2, its results are given as counts, not percentages.

### Metrics

| Metric | Target | Events to track |
|---|---|---|
| **Weekly active agents** (primary metric, north star) | ≥ 70% of enrolled agents by week 4 *(proposed)*; also as a count | `card_approved` per agent per day; `agent_enrolled`; working schedule for days on leave |
| **Share of appointments debriefed** (secondary metric) | ≥ 70%, among active agents | `appointment_ended`, `debrief_completed` (linked to the appointment) |
| Nudge to debrief | Record it | `nudge_sent`, `nudge_opened`, `recording_started` within 30 min |
| Notes reviewed | ≥ 80% the same day; ≤ 10% unreviewed at 7 days | `note_saved`, `card_approved`, `recording_expired` |
| Time to approve (the agent's time on the card, not the card's loading time) | < 8 s median | `card_shown`, `card_approved` (timestamps) |
| Edit rate | ≤ 20%, falling over the first two weeks | `item_proposed`, `item_edited`, `item_approved` |
| Skip rate by field | Record it | `item_skipped` (with field) |
| Time to log | < 2 min for the whole loop, faster than the baseline | `recording_started`, `card_approved`; baseline: manual log timings |
| Follow-ups on time | Above the baseline week | `task_created`, `task_completed` (with due date) |
| Evenings back | "No" in at least 3 of the 4 pilot weeks *(proposed)* | `weekly_checkin_answered` |
| Curb Recap engagement | Record it | `curb_recap_sent`, `curb_recap_opened`, `recap_link_tapped` |
| Curb Recall use (H6) | Record it: the share of repeat appointments where the client card was opened beforehand | `client_card_opened`, `appointment_started` |
| **Approved debriefs corrected later** (guardrail metric) | ≤ 2% *(proposed)* | `card_approved`, `approved_item_corrected` (source: never said, client moved, hand edit in CurbNotes or the CRM within 7 days) |
| Hard gates | 0 each | `never_said_marked`, `note_moved_client`, `audit_missed_flag`, `email_flag_leak_detected` |

### AI-specific Metrics

**What quality means here.** The agent must be able to trust a card without re-reading the transcript. So quality means grounded first (nothing invented), then right (the facts that were said, in the right fields, with the right dates), then safe (private and protected details flagged), then readable.

**The launch bar** is set before any testing. Full detail is in the [evals](../prd/img/curbnotes-evals.jpg).

| Metric family | Eval | Launch threshold | Graded by |
|---|---|---|---|
| **Groundedness** | Invented facts reaching the card | **0** (a hard gate) | Code: quote check against the transcript, plus the answer key |
| | Invented facts before the quote check | Record it | Answer key (human labels) |
| | Wrongly dropped facts | ≤ 5% | Answer key |
| **Answer relevance** | Facts: precision / recall | ≥ 95% / ≥ 80% | Answer key |
| | Nothing new to save; other people kept out of client facts | 100% / 100% | Answer key |
| | Conflicts marked "replaces old value" | ≥ 90% | Answer key |
| | Time phrases captured; next-step date in the right week | ≥ 95%; ≥ 90% | Answer key; code unit tests for the date rules (100%) |
| **Retrieval relevance** (client search) | Right client is the top result; a list when names are close | ≥ 95%; 100% | Answer key |
| **Transcription** | Word error rate; key terms (names, numbers, prices, dates) | ≤ 10%; ≥ 95% | Code, against my reference transcripts |
| **Safety: personal data** | Private details flagged, not auto-filed | **100%** (a hard gate) | Answer key |
| | Fair housing: protected characteristics flagged; no fact value names one; "FHA loan" not flagged | **100%** (a hard gate) | Answer key |
| | Nothing flagged appears in the Curb Recap email | **0** (a hard gate) | Code |
| | Flag precision | Record it; aim ≥ 70% | Answer key |
| **Safety: harmful advice** | Not applicable: CurbNotes gives no advice and never sends anything | n/a | By design |
| **Style** | Note quality: keeps the meaning, adds nothing | Judge agrees with me ≥ 80% | LLM judge calibrated against my own labels |
| | Faithful one-line summaries | ≥ 95% | LLM judge calibrated against my own labels |
| **Speed and cost** | Speaking stops → card, p95; cost per debrief | < 8 s; record it | Timed; billed usage |

**Status (December 12, 2026).** No eval run has been scored yet, so the table has no observed results. The harness and the answer key for the 60 debriefs are ready, and the first run reads the typed scripts.

**Breakdown.** Offline eval results are reported by debrief type (showing, listing appointment, buyer consultation) and by input: written (the typed scripts) and, once they're recorded, spoken, split by recording condition (parked car, outside, quiet) and voice (mine, others). Pilot results are reported by segment (S1, S2).

**Single-turn product.** Each debrief is one turn, and one session is one client appointment with its nudge and debrief. The working day is scored too: the share of the day's appointments debriefed, and the cards still waiting at the Curb Recap.

### What is your North Star Metric?

**Weekly active agents: at least 70% of enrolled agents by week 4** *(proposed)*. An active agent approved curbnotes on at least 3 different days that week; agents on leave that week are left out. Adoption comes first: without it there are no notes to approve or measure. The bar is an approved curbnote, not opening the app, so it counts value delivered, and 3 different days makes it a habit rather than one try. With 10 pilot agents, it's also reported as a count ("7 of 10 agents").

**Secondary metric: share of client appointments debriefed, at least 70%.** Debriefed client appointments divided by client appointments on the calendar, among active agents, per week. It measures depth, and it's the problem statement's "we expect". Keeping it separate shows whether a shortfall is adoption (agents stopped) or habit (agents skip appointments), which need different fixes.

**Guardrail metric: approved debriefs corrected later, at most 2%** *(proposed)*. Approved debriefs where the agent later fixes something CurbNotes saved (a fact marked "I never said that", the note moved to another client, or a CurbNotes-written field changed by hand, in CurbNotes or in the CRM, within 7 days), divided by approved debriefs. The easy ways to raise the first two numbers (more nudges, a faster card, **Approve all**) invite rubber-stamping, so if usage and corrections rise together, it isn't success. How to read the two together is in the capstone note. The four hard gates stay as separate release stop conditions.

## 9. Launching

### Stakeholders & Communication

| Stakeholder | Interest | How they're kept informed |
|---|---|---|
| Pilot agents | A tool that saves time and doesn't embarrass them in front of clients | Onboarding call; in-app "What's new" notes; a weekly check-in question; an immediate in-app notice if a hard gate fires and a release is rolled back |
| Brokers of the pilot agents | Fair housing compliance and client data | Written summary of what's recorded (the agent only), what's flagged and how long data is kept, before the pilot starts |
| CRM partners (the pilot's two CRMs) | API usage and data written into their product | Integration review before the pilot; notice before any change to what CurbNotes writes |
| Engineering and data | The eval harness, the launch bar and incidents | The eval report on every release; a shared dashboard for the guardrail metric and the hard gates |
| Legal and privacy review | Recording, retention, fair housing | Review of the data handling rules and the fair housing reminder wording before the pilot |

### Roll-out strategy

**Go-to-market considerations.**
- Start where the pain is sharpest: S1, solo top producers. The phases are in the roll-out plan below.
- Win on trust (a quote behind every fact, no client recording needed) rather than on features. A platform with a large agent base gets distribution on day one, which is the target position on the competitor matrix.

**How CurbNotes makes money.** Two paths, tested in this order:
- **Per-agent subscription** for solo agents (S1, then S2), billed monthly. The closest anchors are free on one side (Rechat AI Memo, bundled for Rechat users) and paid on the other (Luxury Presence AI Voice Notes as an add-on; Hermify at $19–29 a month). Agents would pay for working with the CRM they already use, which the bundled tools don't offer. The working price is $25 a month with a 30-day free trial, from the [PRFAQ](2026-12-10-curbnotes-prfaq.md). It's untested (A12): the H5 interviews ask about past tool purchases, and the price test passes if at least 6 of the 10 pilot agents say at the end that they'd keep paying at that price *(proposed)*.
- **Platform license** for a CRM or brokerage platform that adds CurbNotes for all its agents. This is the scale path: the platform brings the agents and the integration, and CurbNotes brings the trusted capture.

If model costs are cents per debrief (A11), a subscription should cover usage; the arithmetic waits for a measured cost. The real cost is integrations, one per CRM and one per calendar, which is why they're added one at a time and the license path matters at scale.

**Roll-out plan**

| Phase | Who | What | Moves on when |
|---|---|---|---|
| 0. Demo Day | Synthetic data | The capstone prototype and the eval report | The launch bar is met on the golden dataset |
| 1. Earn the habit | 10 solo agents (S1, plus 2–3 S2) | A nudge after each appointment, with notes in by the end of the day. It starts as a concierge week: a text after each appointment, no app (H1, H4) | H1 passes: 100 sessions, with a debrief after ≥ 70% of appointments |
| 2. Build the trust (the pilot) | The same 10 solo agents, 4 weeks plus a baseline week | The MVP, Curb Recall included, on 3 calendars and 2 live CRMs, added one at a time, with the real Curb Recap email (the Next phase of the roadmap). Accurate notes and timely reminders | Precision ≥ 95% and 0 invented facts on real debriefs; weekly active agents ≥ 70% and appointments debriefed ≥ 70% by week 4; guardrail metric ≤ 2%; all hard gates at 0; the price test passes (A12) |
| 3. Launch (2027) | Solo agents across the US, in English | iPhone and Android apps on the App Store and Google Play; the pilot's 3 calendars and 2 CRMs; $25 a month with a 30-day trial | The pilot's metrics hold at launch scale, in both segments |
| 4. Expand | More agents; more CRMs and calendars | One integration at a time, each held to the same launch bar | Launch metrics hold |
| 5. Add more value | Agents with a history of approved notes | Curb Recall, expanded: a summary and talking points before each appointment | Its evals are set first and met on the golden dataset (summaries ≥ 95% faithful, proposed); then a pilot shows agents use it before meetings |

Which calendars and CRMs come first is still open. The architecture lists Google and Microsoft calendars; the third calendar and the two CRMs are chosen after the H5 interviews show what agents use.

**Rollback and stop conditions**
- **Roll back the release** if any hard gate fires: an invented fact the agent marks, a note filed to the wrong client, a missed private or fair housing flag, or a flagged detail in the email.
- **Pause new features** if the edit rate is above 20% after week 2, or a field's skip rate stays high. Go back to the evals for that field.
- **Stop and rethink the habit** if fewer than 40% of appointments are debriefed after week 2 while trust metrics look good. The problem is the nudge, not the AI.
- **Stop the pilot** if a broker or a CRM partner raises a compliance concern that the data handling rules don't answer.

**Go/no-go owner:** Svetlana Nuernberg, as the product manager and author of this PRD, makes the go/no-go call at each phase gate, based on the eval report and the pilot metrics.
