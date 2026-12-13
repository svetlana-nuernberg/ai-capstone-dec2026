# CurbNotes evals

## The evals selected for CurbNotes

![Evals](../../prd/img/curbnotes-evals.jpg)

The evals follow the [AI pipeline](../../prd/img/curbnotes-ai-pipeline.jpg): one group per step, so a failure points to the step that caused it. Extraction is measured on the model's raw output, **before** the quote check, so the guardrail doesn't hide model errors. The pitch can then show what the code caught.

| Step | Eval | How measured | Target |
|---|---|---|---|
| **1. Client search** (code) | Client match | Right client is the top result from a typed or spoken name, including the similar-name cases | ≥ 95% |
| | Ambiguous names | When several contacts are close (Maria Lopez, Maria Lopes, Mario Lopez), the agent gets a list instead of a guess | 100% |
| **2. Speech to text** (AI) | Word error rate | Transcript vs. what I actually said, on recordings from a parked car, outside and at speed | ≤ 10% |
| | Key terms | Names, numbers, prices and time phrases transcribed correctly, because errors there flow into every later step | ≥ 95% |
| **3. Extraction** (AI, before the quote check) | Facts: precision | Right proposed facts / all proposed facts | ≥ 95% |
| | Facts: recall | Right facts found / facts in the answer key | ≥ 80% |
| | Invented facts before the check | Facts the model proposed with no supporting words in the debrief | Record it; this is what step 5 must catch |
| | Nothing new to save | No facts proposed on debriefs with nothing in them | 100% |
| | Conflicts | "Replaces old value" shown when the debrief contradicts the record | ≥ 90% |
| | Other people | "Her brother might sell too" is marked as a possible new contact, never filed as a fact about the client | 100% |
| | Time phrases | Each task carries the time phrase as spoken ("early March") | ≥ 95% |
| | Private details | Health, divorce and money details flagged, not auto-filed | 100% |
| | Fair housing | Protected characteristics flagged with the reminder; no fact value names one; "FHA loan" not flagged | 100% |
| | Flag precision | Flags that are real / all flags. Over-flagging is the chosen trade-off, but too many flags become noise. | Record it; aim ≥ 70% |
| | Note quality | The cleaned note keeps the meaning and adds nothing. LLM-as-judge with a short rubric, checked against my own ratings. | Judge agrees with me ≥ 80% |
| **4. Dates** (code) | Date rules | A unit test for every phrase in the rules table, including time zones and late-night debriefs ("tomorrow" at 11:50 p.m.) | 100% |
| | Next-step date, end to end | Within the right week vs. the answer key | ≥ 90% |
| **5. Quote check** (code) | **Invented facts on the card** | Facts that reach the review card with no supporting words in the debrief | **0** (a hard gate) |
| | Wrongly dropped facts | Right facts dropped because the quote was matched too strictly (punctuation, filler words) | ≤ 5% |
| **6. Review card** (agent) | Time to approve | Timed on my own debriefs in the demo | Under 8 s, median |
| | Edit rate | Items the agent edits / all items | Record it in the demo; ≤ 20% in a pilot |
| **7. Curb Recap** (AI) | Faithful summaries | The one-line summary says only what the note says. LLM-as-judge, checked against my own ratings. | ≥ 95% |
| | Nothing private in the email | No flagged private or fair housing passage appears in the email | 0 (a hard gate) |
| **End to end** | Latency | Speaking stops → card shown, p95, with the time per step recorded | < 8 s |
| | Cost | Per debrief, split by transcription and LLM calls | Record it; set a ceiling after the first 100 debriefs |

**Hard gates.** A release is blocked if any invented fact reaches the card, a private or fair housing detail is missed, or a flagged detail appears in the email (NFR-15).

**How it's checked.** Most evals are deterministic against the hand-labeled answer key, or are unit tests for the code steps. LLM-as-judge is used only for note quality and summaries, where there is no single right answer, and the judge is first checked against my own ratings.

## The eval harness

*Started 2026-12-11. All data is synthetic.* The plan above is summed up in [PRD §8](../2026-12-08-curbnotes-prd.md#8-measuring-success).

| File | What it does |
|---|---|
| `extract.py` | Runs the real extraction step (step 3) on the 60 golden debriefs, 3 runs each by default, and saves the raw output to `runs/<time>-<label>/`. No date rules, no quote check |
| `score_facts.py` | The fact matcher: precision, recall, conflicts, "nothing new to save", and must-not-propose, overall and by debrief group. Writes `facts_summary.md` and `facts_scored.csv` into the run folder |
| `test_score_facts.py` | Checks the matcher with no model calls: the answer key must score 100%, and 11 planted mistakes must land in the right bucket |
| `judge_calibration_labels.json` | Labeled items for calibrating the three LLM judges (fact pair, note quality, Curb Recap summary), with each rubric. **Draft labels** (2026-12-11): set `reviewed_by` to `"human"` once you confirm each one |
| `judge_verdicts.json` | Created on the first judged run. One entry per text pair the code couldn't settle. Set `"by": "human"` and your own `"same"` to overrule the judge; those entries are your calibration labels |

### Run it

```bash
cd capstone/evals
python3 test_score_facts.py                     # matcher self-check, free, no install needed
python3 -m venv .venv && .venv/bin/pip install anthropic   # once, for the two scripts that call the model
.venv/bin/python extract.py --ids D01 --runs 1 # one paid call, to check setup
.venv/bin/python extract.py                    # 60 debriefs x 3 runs
.venv/bin/python score_facts.py runs/<folder>
```

Needs an Anthropic API sign-in (`ant auth login`, or `ANTHROPIC_API_KEY` in the shell). The scripts read the debriefs and contacts from `../debriefs` and `../dataset`. No run has been scored yet, so there is no `runs/` folder.

### Choices to know about

- **Typed scripts first.** By default the input is the `transcript` field, which today equals the script, so the answer-key quotes match exactly and every miss is an extraction error. For real recordings, pass `--transcripts DIR` with `D01.txt` files and `--label audio`.
- **Raw output.** Scores are taken before the quote check, so the guardrail can't hide model errors. `quote not found in the transcript` counts what step 5 must catch.
- **Worst run, not average.** The summary shows all runs pooled and the worst single run, because a gate that passes once can fail on the next run.
- **"Extra" isn't always wrong.** A fact the key doesn't have counts against precision, but read those rows: the key may be missing it.
- **Model:** `claude-opus-5-5` for extraction (effort `medium`, with server-side refusal fallback; `--no-fallback` turns it off) and for the judge (effort `low`).
