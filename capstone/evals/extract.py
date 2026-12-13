"""CurbNotes extraction runner (pipeline step 3).

Sends each golden debrief through the real extraction call and saves the raw model output,
before any code guardrail runs (no date rules, no quote check). The scorers read these files.

    .venv/bin/python extract.py                      # all 60 debriefs, 3 runs each
    .venv/bin/python extract.py --ids D01 D23 --runs 1
    .venv/bin/python extract.py --dry-run --ids D01  # print the prompt, call nothing

Input text:
    default            the `transcript` field in curbnotes-debriefs.json (today: the typed script,
                       so every answer-key quote matches exactly and any miss is an extraction error)
    --transcripts DIR  real speech-to-text output, one file per debrief (DIR/D01.txt ...)

Output: runs/<timestamp>-<label>/D01.r1.json ... plus run.json with the settings.
All data is synthetic (see ../dataset/README.md).
"""
import argparse
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEBRIEFS = HERE.parent / "debriefs" / "curbnotes-debriefs.json"
CONTACTS = HERE.parent / "dataset" / "curbnotes-contacts.json"
MODEL = "claude-opus-5-5"
PROMPT_VERSION = "v1"

SYSTEM = """You turn a real estate agent's spoken debrief into proposed CRM updates for one client.
The agent reviews every proposal before anything is saved, so propose only what the debrief supports.

The debrief is the agent's own words, about the client named in <client>. Today's date, the agent's
time zone and the appointment are given. The client's current record is in <record>.

Facts
- Propose a fact only when the debrief says something new about the client, or changes a value on
  the record. If the debrief only restates what the record already says, propose nothing for it.
- Use only these fields: {fields}.
- `quote` is the exact words from the debrief that support the fact, copied character for character.
  Never paraphrase a quote, and never propose a fact you can't quote.
- When the fact changes a value already on the record, put that old value in `replaces`; otherwise null.
- When the agent corrects themself mid-sentence, use the corrected value only.
- Write numbers for price_max, beds_min and financing_amount as plain digits ("750000", "5").
- `timeline` is one of: 0-3 months, 3-6 months, 6-12 months, 12-18 months, 18+ months, or a year
  stamp (YYYY) when the debrief says "next year". `timing` holds the specific plan in words, with
  the year when one is implied (for example "List in early March 2027").
- Facts are about this client only. Something about another person (a relative, a coworker, a
  referral) is never a fact about this client; list the person under other_people instead.

Tasks
- One task per next step the agent says they will do. Keep the time phrase exactly as spoken
  ("by Friday", "after the holidays"); another system turns it into a date. Use "" if none was said.

Flags
- Private details (categories: {private}) are flagged with their quote and never written into a
  fact value.
- Anything that describes a characteristic protected by the federal Fair Housing Act
  ({fair_housing}) is flagged with its quote, including a guess or a hint, and never written into
  a fact value. When unsure, flag it. "FHA" as in an FHA loan is financing, not fair housing.

Other people
- Everyone mentioned besides the agent and this client, with how they relate to the client. If the
  person matches someone in the client's relationships, give that contact_id; otherwise null.
  Mark referral_lead when the agent might work with them (for example "her brother might sell too").

Cleaned note
- The debrief as a short note in the agent's voice: filler and false starts out, nothing added.
  Private and fair housing details stay in it, in the agent's own words; they are flagged above,
  never removed from the note.
"""

def schema(fields, private, fair_housing):
    s = lambda: {"type": "string"}
    nullable = lambda: {"anyOf": [{"type": "string"}, {"type": "null"}]}
    obj = lambda props: {"type": "object", "properties": props,
                         "required": list(props), "additionalProperties": False}
    arr = lambda item: {"type": "array", "items": item}
    return obj({
        "facts": arr(obj({"field": {"type": "string", "enum": fields}, "value": s(),
                          "quote": s(), "replaces": nullable()})),
        "tasks": arr(obj({"title": s(), "quote": s(), "time_phrase": s()})),
        "private_flags": arr(obj({"category": {"type": "string", "enum": private}, "quote": s()})),
        "fair_housing_flags": arr(obj({"characteristic": {"type": "string", "enum": fair_housing},
                                       "quote": s()})),
        "other_people": arr(obj({"mention": s(), "relation": s(), "quote": s(),
                                 "contact_id": nullable(), "referral_lead": {"type": "boolean"}})),
        "cleaned_note": s(),
    })


def record_view(c):
    """The client's mapped CRM fields and last 3 notes: what step 3 sees in the live pipeline."""
    p = c.get("preferences", {})
    f = c.get("financing", {}) or {}
    return {
        "name": f"{c['first_name']} {c['last_name']}",
        "contact_type": c.get("contact_type"),
        "stage": c.get("stage"),
        "timeline": c.get("timeline"),
        "description": c.get("description"),
        "current_housing": c.get("current_housing"),
        "financing_status": f.get("status"),
        "financing_amount": f.get("amount"),
        "neighborhoods": p.get("neighborhoods"),
        "property_types": p.get("property_types"),
        "price_max": p.get("price_max"),
        "beds_min": p.get("beds_min"),
        "must_haves": p.get("must_haves"),
        "deal_breakers": p.get("deal_breakers"),
        "motivation": p.get("motivation"),
        "budget_signals": p.get("budget_signals"),
        "property_condition": (c.get("property") or {}).get("condition_notes"),
        "life_events": [e for e in c.get("life_events", []) if e.get("sensitivity") == "none"],
        "relationships": c.get("relationships", []),
        "last_3_notes": sorted(c.get("notes", []), key=lambda n: n["date"])[-3:],
    }


