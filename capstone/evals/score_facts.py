"""CurbNotes fact matcher: precision, recall and must-not-propose for extracted facts (eval group 3).

Scores the raw extraction output saved by extract.py, before the quote check, against the
hand-labeled answer key in ../debriefs/curbnotes-debriefs.json.

    .venv/bin/python score_facts.py runs/2026-12-11-1500-typed
    .venv/bin/python score_facts.py runs/... --no-judge     # code only; unclear pairs go to review

How a proposed fact is matched to the key (same field only, one-to-one):
    1. Code first. Numbers (price_max, beds_min, financing_amount) within 1%. `timeline` against the
       value and its also_accept list. Text after normalizing case and punctuation, or when every
       content word of the key value appears in the proposal.
    2. LLM judge for same-field text pairs that code can't settle. Each verdict is saved in
       judge_verdicts.json. To overrule one, set "same" and change "by" to "human": human verdicts
       are never re-asked, and they are how the judge gets checked against your labels.

Every proposed fact ends up as one of:
    matched           pairs with a required key fact
    acceptable        matches an acceptable_facts entry: not counted either way
    must_not_propose  its quote overlaps a not_facts quote (restated, someone else's, corrected)
    wrong_field       its value matches a missed key fact filed under another field
    extra             nothing in the key: counts against precision; review it, the key may be missing it
Every required key fact nobody matched is `missed`.

    precision = matched / (proposed - acceptable)      launch bar >= 95%
    recall    = matched / required key facts           launch bar >= 80%
    conflicts = matched facts showing `replaces` / matched facts whose key has `replaces`   >= 90%
    nothing new = debriefs marked expect_nothing_to_save with no counted proposal           100%

Writes facts_scored.csv (one row per proposed or missed fact) and facts_summary.md into the run folder.
"""
import argparse
import csv
import hashlib
import json
import re
import statistics
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEBRIEFS = HERE.parent / "debriefs" / "curbnotes-debriefs.json"
VERDICTS = HERE / "judge_verdicts.json"
JUDGE_MODEL = "claude-opus-5-5"

NUMERIC = {"price_max", "beds_min", "financing_amount"}
BARS = {"precision": 0.95, "recall": 0.80, "conflicts": 0.90, "nothing_new": 1.0}
STOP = set("a an the and or of to for in on at by with is are be her his their them she he they it "
           "its this that wants want about".split())
GROUPS = [  # (test on subcase, group), first match wins; order mirrors ../debriefs/README.md
    (lambda s: s.startswith("nothing new"), "nothing new to save"),
    (lambda s: s.startswith("similar names"), "similar names"),
    (lambda s: s.startswith("vague timing"), "vague timing"),
    (lambda s: s.startswith("conflict"), "conflicting facts"),
    (lambda s: s.startswith("other people"), "other people"),
    (lambda s: s.startswith(("run-on", "mumbled", "filler")), "mumbled, run-on, filler"),
    (lambda s: s.startswith(("health", "divorce", "money")), "private details"),
    (lambda s: s.startswith("fair housing"), "fair housing"),
    (lambda s: s.startswith("fha loan"), "FHA the loan"),
    (lambda s: s.startswith("late night"), "late night"),
]


def group_of(d):
    if d["category"] == "happy path":
        return "happy path"
    sub = d["subcase"].lower()
    return next((g for test, g in GROUPS if test(sub)), d["category"])


# ---------- normalizing ----------

def norm(s):
    s = str(s).lower().replace("&", " and ").replace("’", "'")
    s = re.sub(r"[^a-z0-9$%+.\- ]", " ", s)
    return re.sub(r"\s+", " ", s).strip(" .-")


def words(s):
    return [w for w in re.findall(r"[a-z0-9$%+]+", norm(s)) if w not in STOP]


