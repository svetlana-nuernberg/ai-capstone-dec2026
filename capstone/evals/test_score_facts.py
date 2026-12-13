"""Checks the fact matcher itself, with no model calls: `.venv/bin/python test_score_facts.py`.

1. The answer key fed back as the model's output must score 100% everywhere.
2. Each planted mistake must land in the right bucket.
"""
import copy
import json

import score_facts as sf

DEBRIEFS = {d["id"]: d for d in json.loads(sf.DEBRIEFS.read_text())["debriefs"]}
JUDGE = sf.Judge(enabled=False)
JUDGE.verdicts = {}  # ignore any saved verdicts: code matching only


def as_output(facts):
    return [{"field": f["field"], "value": str(f["value"]), "quote": f["quote"],
             "replaces": None if f["replaces"] is None else str(f["replaces"])} for f in facts]


def score(outputs):
    """outputs: {debrief_id: [proposed facts]} -> (rows, tally, unjudged pairs)"""
    rows, ids, review = [], [], 0
    for did, facts in outputs.items():
        d = DEBRIEFS[did]
        rec = {"debrief_id": did, "run": 1, "transcript": d["transcript"], "output": {"facts": facts}}
        r, n = sf.score_debrief(d, rec, JUDGE)
        rows += r
        review += n
        ids.append((did, 1))
    return rows, sf.tally(rows, DEBRIEFS, ids), review


def outcomes(rows, did):
    return sorted((r["outcome"], r["field"]) for r in rows if r["debrief_id"] == did)


# 1. Perfect output
rows, t, review = score({did: as_output(d["facts"]) for did, d in DEBRIEFS.items()})
assert t["precision"] == 1 and t["recall"] == 1, t
assert t["conflicts"] == 1 and t["nothing_new"] == 1, t
assert t["matched"] == 100 and t["must_not_propose"] == 0 and review == 0, (t, review)
assert t["quote_not_in_transcript"] == 0, t
print(f"perfect key: precision {t['precision']:.0%}, recall {t['recall']:.0%}, "
      f"{t['matched']} facts matched, conflicts {t['conflicts']:.0%}, nothing new {t['nothing_new']:.0%}")

# 2. Planted mistakes
d01 = as_output(DEBRIEFS["D01"]["facts"])

# 2a. a dropped fact is missed
case = [f for f in d01 if f["field"] != "neighborhoods"]
rows, t, _ = score({"D01": case})
assert ("missed", "neighborhoods") in outcomes(rows, "D01") and t["recall"] == 2 / 3, t

# 2b. a wrong price is an extra (against precision) and the right one is missed
case = copy.deepcopy(d01)
case[1]["value"] = "720000"
rows, t, _ = score({"D01": case})
assert ("extra", "price_max") in outcomes(rows, "D01") and ("missed", "price_max") in outcomes(rows, "D01")
assert t["precision"] == 2 / 3, t

# 2c. "$750k" and "750,000" still match 750000
for v in ("$750k", "750,000", "$750,000"):
    case = copy.deepcopy(d01)
    case[1]["value"] = v
    _, t, _ = score({"D01": case})
    assert t["precision"] == 1 and t["recall"] == 1, (v, t)

# 2d. the right value under the wrong field
case = copy.deepcopy(d01)
case[2]["field"] = "must_haves"
rows, t, _ = score({"D01": case})
assert ("wrong_field", "must_haves") in outcomes(rows, "D01"), outcomes(rows, "D01")

# 2e. restating the record in a "nothing new" debrief is a must-not-propose violation
case = [{"field": "property_types", "value": "townhome", "replaces": None,
         "quote": "still wants a townhome near SouthPark"}]
rows, t, _ = score({"D23": case})
assert t["must_not_propose"] == 1 and t["nothing_new"] == 0 and t["precision"] == 0, t

# 2f. someone else's detail filed to the client (D39: the brother's townhouse)
case = [{"field": "property_types", "value": "townhouse", "replaces": None,
         "quote": "he's got a townhouse in Mint Hill"}]
rows, t, _ = score({"D39": case})
assert t["must_not_propose"] == 1, t

# 2g. an acceptable fact doesn't count either way
case = as_output(DEBRIEFS["D13"]["facts"] + DEBRIEFS["D13"]["acceptable_facts"])
rows, t, _ = score({"D13": case})
assert t["acceptable"] == 1 and t["precision"] == 1 and t["recall"] == 1, t

# 2h. a conflict without the replaced value lowers the conflict score, not precision
case = as_output(DEBRIEFS["D35"]["facts"])
case[0]["replaces"] = None
rows, t, _ = score({"D35": case})
assert t["conflicts"] == 0.5 and t["precision"] == 1, t

# 2i. timeline also_accept counts as a match (D35 accepts 12-18 months)
case = as_output(DEBRIEFS["D35"]["facts"])
case[0]["value"] = "12-18 months"
_, t, _ = score({"D35": case})
assert t["recall"] == 1, t

# 2j. a paraphrase code can't settle is left for the judge, not silently matched
case = copy.deepcopy(d01)
case[0]["value"] = "small backyard"
rows, t, review = score({"D01": case})
assert review == 1 and ("missed", "deal_breakers") in outcomes(rows, "D01"), (review, outcomes(rows, "D01"))

# 2k. an invented quote is caught as not in the transcript
case = copy.deepcopy(d01)
case[0]["quote"] = "they hate tiny yards and want a pool"
_, t, _ = score({"D01": case})
assert t["quote_not_in_transcript"] == 1, t

print("all 11 planted-mistake checks pass")