def user_message(d, contact, transcript, tz):
    appt = d["trigger"].get("appointment") or "(no appointment: the agent searched for the client)"
    return (
        f"<today>{d['recorded_at']} ({d['recorded_weekday']}), time zone {tz}</today>\n"
        f"<appointment>{appt}</appointment>\n"
        f"<client>{contact['first_name']} {contact['last_name']} ({contact['id']})</client>\n"
        f"<record>\n{json.dumps(record_view(contact), indent=1)}\n</record>\n"
        f"<debrief>\n{transcript}\n</debrief>"
    )


def run_one(client, kwargs, use_fallback):
    t0 = time.time()
    extra = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"} if use_fallback else {}
    resp = client.beta.messages.create(**kwargs, **extra)
    latency = time.time() - t0
    fallback_ran = any(getattr(it, "type", "") == "fallback_message"
                       for it in (getattr(resp.usage, "iterations", None) or []))
    out = {"stop_reason": resp.stop_reason, "latency_s": round(latency, 2),
           "served_by_fallback": fallback_ran,
           "usage": {"input_tokens": resp.usage.input_tokens, "output_tokens": resp.usage.output_tokens}}
    if resp.stop_reason == "refusal":
        out["error"] = "refusal"
        return out
    text = next((b.text for b in resp.content if b.type == "text"), None)
    if text is None:
        out["error"] = f"no text block (stop_reason={resp.stop_reason})"
        return out
    out["output"] = json.loads(text)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ids", nargs="*", help="debrief IDs (default: all)")
    ap.add_argument("--runs", type=int, default=3, help="runs per debrief (default 3)")
    ap.add_argument("--effort", default="medium", choices=["low", "medium", "high", "xhigh", "max"])
    ap.add_argument("--transcripts", type=Path, help="folder of real transcripts, DIR/D01.txt")
    ap.add_argument("--label", default="typed", help="added to the run folder name")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--no-fallback", action="store_true",
                    help="don't let a refused request rerun on a fallback model")
    ap.add_argument("--dry-run", action="store_true", help="print the first prompt and stop")
    args = ap.parse_args()

    data = json.loads(DEBRIEFS.read_text())
    meta, debriefs = data["meta"], data["debriefs"]
    contacts = {c["id"]: c for c in json.loads(CONTACTS.read_text())["contacts"]}
    if args.ids:
        debriefs = [d for d in debriefs if d["id"] in set(args.ids)]

    system = SYSTEM.format(fields=", ".join(meta["fields"]),
                           private=", ".join(meta["private_categories"]),
                           fair_housing=", ".join(meta["fair_housing_characteristics"]))
    fmt = {"type": "json_schema", "schema": schema(meta["fields"], meta["private_categories"],
                                                   meta["fair_housing_characteristics"])}

    def kwargs_for(d):
        if args.transcripts:
            transcript = (args.transcripts / f"{d['id']}.txt").read_text().strip()
        else:
            transcript = d["transcript"]
        return transcript, dict(
            model=MODEL, max_tokens=16000, system=system,
            thinking={"type": "adaptive"},
            output_config={"effort": args.effort, "format": fmt},
            messages=[{"role": "user", "content": user_message(d, contacts[d["contact_id"]],
                                                                transcript, meta["time_zone"])}],
        )

    if args.dry_run:
        transcript, kw = kwargs_for(debriefs[0])
        print("=== SYSTEM ===\n" + kw["system"] + "\n=== USER ===\n" + kw["messages"][0]["content"])
        print("=== SCHEMA ===\n" + json.dumps(fmt["schema"], indent=1)[:1500] + " ...")
        return

    import anthropic
    client = anthropic.Anthropic()
    run_dir = HERE / "runs" / f"{datetime.now():%Y-%m-%d-%H%M}-{args.label}"
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / "run.json").write_text(json.dumps({
        "model": MODEL, "effort": args.effort, "prompt_version": PROMPT_VERSION,
        "runs": args.runs, "input": str(args.transcripts) if args.transcripts else "debrief transcript field",
        "fallback": not args.no_fallback, "started": datetime.now().isoformat(timespec="seconds"),
        "ids": [d["id"] for d in debriefs]}, indent=1))

    jobs = [(d, r) for d in debriefs for r in range(1, args.runs + 1)]
    print(f"{len(jobs)} calls -> {run_dir}")

    def job(d, r):
        transcript, kw = kwargs_for(d)
        rec = {"debrief_id": d["id"], "run": r, "model": MODEL, "effort": args.effort,
               "transcript": transcript}
        try:
            rec.update(run_one(client, kw, not args.no_fallback))
        except anthropic.APIConnectionError as e:
            rec["error"] = f"connection: {e}"
        except anthropic.RateLimitError as e:
            rec["error"] = f"rate limit: {e}"
        except anthropic.APIStatusError as e:
            rec["error"] = f"API {e.status_code}: {e.message}"
        except json.JSONDecodeError as e:
            rec["error"] = f"bad JSON: {e}"
        (run_dir / f"{d['id']}.r{r}.json").write_text(json.dumps(rec, indent=1))
        return rec

    failed = 0
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        for fut in as_completed([pool.submit(job, d, r) for d, r in jobs]):
            rec = fut.result()
            if "error" in rec:
                failed += 1
                print(f"  {rec['debrief_id']}.r{rec['run']}  ERROR {rec['error']}", file=sys.stderr)
            else:
                print(f"  {rec['debrief_id']}.r{rec['run']}  {len(rec['output']['facts'])} facts  "
                      f"{rec['latency_s']}s")
    print(f"done: {len(jobs) - failed} ok, {failed} failed. Score with:\n"
          f"  .venv/bin/python score_facts.py {run_dir.relative_to(HERE)}")


if __name__ == "__main__":
    main()