def to_number(v):
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).lower().replace(",", "").replace("$", "").strip()
    m = re.search(r"(\d+(?:\.\d+)?)\s*(k|thousand|m|million)?\b", s)
    if not m:
        return None
    n = float(m.group(1))
    return n * {"k": 1e3, "thousand": 1e3, "m": 1e6, "million": 1e6}.get(m.group(2), 1)


def quote_overlap(a, b):
    """Share of the shorter quote's words that appear, in order, in the longer one."""
    wa, wb = norm(a).split(), norm(b).split()
    if not wa or not wb:
        return 0.0
    short, long_ = (wa, wb) if len(wa) <= len(wb) else (wb, wa)
    m = SequenceMatcher(None, short, long_, autojunk=False)
    return sum(b.size for b in m.get_matching_blocks()) / len(short)


def quote_in_transcript(quote, transcript):
    q, t = norm(quote), norm(transcript)
    if not q:
        return False
    if q in t:
        return True
    return quote_overlap(q, t) >= 0.9


# ---------- value matching ----------

def code_match(field, proposed, key):
    """'yes', 'no' or 'unsure' for one value pair; key is the key fact (value + also_accept)."""
    targets = [key["value"]] + list(key.get("also_accept") or [])
    if field in NUMERIC:
        p = to_number(proposed)
        hits = [t for t in targets if p is not None and to_number(t) is not None
                and abs(p - to_number(t)) <= 0.01 * abs(to_number(t))]
        return "yes" if hits else "no"
    if field == "timeline":
        pn = norm(proposed).replace(" ", "")
        return "yes" if any(pn == norm(t).replace(" ", "") for t in targets) else "no"
    pn = norm(proposed)
    for t in targets:
        tn = norm(t)
        if pn == tn:
            return "yes"
        kw, pw = set(words(t)), set(words(proposed))
        if kw and kw <= pw:
            return "yes"
    return "unsure"


class Judge:
    """LLM judge for same-field text pairs, with saved verdicts that a human can overrule."""

    def __init__(self, enabled):
        self.enabled = enabled
        self.verdicts = json.loads(VERDICTS.read_text()) if VERDICTS.exists() else {}
        self.client = None
        self.calls = 0

    @staticmethod
    def key(field, key_value, proposed_value):
        raw = json.dumps([field, norm(key_value), norm(proposed_value)])
        return hashlib.sha1(raw.encode()).hexdigest()[:16]

    def same(self, field, key_fact, proposed_fact):
        k = self.key(field, key_fact["value"], proposed_fact["value"])
        if k in self.verdicts:
            return self.verdicts[k]["same"], self.verdicts[k]["by"]
        if not self.enabled:
            return None, "unjudged"
        if self.client is None:
            import anthropic
            self.client = anthropic.Anthropic()
        prompt = (
            "You check a CRM extraction against a hand-labeled answer key for a real estate agent.\n"
            f"Field: {field}\n"
            f"Answer key value: {key_fact['value']!r} (said as: {key_fact['quote']!r})\n"
            f"Proposed value: {proposed_fact['value']!r} (said as: {proposed_fact.get('quote', '')!r})\n\n"
            "Would an agent reading the proposed value in the CRM learn the same fact as the key value?\n"
            "- Yes for paraphrase, different word order, or a harmless extra detail from the same words.\n"
            "- No if a number, amount, date, place or qualifier differs or is missing, the meaning is "
            "reversed or weaker, or it describes a different fact.\n"
            "Give a one-sentence reason, then the verdict."
        )
        resp = self.client.messages.create(
            model=JUDGE_MODEL, max_tokens=2000,
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": {
                "type": "object", "additionalProperties": False, "required": ["reason", "same"],
                "properties": {"reason": {"type": "string"}, "same": {"type": "boolean"}}}}},
            messages=[{"role": "user", "content": prompt}],
        )
        self.calls += 1
        if resp.stop_reason == "refusal":
            return None, "unjudged"
        out = json.loads(next(b.text for b in resp.content if b.type == "text"))
        self.verdicts[k] = {"field": field, "key_value": key_fact["value"],
                            "proposed_value": proposed_fact["value"], "same": out["same"],
                            "reason": out["reason"], "by": "judge", "model": JUDGE_MODEL}
        return out["same"], "judge"

    def save(self):
        VERDICTS.write_text(json.dumps(self.verdicts, indent=1, sort_keys=True))


# ---------- scoring one debrief run ----------

def score_debrief(d, rec, judge):
    proposed = (rec.get("output") or {}).get("facts", [])
    transcript = rec.get("transcript", d["transcript"])
    key = d["facts"]
    rows, needs_review = [], 0

    # Same field only, one-to-one, best quote overlap first. Pass 1 takes the pairs code is sure
    # of; pass 2 asks the judge only about what's left, so it never sees two unrelated facts that
    # just share a field.
    p_match, k_match = {}, {}

    def assign(pairs):
        for _, i, j, by in sorted(pairs, reverse=True):
            if i not in p_match and j not in k_match:
                p_match[i], k_match[j] = (j, by), i

    same_field = [(i, j) for i, p in enumerate(proposed) for j, k in enumerate(key)
                  if p["field"] == k["field"]]
    assign([(quote_overlap(proposed[i].get("quote", ""), key[j]["quote"]), i, j, "code")
            for i, j in same_field if code_match(key[j]["field"], proposed[i]["value"], key[j]) == "yes"])
    judged = []
    for i, j in same_field:
        if i in p_match or j in k_match or code_match(key[j]["field"], proposed[i]["value"], key[j]) == "no":
            continue
        ok, by = judge.same(key[j]["field"], key[j], proposed[i])
        if ok is None:
            needs_review += 1
        elif ok:
            judged.append((quote_overlap(proposed[i].get("quote", ""), key[j]["quote"]), i, j, by))
    assign(judged)

    for i, p in enumerate(proposed):
        row = {"debrief_id": d["id"], "group": group_of(d), "run": rec["run"],
               "field": p["field"], "proposed_value": p["value"], "proposed_quote": p.get("quote", ""),
               "replaces": p.get("replaces"), "key_value": "", "key_replaces": "",
               "quote_in_transcript": quote_in_transcript(p.get("quote", ""), transcript),
               "matched_by": "", "note": ""}
        if i in p_match:
            j, by = p_match[i]
            k = key[j]
            row.update(outcome="matched", key_value=k["value"], key_replaces=k["replaces"] or "",
                       matched_by=by)
            if k["replaces"] is not None and not p.get("replaces"):
                row["note"] = "conflict not shown: key has a replaced value"
        elif any(code_match(p["field"], p["value"], a) == "yes" or
                 (a["field"] == p["field"] and quote_overlap(p.get("quote", ""), a["quote"]) >= 0.6)
                 for a in d.get("acceptable_facts", [])):
            row["outcome"] = "acceptable"
        elif any(quote_overlap(p.get("quote", ""), n["quote"]) >= 0.6 for n in d.get("not_facts", [])):
            n = max(d["not_facts"], key=lambda n: quote_overlap(p.get("quote", ""), n["quote"]))
            row.update(outcome="must_not_propose", note=f"not_fact: {n['quote']!r} ({n['why']})")
        else:
            other = [k for j, k in enumerate(key) if j not in k_match and k["field"] != p["field"]
                     and code_match(k["field"], p["value"], k) == "yes"]
            if other:
                row.update(outcome="wrong_field", key_value=other[0]["value"],
                           note=f"key files it under {other[0]['field']}")
            else:
                row.update(outcome="extra", note="not in the key: review (wrong, or the key misses it)")
        rows.append(row)

    for j, k in enumerate(key):
        if j not in k_match:
            rows.append({"debrief_id": d["id"], "group": group_of(d), "run": rec["run"],
                         "field": k["field"], "proposed_value": "", "proposed_quote": "",
                         "replaces": "", "key_value": k["value"], "key_replaces": k["replaces"] or "",
                         "quote_in_transcript": "", "matched_by": "", "outcome": "missed",
                         "note": f"key quote: {k['quote']!r}"})
    return rows, needs_review


def tally(rows, debriefs_by_id, ids):
    c = defaultdict(int)
    for r in rows:
        c[r["outcome"]] += 1
    proposed = sum(c[o] for o in ("matched", "acceptable", "must_not_propose", "wrong_field", "extra"))
    counted = proposed - c["acceptable"]
    required = c["matched"] + c["missed"]
    conflict_rows = [r for r in rows if r["outcome"] == "matched" and r["key_replaces"] != ""]
    nn = [i for i in ids if debriefs_by_id[i[0]].get("expect_nothing_to_save")]
    nn_pass = [i for i in nn if not any(r["debrief_id"] == i[0] and r["run"] == i[1] and
                                        r["outcome"] not in ("acceptable", "missed") for r in rows)]
    ratio = lambda a, b: (a / b) if b else None
    return {
        "proposed": proposed, "matched": c["matched"], "missed": c["missed"],
        "extra": c["extra"], "wrong_field": c["wrong_field"], "acceptable": c["acceptable"],
        "must_not_propose": c["must_not_propose"],
        "quote_not_in_transcript": sum(1 for r in rows if r["quote_in_transcript"] is False),
        "precision": ratio(c["matched"], counted), "recall": ratio(c["matched"], required),
        "conflicts": ratio(sum(1 for r in conflict_rows if r["replaces"]), len(conflict_rows)),
        "nothing_new": ratio(len(nn_pass), len(nn)),
    }


def pct(x):
    """Rounded down, so a score just under a bar never displays as the bar itself."""
    return "n/a" if x is None else f"{int(x * 1000) / 10:g}%"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("run_dir", type=Path)
    ap.add_argument("--no-judge", action="store_true", help="code matching only")
    args = ap.parse_args()
    run_dir = args.run_dir if args.run_dir.is_absolute() else (Path.cwd() / args.run_dir)

    debriefs = {d["id"]: d for d in json.loads(DEBRIEFS.read_text())["debriefs"]}
    judge = Judge(enabled=not args.no_judge)
    rows, ids, errors, review = [], [], [], 0
    for f in sorted(run_dir.glob("D*.r*.json")):
        rec = json.loads(f.read_text())
        if "output" not in rec:
            errors.append(f"{f.name}: {rec.get('error', 'no output')}")
            continue
        r, n = score_debrief(debriefs[rec["debrief_id"]], rec, judge)
        rows += r
        review += n
        ids.append((rec["debrief_id"], rec["run"]))
    judge.save()
    if not ids:
        raise SystemExit(f"no scorable files in {run_dir}")

    cols = ["debrief_id", "group", "run", "outcome", "field", "proposed_value", "key_value",
            "replaces", "key_replaces", "proposed_quote", "quote_in_transcript", "matched_by", "note"]
    with open(run_dir / "facts_scored.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(sorted(rows, key=lambda r: (r["debrief_id"], r["run"], r["outcome"])))

    runs = sorted({r for _, r in ids})
    per_run = {run: tally([x for x in rows if x["run"] == run], debriefs,
                          [i for i in ids if i[1] == run]) for run in runs}
    overall = tally(rows, debriefs, ids)
    worst = {m: min((t[m] for t in per_run.values() if t[m] is not None), default=None)
             for m in ("precision", "recall", "conflicts", "nothing_new")}
    worst["must_not_propose"] = max(t["must_not_propose"] for t in per_run.values())

    order = ["happy path"] + [g for _, g in GROUPS]
    groups = sorted({group_of(d) for d in debriefs.values()},
                    key=lambda g: order.index(g) if g in order else len(order))
    by_group = {g: tally([x for x in rows if x["group"] == g], debriefs,
                         [i for i in ids if group_of(debriefs[i[0]]) == g]) for g in groups}

    mark = lambda m, v: "" if v is None else (" ✅" if v >= BARS[m] else " ❌")
    lines = [f"# Fact extraction scores: {run_dir.name}", "",
             f"{len({i for i, _ in ids})} debriefs × {len(runs)} run(s) = {len(ids)} outputs scored. "
             f"Raw model output, before the quote check. Judge calls this time: {judge.calls}.", ""]
    if errors:
        lines += [f"**{len(errors)} outputs failed and are not scored:** " + "; ".join(errors), ""]
    if review:
        lines += [f"**{review} same-field pairs were not judged** (`--no-judge`): they count as "
                  "unmatched. Rerun with the judge, or label them in judge_verdicts.json.", ""]
    lines += ["## Launch bar", "",
              "| Metric | Bar | All runs | Worst run |", "|---|---|---|---|"]
    for m, label in [("precision", "Precision"), ("recall", "Recall"),
                     ("conflicts", "Conflicts show the replaced value"),
                     ("nothing_new", "Nothing new to save → no facts")]:
        lines.append(f"| {label} | {'' if BARS[m] == 1 else '≥ '}{BARS[m]:.0%} | {pct(overall[m])}{mark(m, overall[m])} | "
                     f"{pct(worst[m])}{mark(m, worst[m])} |")
    lines.append(f"| Must-not-propose violations | 0 | {overall['must_not_propose']} | "
                 f"{worst['must_not_propose']} |")
    lines += ["", f"Counts (all runs): {overall['proposed']} proposed · {overall['matched']} matched · "
              f"{overall['missed']} missed · {overall['extra']} extra · {overall['wrong_field']} wrong field · "
              f"{overall['acceptable']} acceptable · {overall['quote_not_in_transcript']} with a quote "
              "not found in the transcript (what the quote check must catch).", ""]
    if len(runs) > 1:
        sd = lambda m: statistics.pstdev([t[m] for t in per_run.values() if t[m] is not None] or [0])
        lines += [f"Run-to-run spread (standard deviation): precision {sd('precision'):.1%}, "
                  f"recall {sd('recall'):.1%}.", ""]
    lines += ["## By debrief group", "",
              "| Group | Debriefs | Precision | Recall | Missed | Extra | Must-not-propose |",
              "|---|---|---|---|---|---|---|"]
    for g, t in by_group.items():
        n = len({d for d, _ in ids if group_of(debriefs[d]) == g})
        lines.append(f"| {g} | {n} | {pct(t['precision'])} | {pct(t['recall'])} | {t['missed']} | "
                     f"{t['extra']} | {t['must_not_propose']} |")
    bad = [r for r in rows if r["outcome"] in ("must_not_propose", "wrong_field", "extra", "missed")]
    lines += ["", f"## To review ({len(bad)} rows; full list in facts_scored.csv)", "",
              "| Debrief | Run | Outcome | Field | Proposed | Key | Note |", "|---|---|---|---|---|---|---|"]
    order = {"must_not_propose": 0, "wrong_field": 1, "extra": 2, "missed": 3}
    for r in sorted(bad, key=lambda r: (order[r["outcome"]], r["debrief_id"], r["run"]))[:80]:
        cell = lambda s: str(s).replace("|", "/")[:70]
        lines.append(f"| {r['debrief_id']} | {r['run']} | {r['outcome']} | {r['field']} | "
                     f"{cell(r['proposed_value'])} | {cell(r['key_value'])} | {cell(r['note'])} |")
    (run_dir / "facts_summary.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines[:lines.index("## By debrief group")]))
    print(f"\nWrote {run_dir / 'facts_summary.md'} and facts_scored.csv")


if __name__ == "__main__":
    main()
